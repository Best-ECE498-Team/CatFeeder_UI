"""Owner controls may narrow operator policy. The client never writes prices or caps."""
import sqlite3
from time import time
from uuid import UUID

import anyio
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field, StrictBool, StrictInt

from ai_access import bearer, current_owner, routine_credentials
from ai_fallback import (ANALYSIS, PURPOSE, PURPOSES, MAX_INPUT, MAX_OUTPUT,
                         authorized_policy, current_policy)
from ai_ledger import capacity, ledger, permissions, save

router = APIRouter()


class Grants(BaseModel, extra="forbid"):
    routine_fallback: StrictBool
    bowl_analysis: StrictBool
    insights: StrictBool
    assistant: StrictBool


class Settings(BaseModel, extra="forbid"):
    feeder_id: UUID
    revision: StrictInt = Field(ge=0, lt=2**53)
    enabled: StrictBool
    permissions: Grants


def availability(db, state, purpose, policy, enabled):
    if not policy:
        return "unavailable"
    if not enabled or not policy.enabled:
        return "disabled"
    if min(policy.prices_until, policy.healthy_until) <= time():
        return "expired"
    if state.ai_mode == "shadow" or authorized_policy(purpose) != policy:
        return "unavailable"
    if purpose in (PURPOSE, ANALYSIS) and (state.ai_mode != "hybrid" or not state.ai_provider):
        return "unavailable"
    if purpose == PURPOSE and not routine_credentials():
        return "unavailable"
    return capacity(db, policy, purpose, policy.cost(MAX_INPUT, MAX_OUTPUT))


def report(db, state, owner, feeder):
    revision, enabled, grants = permissions(db, owner, feeder)
    items = []
    limits = {}
    for purpose in PURPOSES:
        policy = current_policy(purpose)
        if policy and (policy.owner_id != owner or policy.opt_in_for != feeder):
            policy = None
        if policy and policy.enabled:
            limits[policy.shared_terms] = policy.cost(MAX_INPUT, MAX_OUTPUT)
        allowed = grants.get(purpose) is True
        requests, held, reconciled = db.execute("""
            SELECT count(*), coalesce(sum(cost) FILTER (WHERE settled=0),0),
                   coalesce(sum(cost) FILTER (WHERE settled=1),0)
            FROM spend WHERE owner=? AND feeder=? AND purpose=?""", (owner, feeder, purpose)).fetchone()
        items.append(dict(purpose=purpose, allowed=allowed, requests=requests, held_nano=held,
                          reconciled_nano=reconciled, limit_nano=policy.limit_nano if policy else None,
                          rpm=policy.rpm if policy else None,
                          status=availability(db, state, purpose, policy, enabled and allowed)))
    budget = rpm = reserve = None
    if len(limits) == 1:
        (budget, rpm, _, _), reserve = limits.popitem()
    return dict(feeder_id=feeder, revision=revision, enabled=enabled, global_limit_nano=budget,
                global_rpm=rpm, minimum_reservation_nano=reserve, purposes=items)


def access(request, response, feeder, change=None):
    token = bearer(request, response, feeder)
    owner = anyio.from_thread.run(current_owner, token, feeder)
    state = request.app.state
    try:
        with ledger(state.results_dir, existing=getattr(state, "require_ledger", False)) as db:
            if change:
                save(db, owner, feeder, change.revision, change.enabled, change.permissions.model_dump())
            db.execute("BEGIN")
            return report(db, state, owner, feeder)
    except (sqlite3.Error, ValueError, OverflowError):
        raise HTTPException(503, "AI settings unavailable.") from None


@router.get("/ai-settings")
def read(request: Request, response: Response, feeder_id: UUID):
    return access(request, response, str(feeder_id))


@router.post("/ai-settings")
def update(request: Request, response: Response, body: Settings):
    return access(request, response, str(body.feeder_id), body)
