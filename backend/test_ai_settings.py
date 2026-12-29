import json
import os
import sqlite3
from contextlib import closing
from unittest.mock import patch
from uuid import uuid4

import httpx
from fastapi.testclient import TestClient

from test_ai_history import HistoryFixture


class SettingsTests(HistoryFixture):
    def setUp(self):
        super().setUp()
        self.permissions = dict(routine_fallback=False, bowl_analysis=False, insights=True, assistant=False)
        self.row("feeder_events", event_type="simulator_detection", occurred_at=self.now.isoformat())
        self.reply(highlight="scans")

    def settings(self):
        result = self.client.get("/ai-settings", params={"feeder_id": self.feeder})
        self.assertEqual(result.status_code, 200)
        self.assertNotIn("secret", result.text)
        return result.json()

    def save(self, revision=0, **changes):
        body = dict(feeder_id=self.feeder, revision=revision, enabled=True, permissions=self.permissions)
        return self.client.post("/ai-settings", json=dict(body, **changes))

    def send(self, **changes):
        return self.client.post("/feeding-insights", json=dict(self.body, **changes))

    def usage(self):
        return next(p for p in self.settings()["purposes"] if p["purpose"] == "insights")

    def test_opt_in_revocation_and_restart(self):
        self.assertFalse(self.settings()["enabled"])
        self.assertNotEqual(self.send().status_code, 200)
        self.assertEqual(self.save(limit_nano=10**12).status_code, 422)
        self.assertEqual(self.save().status_code, 200)
        self.assertEqual(self.save().status_code, 409)
        os.environ["PAWPLATE_AI_ASSISTANT_POLICY"] = str(self.file)
        question = dict(self.body, question="Is the feeder online?")
        self.assertNotEqual(self.client.post("/feeder-question", json=question).status_code, 200)
        self.post.assert_not_called()
        self.assertEqual(self.send().status_code, 200)
        self.assertEqual(self.usage()["reconciled_nano"], 165000)
        self.assertEqual(self.usage()["held_nano"], 0)
        with TestClient(self.api.app) as restarted:
            restarted.headers.update(self.client.headers)
            self.assertNotEqual(restarted.post("/feeding-insights", json=self.body).status_code, 200)
        self.assertEqual(self.save(1, enabled=False).status_code, 200)
        self.assertEqual(self.save(1).status_code, 409)
        self.assertNotEqual(self.send(request_id=str(uuid4())).status_code, 200)
        self.assertEqual(self.usage()["requests"], 1)
        self.post.assert_awaited_once()

    def test_usage_scope_and_failure(self):
        self.assertEqual(self.save().status_code, 200)
        self.post.side_effect = httpx.ReadTimeout("secret")
        self.assertEqual(self.send().status_code, 503)
        self.assertEqual(self.usage()["held_nano"], 301152000)
        self.assertEqual(self.usage()["reconciled_nano"], 0)
        self.assertEqual(self.save(1, feeder_id=str(uuid4())).status_code, 403)
        self.rows["feeders"].clear()
        self.assertEqual(self.save(1).status_code, 403)
        self.owner = str(uuid4())
        self.rows["feeders"].append(dict(id=self.feeder, owner_id=self.owner))
        self.assertFalse(self.settings()["enabled"])
        self.assertEqual(self.usage()["requests"], 0)
        self.assertIsNone(self.usage()["limit_nano"])

    def test_revocation_just_before_send(self):
        import ai_fallback
        self.assertEqual(self.save().status_code, 200)
        real = ai_fallback.reserve
        def revoke(*args):
            result = real(*args)
            self.assertEqual(self.save(1, enabled=False).status_code, 200)
            return result
        with patch.object(ai_fallback, "reserve", side_effect=revoke):
            self.assertNotEqual(self.send().status_code, 200)
        self.post.assert_not_called()
        self.assertEqual(self.usage()["held_nano"], 0)

    def test_transfer_after_reservation(self):
        import ai_fallback
        self.assertEqual(self.save().status_code, 200)
        real = ai_fallback.reserve
        def transfer(*args):
            result = real(*args)
            self.rows["feeders"].clear()
            return result
        with patch.object(ai_fallback, "reserve", side_effect=transfer):
            self.assertEqual(self.send().status_code, 503)
        self.post.assert_not_called()
        self.rows["feeders"].append(dict(id=self.feeder, owner_id=self.owner))
        self.assertEqual(self.usage()["held_nano"], 0)

    def test_conflicting_prices_block_dispatch_and_usage_estimates(self):
        self.assertEqual(self.save().status_code, 200)
        other = self.file.with_name("assistant.json")
        os.environ["PAWPLATE_AI_ASSISTANT_POLICY"] = str(other)
        for rates in (dict(input_nano=1000), dict(output_nano=5000)):
            with self.subTest(rates=rates):
                other.write_text(json.dumps(dict(self.policy, **rates)))
                self.assertEqual(self.send(request_id=str(uuid4())).status_code, 403)
                self.assertEqual(self.usage()["status"], "unavailable")
                self.assertIsNone(self.settings()["minimum_reservation_nano"])
        self.post.assert_not_called()
        other.write_text(json.dumps(self.policy))
        self.assertEqual(self.usage()["status"], "ready")

    def test_existing_unowned_charges_and_limits(self):
        with closing(sqlite3.connect(self.api.RESULTS_DIR / "ai-spend.sqlite3")) as db, db:
            db.execute("CREATE TABLE spend(purpose TEXT,id TEXT,at REAL,cost INTEGER,halted INTEGER DEFAULT 0, PRIMARY KEY(purpose,id))")
            db.execute("INSERT INTO spend VALUES('insights','prior',0,900000000,0)")
        self.assertEqual(self.save().status_code, 200)
        self.assertEqual(self.usage()["requests"], 0)
        self.assertEqual(self.usage()["status"], "exhausted")
        self.assertNotEqual(self.send().status_code, 200)
        self.post.assert_not_called()
        self.file.write_text(json.dumps(dict(self.policy, healthy_until=1)))
        self.assertEqual(self.usage()["status"], "expired")
        self.file.write_text(json.dumps(dict(self.policy, limit_nano=0)))
        self.assertNotEqual(self.send().status_code, 200)
        self.post.assert_not_called()
