from datetime import datetime, timedelta, timezone
import os
from pathlib import Path
import runpy
import select
import sqlite3
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import Mock, patch

from fastapi import HTTPException
from fastapi.testclient import TestClient

from feeding_schedules import FeedingSchedules, ScheduleInput


class ScheduleTests(unittest.TestCase):
    def setUp(self):
        self.work = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.database = self.work / "schedules.db"
        self.now = datetime(2026, 7, 10, 11, 59, tzinfo=timezone.utc)
        self.feeding = Mock()
        self.feeding.start.return_value = {"status": "completed", "detail": "Finished"}

    def store(self, zone="UTC"):
        return FeedingSchedules(self.database, zone, self.feeding, lambda: self.now)

    def test_repeat_persist_and_reconcile_interruption(self):
        store = self.store()
        first = store.save(ScheduleInput(bowl_id=3, time="12:00", enabled=True))
        second = store.save(ScheduleInput(bowl_id=2, time="12:00", enabled=False))
        store.tick()
        self.feeding.start.assert_not_called()
        self.now += timedelta(minutes=1)
        store.tick()
        self.store().tick()
        self.feeding.start.assert_called_once_with("s-1-20260710", 3)
        self.assertEqual(store.snapshot()["runs"][0]["status"], "completed")

        store.save(ScheduleInput(bowl_id=1, time="12:01", enabled=True), second["id"])
        store.delete(first["id"])
        self.feeding.start.side_effect = HTTPException(409, "Simulator busy")
        self.now += timedelta(minutes=1)
        store.tick()
        self.assertEqual(store.snapshot()["runs"][0]["status"], "skipped")
        with store.connect() as db:
            db.execute("UPDATE runs SET status='running' WHERE schedule_id=?", (second["id"],))
        later = self.store()
        later.tick()
        self.assertEqual(self.feeding.start.call_count, 2)
        self.assertEqual(later.snapshot()["runs"][0]["status"], "unconfirmed")
        self.now += timedelta(days=1)
        self.feeding.start.side_effect = None
        later.tick()
        self.feeding.start.assert_called_with("s-2-20260711", 1)
        self.assertEqual(len(later.snapshot()["runs"]), 3)

    def test_time_zone_and_no_catchup(self):
        self.now = datetime(2026, 10, 31, 0, 0, tzinfo=timezone.utc)
        store = self.store("America/Toronto")
        store.save(ScheduleInput(bowl_id=1, time="01:30", enabled=True))
        self.now = datetime(2026, 11, 1, 5, 30, tzinfo=timezone.utc)
        store.tick()
        self.now += timedelta(hours=1)
        store.tick()
        self.now += timedelta(days=1, minutes=1)
        store.tick()
        self.feeding.start.assert_called_once_with("s-1-20261101", 1)
        with self.assertRaisesRegex(ValueError, "another time zone"):
            self.store()

    def test_background_worker_recovers_after_failed_outcome_write(self):
        store = self.store()
        store.save(ScheduleInput(bowl_id=3, time="12:00", enabled=True))
        self.now += timedelta(minutes=1)
        connect = store.connect
        calls = 0

        def fail_once():
            nonlocal calls
            calls += 1
            if calls == 3:
                raise sqlite3.OperationalError("database locked")
            return connect()

        with patch.object(store, "connect", side_effect=fail_once), patch.object(store.stop_event, "wait") as wait:
            wait.side_effect = lambda _: store.stop_event.set() if wait.call_count == 2 else None
            with self.assertLogs("feeding_schedules", level="ERROR"):
                store.run()
        self.feeding.start.assert_called_once_with("s-1-20260710", 3)
        self.assertEqual(store.snapshot()["runs"][0]["status"], "completed")

    def test_api_and_background_scheduler_through_real_pty(self):
        root = Path(__file__).parent
        with subprocess.Popen([sys.executable, "-B", root / "simulate_telemetry.py", "--feeding", "healthy",
                               "--positioning", "healthy"],
                              stdout=subprocess.PIPE) as device:
            try:
                self.assertTrue(select.select([device.stdout], [], [], 5)[0])
                port = device.stdout.readline().decode().strip().split("=", 1)[1]
                with patch.dict(os.environ, HOME=str(self.work), PAWPLATE_UART_PORT=port,
                                PAWPLATE_SIM_MANUAL_FEEDING="1", PAWPLATE_SIM_SCHEDULE_DB=str(self.database),
                                PAWPLATE_SIM_TIMEZONE="UTC"), patch(
                    "feeding_schedules.FeedingSchedules", side_effect=lambda db, zone, feeding:
                    FeedingSchedules(db, zone, feeding, lambda: self.now)
                ):
                    application = runpy.run_path(str(root / "app.py"))["app"]
                    with TestClient(application) as client:
                        self.check_api(client)
            finally:
                device.terminate()
                device.wait(timeout=5)

    def check_api(self, client):
        path = "/simulator/schedules"
        self.assertEqual(client.get("/status").json()["scheduled_feeding"], "simulator")
        draft = {"bowl_id": 1, "time": "12:00", "enabled": True}
        for invalid in ("8:00 AM", "24:00", "12:60"):
            self.assertEqual(client.post(path, json={**draft, "time": invalid}).status_code, 422)
        created = client.post(path, json=draft)
        self.assertEqual(created.status_code, 201)
        identifier = created.json()["id"]
        repeated = client.post(path, json=draft)
        self.assertEqual(repeated.json(), created.json())
        self.assertEqual(client.post(path, json={**draft, "enabled": False}).status_code, 409)
        url = f"{path}/{identifier}"
        update = {**draft, "bowl_id": 3}
        self.assertEqual(client.put(url, json=update).json(), {"id": identifier, **update})
        self.assertEqual(client.get(path).json()["runs"], [])
        self.now += timedelta(minutes=1)
        # The worker executes without an app request while this test waits for history.
        for _ in range(90):
            snapshot = client.get(path).json()
            if snapshot["runs"]:
                break
            time.sleep(0.1)
        else:
            self.fail("The background scheduler did not record a run")
        self.assertEqual(snapshot["timezone"], "UTC")
        self.assertEqual([(run["bowl_id"], run["status"]) for run in snapshot["runs"]], [(3, "completed")])
        self.assertEqual(client.get("/simulator/detections").json()[0]["analysis"]["food_class"], "milk_bowl")
        self.assertEqual(client.delete(url).status_code, 204)
        self.assertEqual(client.delete(url).status_code, 404)
        self.assertEqual(client.delete(f"{path}/{2**63}").status_code, 422)
        self.assertEqual(client.get(path).json(), {"timezone": "UTC", "schedules": [], "runs": snapshot["runs"]})

        with patch.dict(os.environ, PAWPLATE_SIM_DETECTION_SCENARIO="empty"):
            future = client.post(path, json={**draft, "time": "12:01"}).json()
            self.now += timedelta(minutes=1)
            for _ in range(30):
                history = client.get(path).json()["runs"]
                if len(history) == 2:
                    break
                time.sleep(0.1)
            self.assertEqual((history[0]["schedule_id"], history[0]["status"]), (future["id"], "skipped"))
            self.assertIn("empty", history[0]["detail"])
