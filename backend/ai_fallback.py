"""Bounded provider requests for routine fallback and owner-requested observations."""
import asyncio
import base64
import io
import json
import logging
import os
import sqlite3
from pathlib import Path
from time import monotonic, time

import anyio
import httpx
from pydantic import BaseModel, ConfigDict, Field, PositiveInt

from ai_access import routine_owner, still_owner
from ai_ledger import allowed_revision, ledger, reserve
from analyze_food import FOOD_CLASS_DISPLAY_NAMES, FOOD_CLASSIFICATION_SCHEMA

LOG = logging.getLogger("uvicorn.error.pawplate.ai")
SNAPSHOT = "gpt-5.4-mini-2026-03-17"
MAX_OUTPUT = 256
MAX_INPUT = 400_000  # Reserve the entire context at uncached rates, including image tokens.
PURPOSE = "routine_fallback"
ANALYSIS = "bowl_analysis"
INSIGHTS = "insights"
ASSISTANT = "assistant"
PURPOSES = (PURPOSE, ANALYSIS, INSIGHTS, ASSISTANT)


class CloudPolicy(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    enabled: bool
    owner_id: str
    opt_in_for: str
    healthy_until: PositiveInt
    prices_until: PositiveInt
    # Operator-verified nanodollars per token including applicable uplifts.
    input_nano: int = Field(ge=750)
    output_nano: int = Field(ge=4500)
    global_limit_nano: PositiveInt
    global_rpm: PositiveInt

    def cost(self, inputs, outputs):
        return inputs * self.input_nano + outputs * self.output_nano

    @property
    def shared_terms(self):
        return self.global_limit_nano, self.global_rpm, self.input_nano, self.output_nano


class Policy(CloudPolicy):
    image_consent_for: str
    limit_nano: PositiveInt = Field(alias="fallback_limit_nano")
    rpm: PositiveInt = Field(alias="fallback_rpm")


class AnalysisPolicy(CloudPolicy):
    image_consent_for: str
    limit_nano: PositiveInt = Field(alias="analysis_limit_nano")
    rpm: PositiveInt = Field(alias="analysis_rpm")


class TextPolicy(CloudPolicy):
    data_consent_for: str
    limit_nano: PositiveInt
    rpm: PositiveInt


def current_policy(purpose):
    try:
        if purpose == PURPOSE:
            raw = os.environ["PAWPLATE_AI_FALLBACK"]
            model = Policy
        elif purpose in PURPOSES:
            name = "ANALYSIS" if purpose == ANALYSIS else purpose.upper()
            raw = Path(os.environ[f"PAWPLATE_AI_{name}_POLICY"]).read_text(encoding="utf-8")
            model = AnalysisPolicy if purpose == ANALYSIS else TextPolicy
        else:
            return None
        return model.model_validate(json.loads(raw, object_pairs_hook=unique_fields))
    except (KeyError, ValueError, OSError, RecursionError):
        return None


def authorized_policy(purpose):
    policy = current_policy(purpose)
    feeder = os.getenv("PAWPLATE_AI_FEEDER_ID", "").strip()
    if (not policy or not policy.enabled or not feeder or feeder != policy.opt_in_for
            or feeder != (policy.data_consent_for if isinstance(policy, TextPolicy) else policy.image_consent_for)
            or min(policy.healthy_until, policy.prices_until) <= time()
            or not os.getenv("PAWPLATE_AI_API_KEY", "").strip()):
        return None
    for scope in PURPOSES:
        other = current_policy(scope) if scope != purpose else None
        if other and other.enabled and other.shared_terms != policy.shared_terms:
            return None
    return policy


def unique_fields(pairs):
    # JSON's usual last-value-wins behavior can conceal a conflicting uncertainty flag.
    fields = dict(pairs)
    if len(fields) != len(pairs):
        raise ValueError("Duplicate response field")
    return fields


class Revoked(Exception):
    """The request has definitely not left the gateway."""


def image_input(crop):
    buffer = io.BytesIO()
    # Re-encode only the center pixels, without EXIF, comments or filenames.
    pixels = crop.resize((512, 512))
    pixels.info.clear()
    pixels.save(buffer, "JPEG", quality=85)
    encoded = base64.b64encode(buffer.getvalue()).decode("ascii")
    return {"type": "input_image", "image_url": "data:image/jpeg;base64," + encoded, "detail": "high"}


def still_allowed(directory, policy, purpose, revision):
    with ledger(directory) as db:
        return (allowed_revision(db, policy, purpose) == revision
                and authorized_policy(purpose) == policy
                and not db.execute("SELECT 1 FROM spend WHERE halted=1").fetchone())


async def request(crop, token, deadline, prompt, schema, policy, purpose, directory, revision, session):
    content = [{"type": "input_text", "text": prompt}]
    if purpose in (PURPOSE, ANALYSIS):
        content.append(image_input(crop))
    payload = {
        "model": SNAPSHOT, "store": False, "max_output_tokens": MAX_OUTPUT,
        "input": [{"role": "user", "content": content}],
        "text": {"format": {"type": "json_schema", "name": "bowl", "strict": True,
                            "schema": schema}},
    }
    # Direct Responses API POST. No SDK retries, redirects, proxies or conversation state.
    async with httpx.AsyncClient(trust_env=False) as client:
        if purpose == PURPOSE:
            verified = await routine_owner(policy.opt_in_for, policy.owner_id, deadline)
        else:
            verified = await still_owner(session, policy.opt_in_for, policy.owner_id, deadline)
        if not verified:
            raise Revoked
        if not await asyncio.to_thread(still_allowed, directory, policy, purpose, revision):
            raise Revoked
        remaining = deadline - monotonic()
        if remaining <= 0:
            raise TimeoutError
        async with asyncio.timeout(remaining):
            response = await client.post("https://api.openai.com/v1/responses", json=payload,
                                         headers={"Authorization": "Bearer " + token}, timeout=remaining)
            response.raise_for_status()
            return response.json(object_pairs_hook=unique_fields)


def extract_result(data):
    if data["status"] != "completed":
        return None
    message, = [item for item in data["output"] if item["type"] == "message"]
    content, = message["content"]
    if message["status"] != "completed" or content["type"] != "output_text":
        return None
    return json.loads(content["text"], object_pairs_hook=unique_fields)


def accepted(result):
    if (set(result) == set(FOOD_CLASSIFICATION_SCHEMA["required"])
            and result["food_class"] in FOOD_CLASS_DISPLAY_NAMES
            and result["confidence"] in ("medium", "high") and result["uncertain"] is False
            and isinstance(result["notes"], str)):
        return result["food_class"], result["confidence"]
    return None


def fallback(crop, detection_id, deadline, results_dir, policy):
    if not policy or policy != authorized_policy(PURPOSE):
        return None
    prompt = ("Classify bowl contents only. Smooth wet food is pate, chunks in "
              "gravy are stew. For unclear, ambiguous or obstructed images set uncertain=true and confidence=low.")
    return dispatch(crop, detection_id, deadline, results_dir, policy, PURPOSE, prompt,
                    FOOD_CLASSIFICATION_SCHEMA, accepted)


def dispatch(crop, detection_id, deadline, results_dir, policy, purpose, prompt, schema, validate, *, session=None):
    start = monotonic()
    outcome, cost, inputs, outputs = "denied", 0, None, None
    try:
        if policy is None or deadline <= start:
            return None
        token = os.getenv("PAWPLATE_AI_API_KEY", "").strip()
        expires = min(policy.healthy_until, policy.prices_until)
        deadline = min(deadline, start + 3, start + expires - time())
        amount = policy.cost(MAX_INPUT, MAX_OUTPUT)
        with ledger(results_dir) as db:
            revision = reserve(db, policy, detection_id, amount, purpose)
            if not revision:
                return None
            # Keep the full charge on timeout, missing usage, crash or uncertain billing.
            cost, outcome = amount, "unavailable"
            # Use FastAPI's loop so a timed-out DNS lookup cannot delay worker shutdown.
            try:
                data = anyio.from_thread.run(request, crop, token, deadline, prompt, schema, policy, purpose,
                                             results_dir, revision, session)
            except Revoked:
                with db:
                    db.execute("DELETE FROM spend WHERE purpose=? AND id=?", (purpose, detection_id))
                cost, outcome = 0, "denied"
                return None
            if data.get("model") != SNAPSHOT:
                with db:
                    db.execute("UPDATE spend SET halted=1 WHERE purpose=? AND id=?", (purpose, detection_id))
                return None
            usage = data["usage"]
            counts = usage["input_tokens"], usage["output_tokens"]
            if not all(type(value) is int and value >= 0 for value in counts):
                return None
            inputs, outputs = counts
            # Latch overages without binding potentially oversized integers to SQLite.
            halt = inputs > MAX_INPUT or outputs > MAX_OUTPUT
            if not halt:
                cost = policy.cost(inputs, outputs)
            with db:
                db.execute("UPDATE spend SET cost=?, halted=?, settled=? WHERE purpose=? AND id=?",
                           (cost, halt, not halt, purpose, detection_id))
            if halt or monotonic() >= deadline:
                return None
            answer = validate(extract_result(data))
            outcome = "accepted" if answer else "unclear"
            return answer
    except (KeyError, ValueError, TypeError, AttributeError, OverflowError, RuntimeError, OSError,
            sqlite3.Error, httpx.HTTPError):
        # Provider and validation errors can contain request content. Never log them.
        return None
    finally:
        LOG.info("purpose=%s id=%s model=%s outcome=%s seconds=%.3f in=%s out=%s nano_usd=%s",
                 purpose, detection_id, SNAPSHOT, outcome, monotonic() - start, inputs, outputs, cost)
