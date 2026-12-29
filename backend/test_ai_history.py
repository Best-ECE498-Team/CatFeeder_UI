"""Gateway checks with synthetic owner-scoped PostgREST rows and intercepted model requests."""
import json
import os
from datetime import datetime, timedelta, timezone
from time import time
from unittest.mock import patch
from uuid import uuid4

import httpx
from fastapi.testclient import TestClient

from test_ai_detection import GatewayFixture
from ai_ledger import ledger, save


class HistoryFixture(GatewayFixture):
    def setUp(self):
        super().setUp()
        self.owner, self.feeder = str(uuid4()), str(uuid4())
        self.policy = dict(enabled=True, owner_id=self.owner, opt_in_for=self.feeder, data_consent_for=self.feeder,
                           healthy_until=int(time()) + 600, prices_until=int(time()) + 600,
                           input_nano=750, output_nano=4500, global_limit_nano=10**10,
                           limit_nano=10**9, global_rpm=10, rpm=5)
        self.file = self.photo.parent / "insights.json"
        self.file.write_text(json.dumps(self.policy))
        os.environ.update(PAWPLATE_AI_FEEDER_ID=self.feeder, PAWPLATE_AI_API_KEY="secret",
                          PAWPLATE_AI_INSIGHTS_POLICY=str(self.file), PAWPLATE_SUPABASE_URL="https://auth.invalid",
                          PAWPLATE_SUPABASE_PUBLISHABLE_KEY="sb_publishable_fixture")
        self.client = self.enterContext(TestClient(self.api.app))
        self.client.headers["Authorization"] = "Bearer owner"
        self.rows = {"feeders": [{"id": self.feeder, "owner_id": self.owner}],
                     "feeder_events": [], "simulator_feed_requests": []}
        self.get = self.enterContext(patch.object(httpx.AsyncClient, "get", side_effect=self.read))
        self.post = self.enterContext(patch.object(httpx.AsyncClient, "post"))
        self.query = dict(feeder_id=self.feeder, days=7)
        self.body = dict(**self.query, consent=True, request_id=str(uuid4()))
        self.now = datetime.now(timezone.utc)

    def read(self, url, **kwargs):
        table = url.split("/")[-1]
        if table == "user":
            data = {"id": self.owner}
        else:
            params = kwargs["params"]
            if table != "feeders":
                self.assertEqual(params["feeder_id"], "eq." + self.feeder)
            data = self.rows[table][int(params.get("offset", 0)):]
        return httpx.Response(200, request=httpx.Request("GET", url), json=data)

    def row(self, table, **values):
        self.rows[table].append(dict(id=str(uuid4()), feeder_id=self.feeder, **values))

    def reply(self, **answer):
        from ai_fallback import SNAPSHOT
        self.post.return_value = httpx.Response(200, request=httpx.Request("POST", "https://test.invalid"),
            json=dict(model=SNAPSHOT, status="completed", usage=dict(input_tokens=100, output_tokens=20),
                      output=[dict(type="message", status="completed",
                                   content=[dict(type="output_text", text=json.dumps(answer))])]))


