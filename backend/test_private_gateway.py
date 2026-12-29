"""Exercise the proposed private listener without an account or provider."""
import os
from uuid import uuid4

from fastapi.testclient import TestClient

from ai_ledger import ledger
from test_ai_history import HistoryFixture


class PrivateGatewayTests(HistoryFixture):
    def setUp(self):
        super().setUp()
        from private_gateway import create_app
        self.create = create_app
        os.environ.pop("PAWPLATE_AI_API_KEY")
        os.environ.pop("PAWPLATE_AI_INSIGHTS_POLICY")
        os.environ.update(PAWPLATE_SUPABASE_URL="https://fixture.supabase.co",
                          PAWPLATE_GATEWAY_STATE=str(self.photo.parent))
        with ledger(self.photo.parent):
            pass

    def test_bad_configuration(self):
        for key in ("OPENAI_API_KEY", "PAWPLATE_AI_API_KEY", "PAWPLATE_AI_SUPABASE_SECRET_KEY",
                    "PAWPLATE_SIM_SUPABASE_SECRET_KEY", "PAWPLATE_PUSH_SUPABASE_SECRET_KEY", "PAWPLATE_UART_PORT"):
            os.environ[key] = "fixture"
            with self.assertRaises(ValueError):
                self.create()
            del os.environ[key]
        for origin in ("http://fixture.supabase.co", "https://fixture.supabase.co/path",
                       "https://other.invalid", "https://user@fixture.supabase.co"):
            os.environ["PAWPLATE_SUPABASE_URL"] = origin
            with self.assertRaises(ValueError):
                self.create()
        os.environ["PAWPLATE_SUPABASE_URL"] = "https://fixture.supabase.co"
        os.environ["PAWPLATE_GATEWAY_STATE"] = str(self.photo.parent / "missing")
        with self.assertRaises(ValueError):
            self.create()
        self.get.assert_not_called()

    def test_lost_ledger_is_never_reinitialized(self):
        app = self.create()
        path = self.photo.parent / "ai-spend.sqlite3"
        path.unlink()
        with TestClient(app, base_url="https://fixture.invalid", headers={"Authorization": "Bearer fixture"}) as client:
            self.assertEqual(client.get("/ai-settings", params={"feeder_id": self.feeder}).status_code, 503)
        with self.assertRaises(ValueError):
            self.create()
        self.assertFalse(path.exists())
        for data in (b"", b"corrupt"):
            path.write_bytes(data)
            with self.assertRaises(ValueError):
                self.create()
            self.assertEqual(path.read_bytes(), data)

    def test_https_scope_and_restart(self):
        app = self.create()
        with TestClient(app) as plain:
            self.assertEqual(plain.get("/ai-settings", params=self.query).status_code, 403)
        headers = {"Authorization": "Bearer fixture"}
        params = {"feeder_id": self.feeder}
        with TestClient(app, base_url="https://fixture.invalid") as client:
            for path in ("/docs", "/openapi.json", "/status", "/ai-settings/"):
                self.assertEqual(client.get(path, follow_redirects=False).status_code, 404)
            for path in ("/detect-food", "/simulator/manual-feed", "/simulator/recover"):
                self.assertEqual(client.post(path).status_code, 404)
            self.assertEqual(client.get("/ai-settings", params=params).status_code, 401)
            client.headers.update(headers)
            self.assertEqual(client.get("/ai-settings", params={"feeder_id": str(uuid4())}).status_code, 403)
            self.get.assert_not_called()
            grants = dict(routine_fallback=False, bowl_analysis=False, insights=False, assistant=False)
            saved = client.post("/ai-settings", json=dict(params, revision=0, enabled=False, permissions=grants))
            self.assertEqual(saved.json()["revision"], 1)
            self.assertEqual(client.get("/bowl-analysis", params=params).status_code, 503)
            self.assertEqual(client.post("/feeder-question", json=dict(self.body, question="Is the feeder online?")).status_code, 403)
        with TestClient(self.create(), base_url="https://fixture.invalid", headers=headers) as client:
            self.assertEqual(client.get("/ai-settings", params=params).json()["revision"], 1)
            self.row("feeder_events", event_type="schedule_change", occurred_at=self.now.isoformat())
            result = client.get("/feeding-insights", params=self.query)
            self.assertEqual(result.json()["changes"], 1)
            self.assertEqual(result.headers["cache-control"], "no-store")
            self.rows["feeders"].clear()
            self.assertEqual(client.get("/ai-settings", params=params).status_code, 403)
        self.post.assert_not_called()
