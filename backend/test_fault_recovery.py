import time
import unittest

from fault_status import report_faults
from feeding_simulator import FeedingCycle
from temperature_telemetry import SECOND, Telemetry
from test_manual_feeding import api, feed
from thermal_simulator import HEAT_SECONDS, RESET_COOLDOWN, ThermalSimulator


class FaultRecoveryTests(unittest.TestCase):
    def wait_for_faults(self, client, wanted, timeout=12):
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            monitor = client.get("/status").json()["fault_monitor"]
            if set(monitor["active"]) == set(wanted) and (wanted or monitor["observed"]):
                return monitor
            time.sleep(0.15)
        self.fail(f"Fault monitor did not report {wanted}; last response: {monitor}")

    def test_communication_loss_preserves_result_and_recovers_without_a_reset(self):
        with api("healthy", fault="communication") as client:
            previous = client.post("/detect-food", json={"bowl_id": 1}).json()
            self.assertIn("analysis", previous)
            self.assertFalse(self.wait_for_faults(client, ["communication_lost"])["can_recover"])
            self.assertEqual(client.post("/detect-food", json={"bowl_id": 2}).status_code, 503)
            self.assertEqual(client.get("/latest-detection").json(), previous)
            self.wait_for_faults(client, [])
            recovered = client.post("/detect-food", json={"bowl_id": 2})
            self.assertEqual(recovered.status_code, 200, recovered.text)

    def test_actuator_jam_requires_homing_and_never_replays_the_failed_feed(self):
        with api("healthy", fault="actuator") as client:
            issued = feed(client, "jammed-cycle", 2).json()
            self.assertEqual(issued["status"], "failed")
            self.assertIn("jammed", issued["detail"])
            self.assertTrue(self.wait_for_faults(client, ["actuator_jammed"])["can_recover"])
            blocked = client.post("/detect-food", json={"bowl_id": 1})
            self.assertEqual(blocked.status_code, 503)
            self.assertIn("jammed", blocked.json()["detail"])
            self.assertEqual(client.post("/simulator/recover").json(), {"outcome": "recovered"})
            self.wait_for_faults(client, [])
            self.assertEqual(feed(client, "jammed-cycle", 2).json(), issued)
            self.assertEqual(feed(client, "new-cycle", 2).json()["status"], "completed")

    def test_sensor_failure_blocks_heat_until_valid_measurements_return(self):
        with api("healthy", fault="sensor") as client:
            self.assertFalse(self.wait_for_faults(client, ["sensor_missing"])["can_recover"])
            issued = feed(client, "sensor-cycle", 2).json()
            self.assertEqual(issued["status"], "skipped")
            self.assertIn("sensor", issued["detail"])
            self.wait_for_faults(client, [])
            self.assertEqual(feed(client, "sensor-cycle", 2).json(), issued)
            self.assertEqual(feed(client, "new-cycle", 2).json()["status"], "completed")

    def test_thermal_cutoff_latches_until_cool_without_resuming_old_command(self):
        now = 0
        thermal = ThermalSimulator("overheat", clock=lambda: now)
        cycle = FeedingCycle("healthy", clock=lambda: now, thermal=thermal)
        cycle.start("overheat-cycle", 1)
        now = HEAT_SECONDS + 0.4
        cycle.advance()
        self.assertEqual(cycle.phase, "heat_fault")
        self.assertEqual(cycle.recover(), "cooling")
        now += RESET_COOLDOWN
        self.assertEqual(cycle.recover(), "recovered")
        self.assertFalse(cycle.door_open or cycle.raised)
        self.assertEqual(cycle.start("overheat-cycle", 1), "heat_fault")
        self.assertEqual(cycle.start("fresh-cycle", 1), "index")

    def test_report_distinguishes_power_loss_from_unknown_controller_status(self):
        hardware = {"board_link": "unreachable", "actuator": "unknown", "thermal": {"fault": "unknown"},
                    "power": {"power_source": "offline", "battery_percent": 0}}
        report = report_faults(hardware)
        self.assertEqual(report, {"active": ["power_lost"], "last_reported": [], "observed": False, "can_recover": False})
        hardware["power"]["power_source"] = "unknown"
        self.assertEqual(report_faults(hardware)["active"], ["communication_lost"])

    def test_latched_faults_remain_visible_when_telemetry_is_incomplete(self):
        now = 0
        worker = Telemetry("unused", clock=lambda: now, simulated_thermal=True, simulated_faults=True)
        worker.received = worker.sampled = now
        worker.thermal_state = ("cutoff", "holding", "overheat")
        now = 6 * SECOND
        worker.actuator_sample = "jammed", now
        status = worker.status()
        self.assertEqual(status["board_link"], "online")
        report = report_faults(status)
        self.assertEqual(report["active"], ["thermal_telemetry_lost", "actuator_jammed"])
        self.assertEqual(report["last_reported"], ["overheat"])
        self.assertTrue(report["can_recover"])

        now += 6 * SECOND
        report = report_faults(worker.status())
        self.assertEqual(report["active"], ["communication_lost"])
        self.assertEqual(report["last_reported"], ["actuator_jammed", "overheat"])
        self.assertFalse(report["can_recover"])
