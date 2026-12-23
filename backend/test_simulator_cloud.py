import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from uuid import UUID

from simulated_detection import capture, classify, preprocess, validate
from simulator_cloud import CloudSyncError, SimulatorCloudSync, validate_cloud_bind


FEEDER_ID = UUID("47d68e6f-329b-439e-9a51-d8226c0ef001")
BOWLS = {position: str(UUID(int=FEEDER_ID.int + position)) for position in (1, 2, 3)}
DETECTION_ID = "47d68e6f-329b-439e-9a51-d8226c0ef005"
STAMP = "2026-12-20T21:00:00+00:00"


def save_scan(folder):
    analysis = validate(classify(preprocess(capture(folder / "images", DETECTION_ID, 2, "healthy"))))
    path = folder / "classification_test.json"
    path.write_text(json.dumps({
        "detection_source": "simulator", "success": True, "bowl_id": 2, "detection_id": DETECTION_ID,
        "captured_at": STAMP, "completed_at": STAMP, "total_runtime_seconds": 0.25, "analysis": analysis,
    }), encoding="utf-8")
    return path


def status():
    return {"timestamp": STAMP, "connected": True, "hardware": {"board_link": "online"},
            "raspberry_pi_ip": "192.168.1.10"}


def development_feeder():
    return [{"id": str(FEEDER_ID), "bowls": [{"id": bowl, "position": position} for position, bowl in BOWLS.items()]}]


class SimulatorCloudTests(unittest.TestCase):
    def test_cloud_backed_routes_require_loopback(self):
        with patch.dict("os.environ", {}, clear=True):
            validate_cloud_bind("0.0.0.0")
        with patch.dict("os.environ", {"PAWPLATE_SIM_SUPABASE_URL": "https://test.supabase.co"}, clear=True):
            validate_cloud_bind("127.0.0.1")
            validate_cloud_bind("::1")
            with self.assertRaisesRegex(ValueError, "loopback"):
                validate_cloud_bind("0.0.0.0")

    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.folder = Path(temporary.name)

    def cloud(self):
        return SimulatorCloudSync("test.supabase.co", "sb_secret_example", FEEDER_ID, self.folder, status)

    def test_status_update_preserves_explicit_patch_method(self):
        cloud = self.cloud()
        with patch("simulator_cloud.HTTPSConnection") as connect:
            connection = connect.return_value
            connection.getresponse.return_value.status = 204
            cloud.request("simulator_feed_requests", {"status": "eq.running"}, {"status": "completed"}, method="PATCH")
            method, path, body, headers = connection.request.call_args.args
            self.assertEqual(method, "PATCH")
            self.assertEqual(path, "/rest/v1/simulator_feed_requests?status=eq.running")
            self.assertEqual(json.loads(body), {"status": "completed"})
            self.assertEqual(headers["Prefer"], "return=minimal")

    def test_partial_write_retries_the_same_detection_and_event(self):
        path = save_scan(self.folder)
        rows = {}
        attempts = []

        def request(table, query, row=None, *, resolution="ignore-duplicates"):
            if table == "feeders":
                self.assertEqual(query["is_development"], "eq.true")
                return development_feeder()
            self.assertEqual(query, {"on_conflict": "id"})
            attempts.append(row)
            if resolution == "merge-duplicates":
                rows[row["id"]] = row
            else:
                rows.setdefault(row["id"], row)
            if row.get("event_type") == "simulator_detection" and len(attempts) == 3:
                raise CloudSyncError("Simulate a lost acknowledgement after both records were written")

        cloud = self.cloud()
        with patch.object(cloud, "request", side_effect=request), self.assertLogs("simulator_cloud", "WARNING"):
            cloud.sync()
        self.assertNotIn(path, cloud.sent)
        restarted = self.cloud()
        with patch.object(restarted, "request", side_effect=request):
            restarted.sync()
        self.assertIn(path, restarted.sent)
        restarted_again = self.cloud()
        with patch.object(restarted_again, "request", side_effect=request):
            restarted_again.sync()
        self.assertEqual(len(attempts), 7)
        self.assertEqual(len(rows), 3)
        self.assertEqual(attempts[1], attempts[4])
        self.assertEqual(attempts[2], attempts[5])
        self.assertEqual(attempts[1]["source_detection_id"], DETECTION_ID)
        self.assertEqual(attempts[1]["bowl_id"], BOWLS[2])
        self.assertEqual(attempts[1]["food_class"], "stew_wet_food_bowl")
        self.assertEqual(json.loads(attempts[2]["details"])["source_detection_id"], DETECTION_ID)
        self.assertNotIn("raspberry_pi_ip", json.loads(attempts[0]["details"]))
        self.assertEqual(attempts[0]["id"], attempts[-1]["id"])

    def test_state_directory_is_bound_to_its_cloud_feeder(self):
        self.cloud()
        with self.assertRaisesRegex(ValueError, "different Supabase feeder"):
            SimulatorCloudSync("test.supabase.co", "sb_secret_example", UUID(int=2), self.folder, status)

    def test_unassigned_or_production_feeder_prevents_writes(self):
        cloud = self.cloud()
        with patch.object(cloud, "request", return_value=[]) as request:
            with self.assertRaisesRegex(CloudSyncError, "development feeder"):
                cloud.sync()
            request.assert_called_once()

    def test_opt_in_rejects_invalid_configuration_and_does_not_use_public_key(self):
        with patch.dict("os.environ", {}, clear=True):
            self.assertIsNone(SimulatorCloudSync.from_environment(Path("."), status))
        with patch.dict("os.environ", {
            "PAWPLATE_SIM_SUPABASE_URL": "https://test.supabase.co",
            "PAWPLATE_SIM_SUPABASE_FEEDER_ID": str(FEEDER_ID),
            "PAWPLATE_SIM_SUPABASE_SECRET_KEY": "sb_publishable_example",
        }, clear=True):
            with self.assertRaises(ValueError):
                SimulatorCloudSync.from_environment(Path("."), status)
