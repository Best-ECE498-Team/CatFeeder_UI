import concurrent.futures
import os
import subprocess
import sys
import time
import unittest
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import Mock

import httpx

from feeding_simulator import FEED_PHASES, FeedingCycle
from manual_feeding import execute
from temperature_telemetry import frame


@contextmanager
def api(scenario, detection_scenario="healthy", thermal_scenario="nominal", power_scenario="nominal", fault=None,
        *, state_dir=None, launcher="serve_simulator.py"):
    script = Path(__file__).with_name(launcher)
    port = int(os.getenv("PAWPLATE_TEST_SIM_PORT", "8001"))
    command = [sys.executable, "-B", script, "--scenario", scenario, "--detection-scenario", detection_scenario,
               "--thermal", thermal_scenario, "--power", power_scenario, "--port", str(port)]
    if fault is not None:
        command += ["--fault", fault]
    if state_dir is not None:
        command += ["--state-dir", str(state_dir)]
    with subprocess.Popen(command) as process:
        try:
            with httpx.Client(base_url=f"http://127.0.0.1:{port}", timeout=8, trust_env=False) as client:
                for _ in range(60):
                    if process.poll() is not None:
                        raise AssertionError("Simulator API startup failed")
                    try:
                        response = client.get("/status", timeout=0.25)
                    except httpx.TransportError:
                        time.sleep(0.05)
                        continue
                    if response.json().get("manual_feeding") == "simulator":
                        break
                    raise AssertionError(f"Port {port} is already serving a different API")
                else:
                    raise AssertionError("Simulator API did not become ready")
                yield client
        finally:
            if process.poll() is None:
                process.terminate()
            process.wait(timeout=5)


def feed(client, request_id, bowl):
    return client.post("/simulator/manual-feed", json={"request_id": request_id, "bowl_id": bowl})


class ManualFeedingTests(unittest.TestCase):
    def test_missed_uart_confirmation_retries_status_without_restarting(self):
        uart = Mock()

        def exchange(operation, parse, args):
            if uart.exchange.call_count in (1, 2):
                return None
            phase = parse(frame("1,SIM_FEED_STATE,42,retry-run,2,complete"), 42)
            return phase, 0, 0

        uart.exchange.side_effect = exchange
        self.assertEqual(execute(uart, "retry-run", 2)[0], "completed")
        self.assertEqual([call.args[0] for call in uart.exchange.call_args_list],
                         ["SIM_FEED", "SIM_FEED?", "SIM_FEED?"])

    def test_serving_order_and_interlocks(self):
        now = 0
        cycle = FeedingCycle("healthy", clock=lambda: now)
        self.assertEqual(cycle.start("first-run", 2), "index")
        seen = []
        while cycle.phase != "complete" and now < 5:
            if not seen or seen[-1] != cycle.phase:
                seen.append(cycle.phase)
                if cycle.phase in ("index", "heat"):
                    self.assertFalse(cycle.door_open or cycle.raised)
                if cycle.phase in ("lift", "dwell", "lower"):
                    self.assertTrue(cycle.door_open)
                if cycle.phase == "close":
                    self.assertFalse(cycle.raised)
                self.assertFalse(cycle.can_index())
            now += 0.05
            cycle.advance()
        self.assertEqual(seen, list(FEED_PHASES))
        self.assertEqual(cycle.food_celsius, 38)
        self.assertTrue(cycle.can_index())
        self.assertEqual(cycle.start("first-run", 2), "complete")

        for phase, door, raised in ((None, True, False), ("index", False, True),
                                    ("heat", True, False), ("lift", False, False),
                                    ("lower", False, True), ("close", True, True)):
            with self.subTest(phase=phase):
                model = FeedingCycle("healthy", clock=lambda: 1)
                model.door_open, model.raised = door, raised
                if phase is None:
                    self.assertEqual(model.start("bad-state", 1), "interlock")
                else:
                    model.phase, model.deadline = phase, 0
                    model.advance()
                    self.assertEqual(model.phase, "interlock")
                self.assertEqual((model.door_open, model.raised), (door, raised))

    def test_http_serves_three_bowls_and_deduplicates(self):
        with api("healthy") as client, concurrent.futures.ThreadPoolExecutor() as pool:
            self.assertEqual(client.post("/detect-food", json={"bowl_id": 1}).status_code, 200)
            for invalid in (0, 4, "2", True):
                self.assertEqual(feed(client, "invalid-run", invalid).status_code, 422)
            self.assertEqual(feed(client, "bad token", 1).status_code, 422)
            self.assertEqual(client.get("/simulator/manual-feed/absent-id").status_code, 404)
            first = pool.submit(feed, client, "first-run", 1)
            for _ in range(20):
                running = client.get("/simulator/manual-feed/first-run")
                if running.status_code == 200:
                    self.assertEqual(running.json()["status"], "running")
                    break
                time.sleep(0.02)
            else:
                self.fail("The accepted feed was not observable")
            self.assertEqual(feed(client, "second-run", 2).status_code, 409)
            self.assertEqual(client.post("/simulator/detect-all").status_code, 409)
            self.assertEqual(feed(client, "first-run", 1).json()["status"], "running")
            first_result = first.result().json()
            self.assertEqual(first_result["status"], "completed")
            self.assertEqual(first_result, feed(client, "first-run", 1).json())
            self.assertEqual(feed(client, "first-run", 2).status_code, 409)
            for bowl in (2, 3):
                token = f"feed-bowl-{bowl}"
                result = feed(client, token, bowl).json()
                self.assertEqual((result["bowl_id"], result["status"]), (bowl, "completed"))
                self.assertEqual(client.get(f"/simulator/manual-feed/{token}").json(), result)
            self.assertEqual(client.get("/status").json()["hardware"]["board_link"], "online")

    def test_http_reports_heat_fault_and_silence_without_success(self):
        for scenario, expected in (("heat-fault", "failed"), ("silence", "unconfirmed")):
            with self.subTest(scenario=scenario), api(scenario) as client:
                result = feed(client, "failed-run", 2).json()
                self.assertEqual(result["status"], expected)
                self.assertIsNotNone(result["finished_at"])
                self.assertEqual(result, feed(client, "failed-run", 2).json())
                self.assertEqual(result, client.get("/simulator/manual-feed/failed-run").json())
