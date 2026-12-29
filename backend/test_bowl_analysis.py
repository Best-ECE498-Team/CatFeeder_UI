"""Authenticated gateway requests with synthetic images and intercepted HTTP."""
import json
import os
import sqlite3
from contextlib import closing
from time import time
from unittest.mock import patch
from uuid import uuid4

import httpx
from fastapi.testclient import TestClient

import test_ai_detection as gateway
from ai_ledger import ledger, save


class AnalysisTests(gateway.GatewayFixture):
    def setUp(self):
        super().setUp()
        import ai_detection
        import ai_fallback
        self.owner, self.feeder = str(uuid4()), str(uuid4())
        self.policy = dict(enabled=True, owner_id=self.owner, opt_in_for=self.feeder, image_consent_for=self.feeder,
                           healthy_until=int(time()) + 600, prices_until=int(time()) + 600,
                           input_nano=750, output_nano=4500, global_limit_nano=10**10,
                           analysis_limit_nano=10**9, global_rpm=10, analysis_rpm=5)
        self.file = self.photo.parent / "policy.json"
        self.configure()
        os.environ.update(gateway.ACTIVE, PAWPLATE_AI_MODE="hybrid", PAWPLATE_AI_FEEDER_ID=self.feeder,
                          PAWPLATE_AI_API_KEY="provider", PAWPLATE_AI_ANALYSIS_POLICY=str(self.file),
                          PAWPLATE_SUPABASE_URL="https://auth.invalid", PAWPLATE_SUPABASE_PUBLISHABLE_KEY="sb_publishable_fixture")
        self.enterContext(patch.object(ai_detection, "verify_bundle"))
        init = self.enterContext(patch.object(ai_detection, "LocalClassifier"))
        init.return_value.classify.return_value = self.ai.LocalDecision("milk", "high", (), .1, "accepted")
        self.client = self.enterContext(TestClient(self.api.app))
        self.client.headers["Authorization"] = "Bearer owner"
        with ledger(self.api.RESULTS_DIR) as db:
            save(db, self.owner, self.feeder, 0, True, {"bowl_analysis": True, "routine_fallback": True})
        self.scan_result = self.scan(self.client).json()
        self.body = dict(feeder_id=self.feeder, detection_id=self.scan_result["detection_id"], image_consent=True)
        self.query = {"feeder_id": self.feeder}
        self.answer = dict(appearance="wet_food", texture="smooth", remaining="little", uncertain=True)
        self.user = {"id": self.owner}
        self.rows = [{"id": self.feeder, "owner_id": self.owner}]
        def authorize(url, **kwargs):
            return httpx.Response(200, request=httpx.Request("GET", url),
                                  json=self.user if url.endswith("/auth/v1/user") else self.rows)
        self.auth = self.enterContext(patch.object(httpx.AsyncClient, "get", side_effect=authorize))
        self.post = self.enterContext(patch.object(httpx.AsyncClient, "post"))
        self.post.return_value = httpx.Response(200, request=httpx.Request("POST", "https://test.invalid"),
            json=dict(model=ai_fallback.SNAPSHOT, status="completed", usage=dict(input_tokens=100, output_tokens=20),
                      output=[dict(type="message", status="completed",
                                   content=[dict(type="output_text", text=json.dumps(self.answer))])]))

    def configure(self, **changes):
        self.file.write_text(json.dumps({**self.policy, **changes}))

    def submit(self, **changes):
        return self.client.post("/bowl-analysis", json={**self.body, **changes})

    def test_confirm_once_preserve_scan(self):
        preview = self.client.get("/bowl-analysis", params=self.query)
        self.assertEqual(preview.json(), dict(self.query, **{k: self.scan_result[k]
                         for k in ("detection_id", "bowl_id", "captured_at")}))
        self.post.assert_not_called()
        self.assertEqual(self.submit().json(), self.answer)
        self.assertNotEqual(self.submit().status_code, 200)
        self.post.assert_awaited_once()
        self.assertEqual(self.auth.call_args.kwargs["params"]["owner_id"], "eq." + self.owner)
        self.assertNotIn("Bearer owner", str(self.post.call_args))
        self.assertEqual(self.post.call_args.kwargs["json"]["text"]["format"]["schema"]["additionalProperties"], False)
        self.assertEqual(self.client.get("/latest-detection").json(), self.scan_result)
        self.camera.assert_called_once()
        with closing(sqlite3.connect(self.api.RESULTS_DIR / "ai-spend.sqlite3")) as db:
            self.assertEqual(db.execute("SELECT purpose,cost FROM spend").fetchall(), [("bowl_analysis", 165000)])

    def test_only_hybrid_can_use_a_remembered_capture(self):
        for mode in ("shadow", "local_only", "legacy"):
            with self.subTest(mode=mode), patch.object(self.api.app.state, "ai_mode", mode):
                self.assertEqual(self.client.get("/bowl-analysis", params=self.query).status_code, 503)
                self.assertEqual(self.submit().status_code, 503)
        self.post.assert_not_called()

    def test_capture_cannot_inherit_a_new_policy_during_processing(self):
        process = self.api.process_food_image
        def change_owner(path):
            self.configure(owner_id=self.owner)
            return process(path)

        for initial in (dict(enabled=False), dict(owner_id=str(uuid4()))):
            with self.subTest(initial=initial), patch.object(self.api, "process_food_image", change_owner):
                self.configure(**initial)
                scan = self.scan(self.client)
                self.assertEqual(scan.status_code, 200)
                self.assertEqual(self.client.get("/bowl-analysis", params=self.query).status_code, 503)
                self.assertEqual(self.submit(detection_id=scan.json()["detection_id"]).status_code, 503)
        self.post.assert_not_called()

    def test_routine_fallback_cannot_inherit_a_new_capture_owner(self):
        routine = {k: v for k, v in self.policy.items() if k not in ("analysis_limit_nano", "analysis_rpm")}
        routine.update(fallback_limit_nano=10**9, fallback_rpm=2)
        os.environ.update(PAWPLATE_SUPABASE_URL="https://fixture.supabase.co",
                          PAWPLATE_AI_SUPABASE_SECRET_KEY="sb_secret_fixture",
                          PAWPLATE_AI_FALLBACK=json.dumps(dict(routine, owner_id=str(uuid4()))))
        def transfer(*args, **kwargs):
            os.environ["PAWPLATE_AI_FALLBACK"] = json.dumps(routine)
            return self.ai.LocalDecision("unclear", "low", (), .01, "low_margin")
        self.api.app.state.ai_provider.local.classify.side_effect = transfer
        self.assertEqual(self.scan(self.client).status_code, 200)
        self.post.assert_not_called()

    def test_denied_before_upload(self):
        del self.client.headers["Authorization"]
        self.assertEqual(self.submit().status_code, 401)
        self.client.headers["Authorization"] = "Bearer owner"
        for bad in (dict(feeder_id=str(uuid4())), dict(detection_id=str(uuid4())), dict(image_consent=False),
                    dict(image_consent="true"), dict(model="other"), dict(detection_id="../image")):
            self.assertGreaterEqual(self.submit(**bad).status_code, 400)
        self.rows.clear()
        self.assertEqual(self.submit().status_code, 403)
        self.rows.append(dict(id=self.feeder, owner_id=self.owner))
        self.user["id"] = str(uuid4())
        self.assertEqual(self.submit().status_code, 403)
        self.user["id"] = self.owner
        for bad in (dict(enabled=False), dict(image_consent_for="revoked"), dict(owner_id=str(uuid4())),
                    dict(healthy_until=1), dict(prices_until=1), dict(analysis_limit_nano=1), dict(global_limit_nano=1)):
            self.configure(**bad)
            self.assertGreaterEqual(self.submit().status_code, 400)
        self.configure()
        with patch("bowl_analysis.time", return_value=time() + 301):
            self.assertGreaterEqual(self.submit().status_code, 400)
        image = self.api.RESULTS_DIR.parent / "processed_images" / self.scan_result["processed_image_filename"]
        image.write_bytes(b"replaced")
        self.assertGreaterEqual(self.submit().status_code, 400)
        image.unlink()
        self.assertGreaterEqual(self.submit().status_code, 400)
        self.post.assert_not_called()

    def test_revocation_during_auth_and_replaced_capture(self):
        self.assertEqual(self.client.get("/bowl-analysis", params=self.query).status_code, 200)
        lookup = self.auth.side_effect
        def revoke(url, **kwargs):
            self.configure(enabled=False)
            return lookup(url, **kwargs)
        self.auth.side_effect = revoke
        self.assertEqual(self.submit().status_code, 503)
        self.auth.side_effect = lookup
        self.configure()
        self.assertEqual(self.scan(self.client).status_code, 200)
        self.assertEqual(self.submit().status_code, 403)
        self.post.assert_not_called()

    def test_revoked_after_reservation(self):
        import ai_fallback
        reserve = ai_fallback.reserve
        def revoke(*args):
            reserved = reserve(*args)
            self.configure(enabled=False)
            return reserved
        with patch.object(ai_fallback, "reserve", side_effect=revoke):
            self.assertEqual(self.submit().status_code, 503)
        self.post.assert_not_called()

    def test_routine_reservation_counts_against_shared_limit(self):
        import ai_fallback
        routine = {k: v for k, v in self.policy.items() if k not in ("analysis_limit_nano", "analysis_rpm")}
        routine.update(global_rpm=1, fallback_limit_nano=10**9, fallback_rpm=2)
        os.environ["PAWPLATE_AI_FALLBACK"] = json.dumps(routine)
        with closing(sqlite3.connect(self.api.RESULTS_DIR / "ai-spend.sqlite3")) as db:
            self.assertTrue(ai_fallback.reserve(db, ai_fallback.Policy.model_validate(routine),
                                               "prior", 100, ai_fallback.PURPOSE))
        self.assertEqual(self.submit().status_code, 503)
        self.configure(global_rpm=1)
        self.assertEqual(self.submit().status_code, 503)
        self.post.assert_not_called()

    def test_invalid_answer_timeout_and_rate_limit(self):
        self.configure(analysis_rpm=2)
        self.post.return_value = httpx.Response(200, request=httpx.Request("POST", "https://test.invalid"),
            json=dict(model="gpt-5.4-mini-2026-03-17", status="completed", usage=dict(input_tokens=20, output_tokens=5),
                      output=[dict(type="message", status="completed", content=[dict(type="output_text",
                              text=json.dumps(dict(self.answer, remaining="50g")))])]))
        self.assertGreaterEqual(self.submit().status_code, 400)
        self.post.side_effect = httpx.ReadTimeout("private")
        for _ in range(2):
            self.body["detection_id"] = self.scan(self.client).json()["detection_id"]
            response = self.submit()
            self.assertGreaterEqual(response.status_code, 400)
            self.assertNotIn("private", response.text)
        self.assertEqual(self.post.await_count, 2)
