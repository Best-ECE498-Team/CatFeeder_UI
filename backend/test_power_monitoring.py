import concurrent.futures
import time
import unittest

from feeding_simulator import FeedingCycle
from power_simulator import PowerSimulator
from temperature_telemetry import SECOND, Telemetry, frame, parse_simulated_power
from test_manual_feeding import api, feed


class PowerMonitoringTests(unittest.TestCase):
    def test_model_charges_switches_to_backup_and_recovers(self):
        power = PowerSimulator("outage", clock=lambda: 0)
        self.assertEqual(power.snapshot(0), ("wall", 80, "charging"))
        self.assertEqual(power.snapshot(2.5), ("wall", 100, "full"))
        self.assertEqual(power.snapshot(3), ("battery", 100, "discharging"))
        self.assertEqual(power.snapshot(11), ("battery", 20, "discharging"))
        self.assertEqual(power.snapshot(13), ("offline", 0, "depleted"))
        self.assertEqual(power.snapshot(20), ("wall", 0, "charging"))
        self.assertEqual(power.snapshot(28), ("wall", 100, "full"))
        self.assertIsNone(power.depletion_since(3, 12))
        self.assertEqual(power.depletion_since(12, 21), 13)
        self.assertIsNone(power.depletion_since(21, 22))

        now = 0
        cycle = FeedingCycle("healthy", clock=lambda: now)
        cycle.start("outage-test", 1)
        now = 1.6
        cycle.advance()
        self.assertTrue(cycle.raised)
        cycle.interrupt_power()
        self.assertEqual(cycle.phase, "power_lost")
        cycle.rehome()
        self.assertTrue(cycle.can_index())
        self.assertEqual(cycle.reply(42, "outage-test", None), frame("1,SIM_FEED_STATE,42,outage-test,1,power_lost"))

        cycle.start("finished-test", 1)
        cycle.advance(13)
        cycle.interrupt_power()
        self.assertEqual(cycle.phase, "complete")

    def test_wire_parser_and_independent_power_freshness(self):
        self.assertEqual(parse_simulated_power(frame("1,SIM_POWER,42,battery,20,discharging"), 42),
                         ("battery", 20, "discharging"))
        self.assertEqual(parse_simulated_power(frame("1,SIM_POWER,42,wall,NA,unknown"), 42),
                         ("wall", None, "unknown"))
        for body in ("1,SIM_POWER,41,wall,100,full", "1,SIM_POWER,42,wall,101,full",
                     "1,SIM_POWER,42,battery,0,discharging", "1,SIM_POWER,42,offline,10,depleted",
                     "1,SIM_POWER,42,wall,NA,charging", "1,SIM_POWER,42,wall,99,full"):
            self.assertIsNone(parse_simulated_power(frame(body), 42), body)
        power = Telemetry.power_status((("battery", 20, "discharging"), 0), 6 * SECOND)
        self.assertEqual((power["state"], power["power_source"], power["battery_percent"], power["charge_state"]),
                         ("stale", "unknown", 20, "unknown"))

    def test_http_outage_backup_depletion_and_recovery(self):
        with api("healthy", power_scenario="outage") as client, concurrent.futures.ThreadPoolExecutor() as pool:
            states = set()
            interrupted = None
            low = offline = recovery_charging = False
            deadline = time.monotonic() + 33
            while time.monotonic() < deadline:
                response = client.get("/status").json()
                status = response["hardware"]
                power = status["power"]
                if power["state"] == "fresh":
                    source, charge, level = power["power_source"], power["charge_state"], power["battery_percent"]
                    states.add((source, charge))
                    if source == "battery" and 31 <= level <= 50 and interrupted is None:
                        self.assertEqual(status["board_link"], "online")
                        interrupted = pool.submit(feed, client, "outage-cycle", 2)
                    if source == "battery" and level <= 20:
                        low = True
                    if source == "offline":
                        offline = True
                        self.assertEqual((level, status["board_link"]), (0, "unreachable"))
                        self.assertIn("power_lost", response["fault_monitor"]["active"])
                    if offline and source == "wall" and charge == "charging":
                        recovery_charging = True
                    if offline and source == "wall" and charge == "full":
                        self.assertEqual(status["board_link"], "online")
                        self.assertNotIn("power_lost", response["fault_monitor"]["active"])
                        break
                time.sleep(0.2)
            else:
                self.fail("The simulator did not recover to wall power and full charge")
            self.assertTrue(low)
            self.assertTrue(recovery_charging)
            self.assertTrue({("wall", "charging"), ("battery", "discharging"), ("offline", "depleted")} <= states)
            self.assertIsNotNone(interrupted)
            result = interrupted.result().json()
            self.assertEqual(result["status"], "unconfirmed")
            self.assertEqual(feed(client, "outage-cycle", 2).json(), result)
            self.assertEqual(client.post("/detect-food", json={"bowl_id": 2}).status_code, 200)

    def test_http_bms_fault_keeps_wall_power_and_unknown_battery(self):
        with api("healthy", power_scenario="bms-fault") as client:
            for _ in range(20):
                power = client.get("/status").json()["hardware"]["power"]
                if power["state"] == "fresh":
                    break
                time.sleep(0.1)
            self.assertEqual((power["power_source"], power["battery_percent"], power["charge_state"]),
                             ("wall", None, "unknown"))
