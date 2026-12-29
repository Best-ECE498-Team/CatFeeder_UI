import asyncio
import sys
import unittest
from threading import Event
from unittest.mock import Mock, patch

from httpx import ASGITransport, AsyncClient

import temperature_telemetry as t

# Keep camera and classifier initialization out of these tests.
with patch.dict(sys.modules, analyze_food=Mock(), camera_capture=Mock(), image_processing=Mock()):
    import app


class Port:
    def __init__(self):
        self.chunks = []
        self.requests = []
        self.closed = False

    def write(self, data, deadline):
        self.requests.append(data)

    def read(self, deadline):
        return self.chunks.pop(0) if self.chunks else b""

    def close(self):
        self.closed = True


class TelemetryTests(unittest.TestCase):
    def setUp(self):
        self.now = 0
        self.port = Port()
        self.open = Mock(return_value=self.port)
        self.worker = t.Telemetry("fake", self.open, lambda: self.now, 42)

    def test_vectors_and_ranges(self):
        self.assertEqual(t.frame("1,TEMP?,42"), b"1,TEMP?,42*B4C8\n")
        self.assertEqual(t.parse(b"1,TEMP,42,120,31,5,6*F8D3\n", 42), (120, (31, 5, 6)))
        self.assertEqual(t.parse(b"1,TEMP,43,80,31,NA,6*974C\n", 43), (80, (31, None, 6)))
        maximum = 2**32 - 1
        reply = t.frame(f"1,TEMP,{maximum},{maximum},-32768,32767,NA")
        self.assertEqual(t.parse(reply, maximum), (maximum, (-32768, 32767, None)))
        self.worker.request_id = maximum
        self.worker.poll()
        self.worker.poll()
        self.assertEqual(self.port.requests[-1], t.frame("1,TEMP?,0"))

    def test_reject_invalid(self):
        valid = b"1,TEMP,42,120,31,5,6*F8D3\n"
        for bad in [valid[:-1], valid.lower(), valid.replace(b"F8", b"00"),
                    valid.replace(b"F8", b"f8"), b"\xff" + valid,
                    t.frame("2,TEMP,42,0,1,2,3"), t.frame("1,TEMP,41,0,1,2,3"),
                    t.frame("1,TEMP,42," + "0"*96 + ",1,2,3")]:
            self.assertIsNone(t.parse(bad, 42), bad)
        for tail in ["NA,1,NA,NA", "-1,1,2,3", "4294967296,1,2,3", "0,1,2",
                     "0,1,2,3,4", "0,+1,2,3", "0,32768,2,3", "0,-32769,2,3",
                     "0,1.0,2,3", "0, 1,2,3"]:
            self.assertIsNone(t.parse(t.frame("1,TEMP,42," + tail), 42), tail)

    def test_resync_timeout_and_freshness(self):
        w = self.worker
        self.assertEqual(w.status()["board_link"], "unknown")
        self.port.chunks = [b"x"*96, t.frame("1,TEMP,42,0,0,0,0") + b"1,TE",
                            b"MP,42,120,31,5,6*F8D3\n"]
        def read(deadline):
            self.assertEqual(deadline, 200_000_000)
            self.now = 20_000_000
            return Port.read(self.port, deadline)
        with patch.object(self.port, "read", read):
            w.poll()
        self.assertEqual(w.status()["sample_age_ms"], 140)
        self.now = 4_880_000_000
        self.assertEqual(w.status()["temperatures"]["heater_ntc"]["state"], "fresh")
        self.port.chunks = [t.frame("1,TEMP,42,1,0,0,0"), b"bad\n"]
        w.poll()
        self.now += 1_000_000
        self.assertEqual(w.status()["board_link"], "online")
        self.assertEqual(w.status()["temperatures"]["heater_ntc"], dict(celsius=31, state="stale"))
        self.now = 5_021_000_000
        self.assertEqual(w.status()["board_link"], "unreachable")

    def test_late_reply_does_not_end_startup(self):
        def late(deadline):
            self.now = deadline + 1
            return t.frame("1,TEMP,42,0,1,2,3")

        self.port.read = late
        self.worker.poll()
        self.assertEqual(self.worker.status()["board_link"], "unknown")
        self.now = 5_000_000_001
        self.assertEqual(self.worker.status()["board_link"], "unreachable")
        self.assertIsNone(self.worker.status()["sample_age_ms"])

    def test_failure_and_reconnect(self):
        w = self.worker
        self.port.chunks = [t.frame("1,TEMP,42,0,-3,2,3")]
        w.poll()
        self.port.read = Mock(side_effect=OSError)
        w.poll()
        self.assertTrue(self.port.closed)
        self.open.side_effect = OSError
        w.poll()
        self.assertEqual(w.status()["board_link"], "unreachable")
        self.assertEqual(w.status()["temperatures"]["heater_ntc"], dict(celsius=-3, state="stale"))
        self.open.side_effect = None
        port = self.open.return_value = Port()
        port.chunks = [t.frame("1,TEMP,45,80,31,NA,6"), t.frame("1,TEMP,46,NA,NA,NA,NA")]
        w.poll()
        self.assertEqual(w.status()["temperatures"]["cooler_1_ntc"], dict(celsius=None, state="unavailable"))
        w.poll()
        self.assertEqual(w.status()["board_link"], "online")
        self.assertIsNone(w.status()["sample_age_ms"])
        self.assertIsNone(w.status()["temperatures"]["heater_ntc"]["celsius"])

    @patch.dict("os.environ", {"PAWPLATE_AI_MODE": "legacy", "OPENAI_API_KEY": ""})
    def test_http(self):
        asyncio.run(self.check_http())

    async def check_http(self):
        async def get_status():
            # Keep the event loop ticking in sandboxes without socket wakeups.
            request = asyncio.create_task(client.get("/status"))
            async with asyncio.timeout(1):
                while not request.done():
                    await asyncio.sleep(0.01)
            response = request.result()
            self.assertEqual(response.status_code, 200)
            status = response.json()
            self.assertEqual(status["food_detection"], "unavailable")
            self.assertEqual(status["requested_food_detection"], "legacy")
            return status

        keys = set("device connected raspberry_pi_ip classification_classes detection_in_progress latest_detection_available timestamp".split())
        keys.update({"food_detection", "requested_food_detection"})
        entered, release = Event(), Event()
        def slow(deadline):
            entered.set()
            release.wait(3)
            return b""
        self.port.read = slow
        async with AsyncClient(transport=ASGITransport(app=app.app), base_url="http://test") as client:
            with patch.object(t, "SerialPort", return_value=self.port) as opener:
                with patch.object(app, "UART_PORT", None):
                    async with app.app.router.lifespan_context(app.app):
                        self.assertEqual(set(await get_status()), keys)
                        opener.assert_not_called()
                with patch.object(app, "UART_PORT", "fake"):
                    async with app.app.router.lifespan_context(app.app):
                        try:
                            self.assertTrue(entered.wait(2))
                            data = await get_status()
                            self.assertEqual(set(data), keys | {"hardware"})
                            self.assertTrue(data["connected"])
                            self.assertEqual(data["hardware"]["board_link"], "unknown")
                            self.assertIsNone(data["hardware"]["sample_age_ms"])
                        finally:
                            release.set()
                self.assertTrue(self.port.closed)
