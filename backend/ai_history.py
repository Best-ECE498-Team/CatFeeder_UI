"""Read-only, owner-scoped activity. No event free text enters a provider prompt."""
import json
from datetime import datetime, timedelta, timezone
from time import monotonic
from typing import Literal
from uuid import UUID

import anyio
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, StrictBool

from ai_access import bearer, owner_session
from ai_fallback import INSIGHTS, authorized_policy, dispatch

router = APIRouter()


class SummaryRequest(BaseModel, extra="forbid"):
    feeder_id: UUID
    days: Literal[1, 7, 30]
    consent: StrictBool
    request_id: UUID


class Highlight(BaseModel, extra="forbid"):
    highlight: Literal["scans", "completed", "changes"]


async def records(client, rest, feeder, table, **params):
    rows = []
    while len(rows) < 10000:
        response = await client.get(rest + table, params={
            **params, "feeder_id": "eq." + feeder, "limit": 500, "offset": len(rows)})
        response.raise_for_status()
        page = response.json()
        if not isinstance(page, list):
            raise ValueError
        if not page:
            return rows
        if any(row["feeder_id"] != feeder for row in page):
            raise HTTPException(403, "Unexpected feeder.")
        rows.extend(page)
    raise HTTPException(503, "Too many records. Select a shorter period.")


def scan_key(row):
    try:
        source = json.loads(row.get("details") or "{}").get("source_detection_id")
        if isinstance(source, str) and source:
            return source
    except (ValueError, TypeError, AttributeError, RecursionError):
        pass
    return row["id"]


async def history(token, feeder, days):
    if days not in (1, 7, 30):
        raise HTTPException(422, "Choose 1, 7 or 30 days.")
    end = datetime.now(timezone.utc)
    start = end - timedelta(days=days)
    async with owner_session(token, feeder) as (owner, client, rest):
        events = await records(client, rest, feeder, "feeder_events",
            select="id,feeder_id,event_type,occurred_at,details", event_type="in.(simulator_detection,schedule_change)",
            occurred_at="gte." + start.isoformat(), order="occurred_at.asc,id.asc")
        feeds = await records(client, rest, feeder, "simulator_feed_requests",
            select="id,feeder_id,requested_by,created_at,finished_at,status,schedule_id",
            requested_by="eq." + owner, order="created_at.asc,id.asc",
            **{"or": f"(created_at.gte.{start.isoformat()},finished_at.gte.{start.isoformat()})"})
        scans, changes, requests, completions = {}, {}, {}, {}
        scheduled = set()
        for row in events:
            stamp = datetime.fromisoformat(row["occurred_at"])
            if start <= stamp <= end:
                if row["event_type"] == "simulator_detection":
                    scans[scan_key(row)] = stamp
                elif row["event_type"] == "schedule_change":
                    changes[row["id"]] = stamp
        for row in feeds:
            if row["requested_by"] != owner:
                raise HTTPException(403, "Unexpected account.")
            stamp = datetime.fromisoformat(row["created_at"])
            if start <= stamp <= end:
                requests[row["id"]] = stamp
                if row["schedule_id"]:
                    scheduled.add(row["id"])
            if row["status"] == "completed" and row["finished_at"]:
                finished = datetime.fromisoformat(row["finished_at"])
                if max(start, stamp) <= finished <= end:
                    completions[row["id"]] = finished
        latest = max((*scans.values(), *changes.values(), *requests.values(), *completions.values()), default=None)
        midpoint = start + (end - start) / 2
        first = sum(stamp < midpoint for stamp in completions.values())
        return owner, dict(feeder_id=feeder, days=days, start=start, end=end,
                           latest=latest.astimezone(timezone.utc) if latest else None,
                           stale=latest is None or end - latest > timedelta(days=1), scans=len(scans),
                           changes=len(changes), requests=len(requests), completed=len(completions),
                           scheduled=len(scheduled), first_half=first, second_half=len(completions)-first,
                           highlight=None)


@router.get("/feeding-insights")
def insights(request: Request, response: Response, feeder_id: UUID, days: int):
    feeder = str(feeder_id)
    token = bearer(request, response, feeder)
    return anyio.from_thread.run(history, token, feeder, days)[1]


def text_answer(state, body, owner, token, purpose, prompt, schema):
    policy = authorized_policy(purpose)
    if state.ai_mode == "shadow" or not body.consent or not policy or policy.owner_id != owner:
        raise HTTPException(403, "Cloud permission unavailable.")
    answer = dispatch(None, str(body.request_id), monotonic() + 3, state.results_dir,
                      policy, purpose, prompt, schema.model_json_schema(), schema.model_validate, session=token)
    if answer is None:
        raise HTTPException(503, "Cloud response unavailable.")
    return answer


@router.post("/feeding-insights")
def highlight(request: Request, response: Response, body: SummaryRequest):
    feeder = str(body.feeder_id)
    token = bearer(request, response, feeder)
    if not body.consent:
        raise HTTPException(403, "Permission required.")
    owner, summary = anyio.from_thread.run(history, token, feeder, body.days)
    counts = {key: summary[key] for key in ("scans", "completed", "changes")}
    if summary["stale"] or not any(counts.values()):
        return summary
    prompt = "Choose one nonzero recorded activity count to highlight. No consumption inference. " + json.dumps(counts)
    choice = text_answer(request.app.state, body, owner, token, INSIGHTS, prompt, Highlight).highlight
    if counts[choice]:
        summary["highlight"] = choice
    return summary
