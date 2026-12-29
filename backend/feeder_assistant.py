"""Classify a bounded question, then render only verified facts on the gateway."""
import re
from datetime import datetime, timedelta, timezone
from typing import Literal

import anyio
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field

from ai_access import bearer, current_owner, owner_session
from ai_fallback import ASSISTANT
from ai_history import SummaryRequest, history, records, text_answer

router = APIRouter()
FOOD = {"empty_bowl": "empty", "milk_bowl": "milk", "pate_wet_food_bowl": "pâté",
        "stew_wet_food_bowl": "stew"}
WORDS = set("""what which when how many often is are was were has have been did does do can you
tell me about show give my the this a an any and of in on for at from with there
last latest most recent recorded past period selected during total times time number
bowl bowls scan scans scanned contents contain food empty full milk wet stew pate
feeder online offline connected status connection report reported check
schedule schedules scheduled enabled disabled active daily meals
feed feeds feeding feedings completed served history activity requests changes""".split())


class Question(SummaryRequest):
    question: str = Field(min_length=1, max_length=160)


class Topic(BaseModel, extra="forbid"):
    topic: Literal["status", "bowls", "schedules", "history", "unsupported"]


def parse_question(question, days):
    clean = " ".join(question.lower().replace("what's", "what is").strip().removesuffix("?").split())
    clean = clean.replace(f"last {days} days", "last period").replace(f"past {days} days", "past period")
    match = re.search(r"\bbowl ([123])\b", clean)
    words = re.sub(r"\bbowl [123]\b", "bowl", clean, count=1).split()
    if (not words or words[0] not in ("what", "which", "when", "how", "is", "are", "was", "were",
                                    "has", "have", "did", "does", "show", "tell", "can")
            or set(words) - WORDS or re.search(r"\b(feed|schedule) (my |the |a )?(bowl|food|meals|feeder)\b", clean)
            or "you" in words and "tell" not in words and "show" not in words):
        raise HTTPException(422, "Only read-only feeder questions are supported.")
    return clean, int(match[1]) if match else None


def observed(stamp):
    return stamp.astimezone(timezone.utc).isoformat(timespec="seconds")


async def facts(token, feeder, owner, topic, bowl, days):
    if topic == "history":
        account, result = await history(token, feeder, days)
        if account != owner:
            raise HTTPException(403)
        if not result["latest"]:
            return "No activity recorded in this period.", True
        return (f"Past {days} day(s) · {result['completed']} completed feeds, {result['requests']} requests started, "
                f"{result['scans']} scans and {result['changes']} schedule changes. "
                f"Latest record {observed(result['latest'])}. Consumption is unknown.", result["stale"])

    async with owner_session(token, feeder) as (account, client, rest):
        if account != owner:
            raise HTTPException(403)
        now = datetime.now(timezone.utc)
        if topic == "status":
            rows = await records(client, rest, feeder, "feeder_events", select="feeder_id,event_type,occurred_at",
                                 event_type="eq.simulator_status", order="occurred_at.desc,id.asc")
            stamps = [datetime.fromisoformat(r["occurred_at"]) for r in rows if r["event_type"] == "simulator_status"]
            if not stamps or max(stamps) > now:
                return "No reliable feeder report.", True
            latest = max(stamps)
            return f"Feeder last reported at {observed(latest)}.", now - latest > timedelta(seconds=20)

        if topic == "schedules":
            rows = await records(client, rest, feeder, "feeding_schedules", remote_owner="eq." + owner,
                execute_remotely="eq.true", order="local_time.asc,id.asc",
                select="feeder_id,remote_owner,execute_remotely,enabled,local_time,bowls(position)")
            slots = []
            for row in rows:
                if row["remote_owner"] != owner or row["execute_remotely"] is not True:
                    raise HTTPException(403)
                position = row["bowls"]["position"]
                if type(position) is int and position in (1, 2, 3) and (not bowl or bowl == position):
                    clock = datetime.strptime(row["local_time"][:5], "%H:%M").strftime("%H:%M")
                    slots.append(f"Bowl {position} at {clock} ({'enabled' if row['enabled'] is True else 'disabled'})")
            if not slots:
                return "No matching remote schedules recorded.", False
            return (f"{len(slots)} schedule(s) in their configured local times. " + ", ".join(slots[:8])
                    + (". See Schedule for the rest." if len(slots) > 8 else "."), False)

        start = now - timedelta(days=days)
        rows = await records(client, rest, feeder, "food_detections", captured_at="gte." + start.isoformat(),
            select="feeder_id,captured_at,food_class,success,uncertain,bowls(position)",
            order="captured_at.desc,id.asc")
        latest = {}
        for row in rows:
            position = row["bowls"]["position"]
            stamp = datetime.fromisoformat(row["captured_at"])
            if (type(position) is int and position in (1, 2, 3) and (not bowl or position == bowl)
                    and start <= stamp <= now and position not in latest):
                certain = row["success"] is True and row["uncertain"] is False
                latest[position] = (stamp, FOOD.get(row["food_class"], "unclear") if certain else "unclear")
        if not latest:
            return "No matching bowl scans in this period.", True
        return (" ".join(f"Bowl {n} recorded {label} at {observed(at)}." for n, (at, label) in sorted(latest.items())),
                any(now - at > timedelta(days=1) for at, _ in latest.values()))


@router.post("/feeder-question")
def answer(request: Request, response: Response, body: Question):
    feeder = str(body.feeder_id)
    token = bearer(request, response, feeder)
    question, bowl = parse_question(body.question, body.days)
    if not body.consent:
        raise HTTPException(403)
    owner = anyio.from_thread.run(current_owner, token, feeder)
    prompt = ("Select the read-only topic: status for connectivity, bowls for contents, schedules for configured "
              "times, history for past activity counts. Reject actions and unsupported questions as unsupported. "
              "Question: " + question)
    topic = text_answer(request.app.state, body, owner, token, ASSISTANT, prompt, Topic).topic
    if (topic == "unsupported" or (bowl and topic not in ("bowls", "schedules"))
            or (topic == "status" and not set(question.split()) & {"feeder", "report", "status", "connection", "online", "offline"})):
        raise HTTPException(422, "Unsupported question.")
    result, stale = anyio.from_thread.run(facts, token, feeder, owner, topic, bowl, body.days)
    return dict(feeder_id=feeder, days=body.days, as_of=datetime.now(timezone.utc), stale=stale, answer=result)
