"""One foreground, server-authorized fallback per low-margin detection."""
import asyncio
import base64
import io
import json
import logging
import os
import sqlite3
from contextlib import closing
from time import monotonic, time

import anyio
import httpx
from pydantic import BaseModel, ConfigDict, Field, PositiveInt

from analyze_food import FOOD_CLASS_DISPLAY_NAMES, FOOD_CLASSIFICATION_SCHEMA

LOG = logging.getLogger("uvicorn.error.pawplate.ai")
SNAPSHOT = "gpt-5.4-mini-2026-03-17"
MAX_OUTPUT = 256
MAX_INPUT = 400_000  # Reserve the entire context at uncached rates, including image tokens.
PURPOSE = "routine_fallback"


class Policy(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    enabled: bool
    opt_in_for: str
    image_consent_for: str
    healthy_until: PositiveInt
    prices_until: PositiveInt
    # Operator-verified nanodollars per token including applicable uplifts.
    input_nano: int = Field(ge=750)
    output_nano: int = Field(ge=4500)
    global_limit_nano: PositiveInt
    fallback_limit_nano: PositiveInt
    global_rpm: PositiveInt
    fallback_rpm: PositiveInt

    def cost(self, inputs, outputs):
        return inputs * self.input_nano + outputs * self.output_nano


def reserve(db, policy, key, amount):
    # Serialize the check and charge across workers, including after a restart.
    with db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("""CREATE TABLE IF NOT EXISTS spend (
            purpose TEXT, id TEXT, at REAL, cost INTEGER, halted INTEGER DEFAULT 0,
            PRIMARY KEY(purpose, id))""")
        now = time()
        for scope, budget, rpm in ((None, policy.global_limit_nano, policy.global_rpm),
                                   (PURPOSE, policy.fallback_limit_nano, policy.fallback_rpm)):
            spent, count, halted = db.execute("""
                SELECT coalesce(sum(cost), 0), count(*) FILTER (WHERE at >= ?), max(halted)
                FROM spend WHERE ? IS NULL OR purpose = ?""", (now - 60, scope, scope)).fetchone()
            if halted or spent + amount > budget or count >= rpm:
                return False
        return db.execute("INSERT OR IGNORE INTO spend(purpose,id,at,cost) VALUES (?,?,?,?)",
                          (PURPOSE, key, now, amount)).rowcount == 1


def unique_fields(pairs):
    # JSON's usual last-value-wins behavior can conceal a conflicting uncertainty flag.
    fields = dict(pairs)
    if len(fields) != len(pairs):
        raise ValueError("Duplicate response field")
    return fields


async def request(crop, token, deadline):
    buffer = io.BytesIO()
    # Re-encode only the center pixels, without EXIF, comments or filenames.
    pixels = crop.resize((512, 512))
    pixels.info.clear()
    pixels.save(buffer, "JPEG", quality=85)
    encoded = base64.b64encode(buffer.getvalue()).decode("ascii")
    payload = {
        "model": SNAPSHOT, "store": False, "max_output_tokens": MAX_OUTPUT,
        "input": [{"role": "user", "content": [
            {"type": "input_text", "text": "Classify bowl contents only. Smooth wet food is pate, chunks in "
             "gravy are stew. For unclear, ambiguous or obstructed images set uncertain=true and confidence=low."},
            {"type": "input_image", "image_url": "data:image/jpeg;base64," + encoded, "detail": "high"},
        ]}],
        "text": {"format": {"type": "json_schema", "name": "bowl", "strict": True,
                            "schema": FOOD_CLASSIFICATION_SCHEMA}},
    }
    # Direct Responses API POST. No SDK retries, redirects, proxies or conversation state.
    async with httpx.AsyncClient(trust_env=False) as client:
        remaining = deadline - monotonic()
        if remaining <= 0:
            raise TimeoutError
        async with asyncio.timeout(remaining):
            response = await client.post("https://api.openai.com/v1/responses", json=payload,
                                         headers={"Authorization": "Bearer " + token}, timeout=remaining)
            response.raise_for_status()
            return response.json(object_pairs_hook=unique_fields)


def accepted(data):
    if data["status"] != "completed":
        return None
    message, = [item for item in data["output"] if item["type"] == "message"]
    content, = message["content"]
    if message["status"] != "completed" or content["type"] != "output_text":
        return None
    result = json.loads(content["text"], object_pairs_hook=unique_fields)
    if (set(result) == set(FOOD_CLASSIFICATION_SCHEMA["required"])
            and result["food_class"] in FOOD_CLASS_DISPLAY_NAMES
            and result["confidence"] in ("medium", "high") and result["uncertain"] is False
            and isinstance(result["notes"], str)):
        return result["food_class"], result["confidence"]
    return None


def fallback(crop, detection_id, deadline, results_dir):
    start = monotonic()
    outcome, cost, inputs, outputs = "denied", 0, None, None
    try:
        policy = Policy.model_validate(json.loads(os.environ.get("PAWPLATE_AI_FALLBACK", "{}"),
                                                  object_pairs_hook=unique_fields))
        feeder = os.getenv("PAWPLATE_AI_FEEDER_ID", "").strip()
        token = os.getenv("PAWPLATE_AI_API_KEY", "").strip()
        expires = min(policy.healthy_until, policy.prices_until)
        if (not policy.enabled or not feeder or feeder != policy.opt_in_for or feeder != policy.image_consent_for
                or not token or expires <= time() or deadline <= start):
            return None
        deadline = min(deadline, start + 3, start + expires - time())
        amount = policy.cost(MAX_INPUT, MAX_OUTPUT)
        with closing(sqlite3.connect(results_dir / "ai-spend.sqlite3", timeout=.1)) as db:
            if not reserve(db, policy, detection_id, amount):
                return None
            # Keep the full charge on timeout, missing usage, crash or uncertain billing.
            cost, outcome = amount, "unavailable"
            # Use FastAPI's loop so a timed-out DNS lookup cannot delay worker shutdown.
            data = anyio.from_thread.run(request, crop, token, deadline)
            if data.get("model") != SNAPSHOT:
                with db:
                    db.execute("UPDATE spend SET halted=1 WHERE purpose=? AND id=?", (PURPOSE, detection_id))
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
                db.execute("UPDATE spend SET cost=?, halted=? WHERE purpose=? AND id=?",
                           (cost, halt, PURPOSE, detection_id))
            if halt or monotonic() >= deadline:
                return None
            answer = accepted(data)
            outcome = "accepted" if answer else "unclear"
            return answer
    except (KeyError, ValueError, TypeError, AttributeError, OverflowError, RuntimeError, OSError,
            sqlite3.Error, httpx.HTTPError):
        # Provider and validation errors can contain request content. Never log them.
        return None
    finally:
        LOG.info("purpose=%s id=%s model=%s outcome=%s seconds=%.3f in=%s out=%s nano_usd=%s",
                 PURPOSE, detection_id, SNAPSHOT, outcome, monotonic() - start, inputs, outputs, cost)
