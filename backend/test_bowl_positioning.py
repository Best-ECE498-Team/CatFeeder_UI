import runpy
import select
import subprocess
import sys
import tempfile
import unittest
from contextlib import contextmanager
from pathlib import Path
from threading import Event, Thread
from unittest.mock import Mock, patch

from fastapi.testclient import TestClient

with patch.dict(sys.modules, analyze_food=Mock(), camera_capture=Mock(), image_processing=Mock()):
    import app


@contextmanager
def simulator(scenario):
    script = Path(__file__).with_name("simulate_telemetry.py")
    command = [sys.executable, "-B", script]
    if scenario:
        command += ["--positioning", scenario]
    with subprocess.Popen(command, stdout=subprocess.PIPE) as process:
        try:
            if not select.select([process.stdout], [], [], 3)[0]:
                raise AssertionError("Simulator did not announce its pseudo-terminal")
            name, _, port = process.stdout.readline().decode().strip().partition("=")
            if name != "PAWPLATE_UART_PORT" or not port.startswith("/dev/pts/"):
                raise AssertionError(f"Unexpected simulator startup: {name}={port}")
            yield port
        finally:
            if process.poll() is None:
                process.terminate()
            process.wait(timeout=3)


class BowlPositioningTests(unittest.TestCase):
    def setUp(self):
        results = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(patch.multiple(app, RESULTS_DIR=results, LATEST_RESULT_PATH=results / "latest.json"))
        self.capture = self.enterContext(patch.object(app, "capture_food_image", return_value=Path("capture.jpg")))
        self.enterContext(patch.object(app, "process_food_image", return_value=Path("processed.jpg")))
        self.enterContext(patch.object(app, "analyze_food_image", return_value={"food_class": "empty_bowl"}))

    @contextmanager
    def client(self, port, enabled):
        with patch.multiple(app, UART_PORT=port, SIM_BOWL_POSITIONING=enabled, create=True):
            with TestClient(app.app) as client:
                yield client

    def test_scans_and_restores_each_confirmed_bowl(self):
        with simulator("healthy") as port, self.client(port, True) as client:
            self.assertEqual(client.post("/detect-food", json={"bowl_id": 4}).status_code, 422)
            self.capture.assert_not_called()
            for bowl in (3, 1, 2):
                scan = client.post("/detect-food", json={"bowl_id": bowl})
                self.assertEqual(scan.status_code, 200, scan.text)
                self.assertEqual(scan.json()["bowl_id"], bowl)
                self.assertEqual(scan.json()["bowl_position_source"], "simulator")
                self.capture.assert_called_with(label=f"bowl_{bowl}")
                self.assertEqual(client.get("/latest-detection").json(), scan.json())
            self.assertEqual(self.capture.call_count, 3)
            worker = app.app.state.telemetry
            worker.poll()
            self.assertEqual(client.get("/status").json()["hardware"]["board_link"], "online")

    def test_faults_leave_previous_scan_and_allow_recovery(self):
        with simulator("faults") as port, self.client(port, True) as client:
            previous = client.post("/detect-food", json={"bowl_id": 1})
            self.assertEqual(previous.status_code, 200, previous.text)
            for failure in ("reported bowl", "confirmation", "confirmation", "confirmation"):
                with self.subTest(failure=failure):
                    rejected = client.post("/detect-food", json={"bowl_id": 2})
                    self.assertEqual(rejected.status_code, 503, rejected.text)
                    self.assertIn(failure, rejected.json()["detail"])
                    self.assertEqual(client.get("/latest-detection").json(), previous.json())
                    self.assertEqual(len(list(app.RESULTS_DIR.glob("classification_*.json"))), 1)
                    self.assertEqual(self.capture.call_count, 1)
            recovered = client.post("/detect-food", json={"bowl_id": 3})
            self.assertEqual(recovered.status_code, 200, recovered.text)
            self.assertEqual(recovered.json()["bowl_id"], 3)

    def test_scan_lock_covers_positioning_and_capture(self):
        entered, release = Event(), Event()
        response = []

        def capture(**kwargs):
            entered.set()
            if not release.wait(5):
                raise AssertionError("Timed out waiting for the concurrent request")
            return Path("capture.jpg")

        self.capture.side_effect = capture
        with simulator("healthy") as port, self.client(port, True) as client:
            thread = Thread(target=lambda: response.append(client.post("/detect-food", json={"bowl_id": 1})))
            thread.start()
            try:
                self.assertTrue(entered.wait(5))
                self.assertEqual(client.post("/detect-food", json={"bowl_id": 2}).status_code, 409)
                self.assertTrue(client.get("/status").json()["detection_in_progress"])
            finally:
                release.set()
                thread.join(5)
            self.assertFalse(thread.is_alive())
            self.assertEqual(response[0].status_code, 200)
            self.capture.assert_called_once_with(label="bowl_1")

    def test_temperature_only_simulator_cannot_confirm_a_bowl(self):
        with simulator(None) as port, self.client(port, True) as client:
            scan = client.post("/detect-food", json={"bowl_id": 1})
            self.assertEqual(scan.status_code, 503, scan.text)
            self.assertEqual(client.get("/latest-detection").status_code, 404)
            self.assertEqual(client.get("/status").status_code, 200)
            self.capture.assert_not_called()
            self.assertEqual(list(app.RESULTS_DIR.iterdir()), [])

    def test_legacy_scan_and_simulator_port_guard(self):
        with self.client(None, False) as client:
            scan = client.post("/detect-food", json={"bowl_id": 4})
            self.assertEqual(scan.status_code, 200)
            self.assertEqual(scan.json()["bowl_id"], 4)
            self.assertNotIn("bowl_position_source", scan.json())
        for port in (None, "/dev/ttyAMA0", "/dev/pts/999999999"):
            with self.subTest(port=port), patch("bowl_positioning.Telemetry") as worker:
                with self.assertRaisesRegex(RuntimeError, "pseudo-terminal"):
                    with self.client(port, True):
                        self.fail("Simulator mode started without a PTY")
                worker.assert_not_called()

    def test_simulated_results_use_a_separate_directory(self):
        with patch.object(Path, "home", return_value=app.RESULTS_DIR), patch.dict(
            sys.modules, analyze_food=Mock(), camera_capture=Mock(), image_processing=Mock()
        ):
            for enabled, directory in (("0", "results"), ("1", "results-simulator")):
                with patch.dict("os.environ", PAWPLATE_SIM_BOWL_POSITIONING=enabled):
                    config = runpy.run_path(app.__file__)
                self.assertEqual(config["LATEST_RESULT_PATH"].parent.name, directory)
