import json
import os
import sqlite3
import time
import unittest
from contextlib import closing, contextmanager
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Event, Thread
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit
from uuid import UUID

from test_manual_feeding import api
from test_simulator_cloud import BOWLS, FEEDER_ID, development_feeder

REQUEST_ID = str(UUID(int=33))


class CloudHandler(BaseHTTPRequestHandler):
    def log_message(self, *_args):
        pass

    def reply(self, status, row=None):
        payload = json.dumps(row).encode() if row is not None else b""
        self.send_response(status)
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        if payload:
            self.wfile.write(payload)

    def dispatch(self):
        cloud = self.server
        if not cloud.online.is_set():
            return self.reply(503)
        target = urlsplit(self.path)
        route = target.path
        if route == "/rest/v1/feeders":
            return self.reply(200, development_feeder())
        row = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        if route == "/rest/v1/rpc/claim_simulator_feed":
            if cloud.feed_status != "pending":
                return self.reply(200, [])
            cloud.claims += 1
            cloud.feed_status = "running"
            cloud.online.clear()
            return self.reply(200, [{"id": REQUEST_ID, "bowl_id": BOWLS[1]}])
        if self.command == "PATCH":
            cloud.outcome_attempts += 1
            query = parse_qs(target.query)
            assert query["id"] == [f"eq.{REQUEST_ID}"] and query["feeder_id"] == [f"eq.{FEEDER_ID}"]
            if cloud.feed_status in ("running", "unconfirmed") and cloud.feed_status in query["status"][0]:
                cloud.feed_status = row["status"]
                cloud.outcomes += 1
            return self.reply(503 if cloud.outcome_attempts == 1 else 204)
        if row.get("event_type") == "simulator_status":
            cloud.snapshots += 1
        elif route == "/rest/v1/food_detections":
            cloud.detection_attempts += 1
            cloud.detections.setdefault(row["id"], row)
        elif row.get("event_type") == "simulator_detection":
            cloud.event_attempts += 1
            cloud.events.setdefault(row["id"], row)
            if cloud.event_attempts == 1:
                return self.reply(503)
        else:
            return self.reply(404)
        return self.reply(201)

    do_GET = do_POST = do_PATCH = dispatch


def wait_for(ready, description, seconds=26):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        if ready():
            return
        time.sleep(0.1)
    raise AssertionError(f"Timed out waiting for {description}")


@contextmanager
def cloud_server():
    with ThreadingHTTPServer(("127.0.0.1", 0), CloudHandler) as server:
        loop = Thread(target=server.serve_forever)
        loop.start()
        try:
            yield server
        finally:
            server.shutdown()
            loop.join()


class SimulatorOfflineTests(unittest.TestCase):
    def test_offline_scans_and_feed_outcome_survive_restart_and_lost_replies(self):
        with TemporaryDirectory() as state, cloud_server() as cloud:
            cloud.online = Event()
            cloud.online.set()
            cloud.feed_status = "idle"
            cloud.claims = cloud.outcomes = cloud.outcome_attempts = cloud.snapshots = 0
            cloud.detections, cloud.events = {}, {}
            cloud.detection_attempts = cloud.event_attempts = 0
            env = {
                "PAWPLATE_SIM_SUPABASE_URL": "https://test.supabase.co",
                "PAWPLATE_SIM_SUPABASE_SECRET_KEY": "sb_secret_test_fixture",
                "PAWPLATE_SIM_SUPABASE_FEEDER_ID": str(FEEDER_ID),
                "PAWPLATE_SIM_REMOTE_COMMANDS": "1",
                "PAWPLATE_TEST_OFFLINE_CLOUD_PORT": str(cloud.server_port),
            }
            results = Path(state) / "PawPlate/backend/results-simulator"
            ledger = results / "cloud-sync.sqlite3"

            def count(table):
                with closing(sqlite3.connect(ledger)) as db:
                    return db.execute(f"SELECT count(*) FROM {table}").fetchone()[0]

            def simulator():
                return api("healthy", state_dir=state, launcher=Path(__file__).name)

            with patch.dict(os.environ, env):
                with simulator() as client:
                    wait_for(lambda: client.get("/status").json()["hardware"]["board_link"] == "online",
                             "the simulator board")
                    cloud.feed_status = "pending"
                    wait_for(lambda: count("pending_outcomes") == 1, "a durable feeding outcome during the outage")
                    self.assertFalse(cloud.online.is_set())
                    result = client.post("/detect-food", json={"bowl_id": 2})
                    self.assertEqual(result.status_code, 200, result.text)
                    scan_id = result.json()["detection_id"]
                    self.assertEqual(cloud.detections, {})

                cloud.feed_status = "unconfirmed"
                with simulator() as client:
                    saved = client.get("/simulator/detections").json()
                    source_ids = {item["detection_id"] for item in saved}
                    self.assertEqual(len(saved), 2)
                    self.assertIn(scan_id, source_ids)
                    self.assertEqual(count("pending_outcomes"), 1)
                    self.assertEqual(count("delivered_scans"), 0)
                    cloud.online.set()
                    wait_for(lambda: count("pending_outcomes") == 0 and count("delivered_scans") == 2,
                             "both scans and the feed outcome to be acknowledged")

                self.assertEqual(cloud.feed_status, "completed")
                self.assertEqual(cloud.claims, 1)
                self.assertEqual(cloud.outcomes, 1)
                self.assertEqual(cloud.outcome_attempts, 2)
                self.assertEqual({row["source_detection_id"] for row in cloud.detections.values()}, source_ids)
                self.assertEqual({json.loads(row["details"])["source_detection_id"] for row in cloud.events.values()},
                                 source_ids)
                self.assertEqual(len(cloud.detections), 2)
                self.assertEqual(len(cloud.events), 2)
                self.assertEqual(len(list(results.glob("classification_*.json"))), 2)
                attempts = (cloud.event_attempts, cloud.detection_attempts, cloud.outcome_attempts)

                # A further restart publishes status without sending any acknowledged record.
                cloud.snapshots = 0
                with simulator():
                    wait_for(lambda: cloud.snapshots >= 2, "two post-restart cloud sync passes")
                self.assertEqual(attempts, (cloud.event_attempts, cloud.detection_attempts, cloud.outcome_attempts))


if __name__ == "__main__":
    import serve_simulator
    import simulator_cloud

    # Keep the real worker and HTTP encoding, with a test-local endpoint instead of Supabase.
    port = int(os.environ["PAWPLATE_TEST_OFFLINE_CLOUD_PORT"])
    simulator_cloud.HTTPSConnection = lambda _host, timeout: HTTPConnection("127.0.0.1", port, timeout=timeout)
    serve_simulator.main()