class InsightsTests(HistoryFixture):
    def summary(self):
        res = self.client.get("/feeding-insights", params=self.query)
        self.assertEqual(res.status_code, 200)
        return res.json()

    def test_highlight_skips_stale_counts_and_fresh_requests_without_activity(self):
        with ledger(self.api.RESULTS_DIR) as db:
            save(db, self.owner, self.feeder, 0, True, {"insights": True})
        self.row("feeder_events", event_type="schedule_change",
                 occurred_at=(self.now - timedelta(hours=25)).isoformat())
        stale = self.client.post("/feeding-insights", json=self.body).json()
        self.assertEqual((stale["stale"], stale["changes"], stale["highlight"]), (True, 1, None))
        self.row("simulator_feed_requests", requested_by=self.owner, status="failed",
                 created_at=self.now.isoformat(), finished_at=None, schedule_id=None)
        body = dict(self.body, days=1, request_id=str(uuid4()))
        fresh = self.client.post("/feeding-insights", json=body).json()
        self.assertEqual((fresh["stale"], fresh["requests"], fresh["highlight"]), (False, 1, None))
        self.post.assert_not_called()

    def test_period_counts_and_freshness(self):
        self.assertIsNone(self.summary()["latest"])
        old = (self.now - timedelta(days=6)).isoformat()
        self.row("feeder_events", event_type="schedule_change", occurred_at=old)
        self.assertTrue(self.summary()["stale"])
        for days in (2, 9):
            self.row("feeder_events", event_type="simulator_detection", occurred_at=(self.now-timedelta(days=days)).isoformat())
        for status, stamp in (("completed", old), ("completed", self.now.isoformat()), ("failed", old)):
            self.row("simulator_feed_requests", status=status, created_at=stamp, finished_at=stamp,
                     schedule_id=None if stamp == old else str(uuid4()), requested_by=self.owner)
        result = self.summary()
        self.assertEqual([result[k] for k in ("scans", "changes", "requests", "completed", "scheduled",
                                              "first_half", "second_half", "stale")], [1, 1, 3, 2, 1, 1, 1, False])
        self.assertEqual(datetime.fromisoformat(result["latest"]), self.now)
        self.post.assert_not_called()

    def test_deduplicate_scans_and_count_completions_across_cutoff(self):
        details = json.dumps(dict(source_detection_id=str(uuid4())))
        for _ in range(2):
            self.row("feeder_events", event_type="simulator_detection", details=details, occurred_at=self.now.isoformat())
        self.row("simulator_feed_requests", requested_by=self.owner, status="completed", schedule_id=None,
                 created_at=(self.now - timedelta(days=7, seconds=5)).isoformat(),
                 finished_at=(self.now - timedelta(days=6, hours=23)).isoformat())
        result = self.summary()
        self.assertEqual((result["scans"], result["requests"], result["completed"]), (1, 0, 1))

    def test_scope_and_offline(self):
        self.assertEqual(self.client.get("/feeding-insights", params=dict(self.query, feeder_id=str(uuid4()))).status_code, 403)
        self.get.assert_not_called()
        self.row("feeder_events", event_type="schedule_change", occurred_at=self.now.isoformat())
        self.rows["feeder_events"][0]["feeder_id"] = str(uuid4())
        self.assertEqual(self.client.get("/feeding-insights", params=self.query).status_code, 403)
        self.rows["feeders"].clear()
        self.assertEqual(self.client.get("/feeding-insights", params=self.query).status_code, 403)
        self.get.side_effect = httpx.ReadTimeout("private")
        self.assertEqual(self.client.get("/feeding-insights", params=self.query).status_code, 503)
        self.post.assert_not_called()

    def test_explicit_summary_has_only_counts_and_bounded_output(self):
        with ledger(self.api.RESULTS_DIR) as db:
            save(db, self.owner, self.feeder, 0, True, {"insights": True})
        self.row("feeder_events", event_type="simulator_detection", occurred_at=self.now.isoformat(), details="private")
        submit = lambda **changes: self.client.post("/feeding-insights", json=dict(self.body, **changes))
        self.assertEqual(submit(consent=False).status_code, 403)
        self.file.write_text(json.dumps(dict(self.policy, enabled=False)))
        self.assertEqual(submit().status_code, 403)
        self.post.assert_not_called()
        self.file.write_text(json.dumps(self.policy))
        self.reply(highlight="scans")
        self.assertEqual(submit().json()["highlight"], "scans")
        self.assertNotEqual(submit().status_code, 200)
        self.post.assert_awaited_once()
        payload = str(self.post.call_args.kwargs["json"])
        for secret in ("private", "input_image", self.feeder, self.owner):
            self.assertNotIn(secret, payload)
        self.reply(highlight="invented")
        self.assertEqual(submit(request_id=str(uuid4())).status_code, 503)
