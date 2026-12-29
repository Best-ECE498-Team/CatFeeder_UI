"""Exercise the cloud gate with generated pixels, synthetic policy and a fake transport."""
import asyncio
import base64
import io
import json
import os
import sqlite3
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from time import monotonic, time
from unittest.mock import patch

import anyio
import httpx
from ai_ledger import ledger, save
from PIL import Image

with patch.dict(os.environ, PYTHON_DOTENV_DISABLED="1"):
    import ai_fallback as cloud


class CloudTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(TemporaryDirectory()))
        self.crop = Image.effect_noise((720, 720), 45).convert("RGB")
        self.crop.info["comment"] = b"private"
        self.enterContext(patch.dict(os.environ, {"SystemRoot": os.getenv("SystemRoot", ""),
                                                 "PAWPLATE_AI_FEEDER_ID": "unit",
                                                 "PAWPLATE_AI_API_KEY": "test-only"}, clear=True))
        os.environ.update(PAWPLATE_SUPABASE_URL="https://fixture.supabase.co",
                          PAWPLATE_AI_SUPABASE_SECRET_KEY="sb_secret_fixture")
        self.get = self.enterContext(patch.object(httpx.AsyncClient, "get"))
        self.get.return_value = httpx.Response(200, json=[dict(id="unit", owner_id="owner")])
        with ledger(self.root) as db:
            save(db, "owner", "unit", 0, True, {"routine_fallback": True})
        self.policy = dict(enabled=True, owner_id="owner", opt_in_for="unit", image_consent_for="unit",
                           healthy_until=int(time()) + 60, prices_until=int(time()) + 60,
                           input_nano=750, output_nano=4500, global_limit_nano=10**10,
                           fallback_limit_nano=10**10, global_rpm=40, fallback_rpm=40)
        self.configure()
        self.post = self.enterContext(patch.object(httpx.AsyncClient, "post"))
        self.answer = dict(food_class="milk_bowl", confidence="medium", uncertain=False, notes="private text")
        self.reply()

    def reply(self, **changes):
        data = dict(model=cloud.SNAPSHOT, status="completed", usage={"input_tokens": 100, "output_tokens": 20},
                    output=[dict(type="message", status="completed",
                                 content=[dict(type="output_text", text=json.dumps(self.answer))])])
        self.post.return_value = httpx.Response(200, request=httpx.Request("POST", "https://test.invalid"),
                                               json={**data, **changes})

    def configure(self, **changes):
        os.environ["PAWPLATE_AI_FALLBACK"] = json.dumps({**self.policy, **changes})

    def call(self, key="scan", remaining=90):
        return anyio.run(anyio.to_thread.run_sync, cloud.fallback, self.crop, key, monotonic() + remaining,
                         self.root, cloud.authorized_policy(cloud.PURPOSE))

    def test_no_dispatch_without_current_permissions_limits_or_deadline(self):
        for field, value in (("enabled", False), ("enabled", "yes"), ("opt_in_for", "other"),
                             ("image_consent_for", "other"), ("prices_until", 1), ("healthy_until", 1),
                             ("input_nano", 1), ("global_limit_nano", 10), ("fallback_limit_nano", 10),
                             ("global_rpm", 0), ("fallback_rpm", 0)):
            with self.subTest(field=field):
                self.configure(**{field: value})
                self.assertIsNone(self.call(field))
        self.configure()
        self.assertIsNone(self.call(remaining=-1))
        del os.environ["PAWPLATE_AI_API_KEY"]
        self.assertIsNone(self.call())
        self.post.assert_not_called()

    def test_transfer_or_missing_owner_check_blocks_automatic_upload(self):
        self.get.return_value = httpx.Response(200, json=[])
        self.assertIsNone(self.call())
        self.get.assert_awaited_once()
        del os.environ["PAWPLATE_AI_SUPABASE_SECRET_KEY"]
        self.assertIsNone(self.call("another"))
        self.post.assert_not_called()

    def test_sanitized_single_call_and_durable_reconciliation(self):
        with self.assertLogs("uvicorn.error.pawplate.ai", "INFO") as logs:
            self.assertEqual(self.call(), ("milk_bowl", "medium"))
        self.assertNotIn("private", str(logs.output))
        self.assertNotIn("test-only", str(logs.output))
        self.assertIsNone(self.call())
        self.post.assert_awaited_once()
        request = self.post.call_args.kwargs["json"]
        self.assertFalse(request["store"])
        self.assertNotIn("tools", request)
        self.assertEqual(request["model"], cloud.SNAPSHOT)
        url = request["input"][0]["content"][1]["image_url"]
        with Image.open(io.BytesIO(base64.b64decode(url.split(",")[1]))) as sent:
            self.assertEqual(sent.size, (512, 512))
            self.assertNotIn("comment", sent.info)
            self.assertFalse(sent.getexif())
        with closing(sqlite3.connect(self.root / "ai-spend.sqlite3")) as db:
            self.assertEqual(db.execute("SELECT cost FROM spend").fetchone(), (165000,))

    def test_reject_malformed_or_uncertain_response(self):
        for index, bad in enumerate((dict(uncertain=True), dict(uncertain=0), dict(confidence="low"),
                                     dict(food_class="other"), dict(notes=2), dict(extra=True))):
            with patch.dict(self.answer, bad):
                self.reply()
                self.assertIsNone(self.call(str(index)))
        self.reply(status="incomplete")
        self.assertIsNone(self.call("incomplete"))
        self.assertEqual(self.post.await_count, 7)

    def test_timeout_offline_and_unknown_usage_hold_reservation(self):
        self.configure(global_limit_nano=3 * (400000 * 750 + cloud.MAX_OUTPUT * 4500))
        self.post.side_effect = OSError()
        self.assertIsNone(self.call("offline"))
        self.assertIsNone(self.call("offline"))
        self.post.side_effect = None
        self.reply(usage=None)
        self.assertIsNone(self.call("unknown"))
        async def slow(*args, **kwargs):
            await asyncio.sleep(5)
        self.post.side_effect = slow
        self.assertIsNone(self.call("timeout", .15))
        self.assertIsNone(self.call("exhausted"))
        self.assertEqual(self.post.await_count, 3)

    def test_conflicting_fields_and_incomplete_message_never_confirm(self):
        for status, text in (("incomplete", json.dumps(self.answer)),
                             ("completed", '{"uncertain":true,' + json.dumps(self.answer)[1:])):
            self.reply(output=[dict(type="message", status=status, content=[dict(type="output_text", text=text)])])
            self.assertIsNone(self.call(status))
        self.assertEqual(self.post.await_count, 2)

    def test_above_reserve_halts_subsequent_dispatch(self):
        self.reply(usage={"input_tokens": 2**64, "output_tokens": 0})
        self.assertIsNone(self.call())
        self.assertIsNone(self.call("new"))
        self.post.assert_awaited_once()

    def test_concurrent_reservations_and_rate_caps(self):
        self.configure(fallback_rpm=1)
        with ThreadPoolExecutor(max_workers=4) as workers:
            results = list(workers.map(self.call, ("same", "same", "two", "three")))
        self.assertEqual(results.count(("milk_bowl", "medium")), 1)
        self.post.assert_awaited_once()
        self.configure(global_rpm=1)
        self.assertIsNone(self.call("four"))
        self.post.assert_awaited_once()
