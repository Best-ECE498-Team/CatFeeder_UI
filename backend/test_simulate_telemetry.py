import select
import subprocess
import sys
import time
import unittest
from pathlib import Path

import simulate_telemetry as sim
import temperature_telemetry as t


class SimulatorTests(unittest.TestCase):
    def test_requests(self):
        self.assertEqual(sim.request_id(b"1,TEMP?,42*B4C8\n"), 42)
        self.assertEqual(sim.request_id(t.frame("1,TEMP?,4294967295")), t.MAX_ID)
        for body in ["2,TEMP?,42", "1,TEMP,42", "1,TEMP?,42,0", "1,TEMP?,",
                     "1,TEMP?,+1", "1,TEMP?,4294967296", "1,TEMP?," + "0"*83]:
            self.assertIsNone(sim.request_id(t.frame(body)), body)
        for line in [b"1,TEMP?,42*B4C9\n", b"1,TEMP?,42*b4c8\n",
                     b"1,TEMP?,42*B4C8", b"\xff\n"]:
            self.assertIsNone(sim.request_id(line))

    def test_partial_and_overlong_lines(self):
        valid = t.frame("1,TEMP?,0")
        chunks = [b"x"*96, valid, valid[:4], valid[4:] + valid]
        self.assertEqual(list(sim.requests(chunks)), [0, 0])

    def test_positioning_request_validation(self):
        move = t.frame("1,SIM_MOVE,42,3")
        self.assertEqual(sim.decode_request(move), (42, 3))
        self.assertIsNone(sim.request_id(move))
        for body in ("1,SIM_MOVE,42,0", "1,SIM_MOVE,42,4", "1,SIM_MOVE,42",
                     "1,SIM_MOVE,42,1,2", "1,SIM_MOVE,4294967296,1", "2,SIM_MOVE,42,1"):
            self.assertIsNone(sim.decode_request(t.frame(body)), body)
        self.assertIsNone(sim.decode_request(sim.bad_checksum(move)))

    def test_faults(self):
        def reply(n):
            return sim.response("faults", n, t.MAX_ID)

        self.assertEqual(t.parse(reply(1), t.MAX_ID), (None, (None, None, None)))
        self.assertEqual(t.parse(reply(2), t.MAX_ID), (120, (31, -3, None)))
        self.assertEqual(reply(3)[:-5], reply(2)[:-5])
        self.assertIsNone(t.parse(reply(3), t.MAX_ID))
        self.assertEqual(t.parse(reply(4), 0), (120, (31, -3, None)))
        for n in range(5, 11):
            self.assertEqual(reply(n), b"")
        for n in (11, 12):
            self.assertEqual(t.parse(reply(n), t.MAX_ID), (120, (34, 2, None)))

    def test_pty(self):
        script = Path(sim.__file__)
        with subprocess.Popen([sys.executable, "-B", script], stdout=subprocess.PIPE) as proc:
            try:
                self.assertTrue(select.select([proc.stdout], [], [], 3)[0])
                line = proc.stdout.readline().decode()
                self.assertRegex(line, r"^PAWPLATE_UART_PORT=/dev/pts/[0-9]+\n$")
                worker = t.Telemetry(line.strip().split("=")[1], request_id=42)
                try:
                    worker.port = t.SerialPort(worker.path)
                    worker.port.write(b"x"*300 + t.frame("1,TEMP?,1") + b"bad\n",
                                      time.monotonic_ns() + t.SECOND)
                    worker.poll()
                    self.assertEqual(worker.values, (31, -3, None))
                finally:
                    worker.disconnect()
            finally:
                proc.terminate()
                proc.wait(timeout=3)
            self.assertEqual(proc.returncode, 0)
