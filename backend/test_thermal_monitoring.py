import concurrent.futures
import select
import subprocess
import sys
import time
import unittest
from pathlib import Path
from unittest.mock import patch

from feeding_simulator import FeedingCycle
from temperature_telemetry import SECOND, Telemetry, frame, parse_simulated_thermal
from test_manual_feeding import api, feed
from thermal_simulator import HEAT_SECONDS, ThermalSimulator


class ThermalMonitoringTests(unittest.TestCase):
    def test_thermal_behavior_tracks_cooling_heating_and_serving(self):
        now = 0
        thermal = ThermalSimulator("nominal", clock=lambda: now)
        cycle = FeedingCycle("healthy", clock=lambda: now, thermal=thermal)
        values, heater, cooling, fault = thermal.snapshot(cycle, 1)
        self.assertEqual((values[6:8], heater, cooling, fault), ((18, 19), "idle", "cooling", "none"))
        now = 4
        self.assertEqual(thermal.snapshot(cycle, 2)[0][6:8], (4, 5))
        cycle.start("heating-test", 1)
        now = 4.25 + HEAT_SECONDS / 2
        cycle.advance()
        values, heater, cooling, fault = thermal.snapshot(cycle, 3)
        self.assertEqual((heater, cooling, fault), ("heating", "holding", "none"))
        self.assertTrue(4 < values[5] < 38)
        self.assertFalse(cycle.door_open or cycle.raised)
        now = 4.25 + HEAT_SECONDS + 0.3
        cycle.advance()
        values, heater, _, _ = thermal.snapshot(cycle, 4)
        self.assertEqual((values[5], heater), (38, "idle"))
        self.assertLessEqual(values[-1], 42)

    def test_thermal_parser_validates_fields_and_maximum_request_id(self):
        token = 2**32 - 1
        values = "41,2,3,37,38,38,4,NA,40"
        body = f"1,SIM_THERM,{token},0,{values},idle,cooling,sensor_missing"
        data = frame(body)
        self.assertEqual(parse_simulated_thermal(data, token),
                         (0, (41, 2, 3, 37, 38, 38, 4, None, 40), ("idle", "cooling", "sensor_missing")))
        self.assertIsNone(parse_simulated_thermal(data, token - 1))
        self.assertIsNone(parse_simulated_thermal(frame(body.replace(",idle,", ",invalid,")), token))
        self.assertIsNone(parse_simulated_thermal(frame(body.replace(",41,", ",32768,")), token))
        self.assertIsNone(parse_simulated_thermal(frame(body.replace("sensor_missing", "overheat")), token))
        self.assertIsNone(parse_simulated_thermal(frame(body.replace("sensor_missing", "none")), token))

    def test_pty_missing_sensor_stale_link_and_recovery(self):
        script = Path(__file__).with_name("simulate_telemetry.py")
        with subprocess.Popen([sys.executable, "-B", script, "--thermal", "faults"], stdout=subprocess.PIPE) as process:
            try:
                self.assertTrue(select.select([process.stdout], [], [], 3)[0])
                port = process.stdout.readline().decode().strip().split("=", 1)[1]
                worker = Telemetry(port, request_id=42, simulated_thermal=True)
                try:
                    worker.poll()
                    self.assertEqual(worker.status()["thermal"]["fault"], "none")
                    worker.poll()
                    thermal = worker.status()["thermal"]
                    self.assertEqual(thermal["fault"], "sensor_missing")
                    self.assertEqual(thermal["temperatures"]["cooling_2_food_ir"], {"celsius": None, "state": "unavailable"})
                    for _ in range(9):
                        worker.poll()
                    self.assertEqual(worker.status()["thermal"]["fault"], "sensor_missing")
                    with patch.object(worker, "clock", side_effect=lambda: time.monotonic_ns() + 6 * SECOND):
                        status = worker.status()
                    self.assertEqual(status["board_link"], "unreachable")
                    self.assertEqual(status["thermal"]["fault"], "unknown")
                    self.assertEqual(status["thermal"]["temperatures"]["serving_food_ir"]["state"], "stale")
                    worker.poll()
                    status = worker.status()
                    self.assertEqual(status["board_link"], "online")
                    self.assertEqual(status["thermal"]["fault"], "none")
                    self.assertEqual(status["thermal"]["temperatures"]["cooling_2_food_ir"]["state"], "fresh")
                finally:
                    worker.disconnect()
            finally:
                process.terminate()
                process.wait(timeout=3)

    def test_overheat_cuts_off_before_the_door_opens_and_reaches_http(self):
        now = 0
        thermal = ThermalSimulator("overheat", clock=lambda: now)
        cycle = FeedingCycle("healthy", clock=lambda: now, thermal=thermal)
        cycle.start("overheat-test", 1)
        now = HEAT_SECONDS + 0.35
        cycle.advance()
        self.assertEqual(cycle.phase, "heat_fault")
        self.assertFalse(cycle.door_open or cycle.raised)
        with api("healthy", thermal_scenario="overheat") as client, concurrent.futures.ThreadPoolExecutor() as pool:
            request = pool.submit(feed, client, "overheat-test", 1)
            for _ in range(32):
                warming = client.get("/status").json()["hardware"]["thermal"]
                if warming["heater_state"] == "heating" and warming["temperatures"]["serving_food_ir"]["celsius"] > 4:
                    break
                time.sleep(0.1)
            self.assertEqual(warming["heater_state"], "heating")
            self.assertTrue(4 < warming["temperatures"]["serving_food_ir"]["celsius"] < 38)
            result = request.result().json()
            self.assertEqual(result["status"], "failed")
            for _ in range(25):
                snapshot = client.get("/status").json()["hardware"]["thermal"]
                if snapshot["fault"] == "overheat":
                    break
                time.sleep(0.1)
            self.assertEqual(snapshot["source"], "simulator")
            self.assertEqual(snapshot["fault"], "overheat")
            self.assertEqual(snapshot["heater_state"], "cutoff")
            self.assertGreater(snapshot["temperatures"]["accessible_surface"]["celsius"], 42)
            self.assertIn("overheat", client.get("/status").json()["fault_monitor"]["active"])
            for _ in range(30):
                recovery = client.post("/simulator/recover")
                if recovery.status_code == 200:
                    break
                self.assertEqual(recovery.status_code, 409)
                time.sleep(0.1)
            self.assertEqual(recovery.json(), {"outcome": "recovered"})
