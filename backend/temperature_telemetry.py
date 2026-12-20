"""PawPlate UART v1 gateway and background temperature polling."""

import binascii
import os
import re
import select
import termios
import time
from threading import Event, Lock, Thread

SECOND = 1_000_000_000
MS = 1_000_000
MAX_ID = 0xFFFFFFFF
MAX_FRAME = 96
CHANNELS = ("heater_ntc", "cooler_1_ntc", "cooler_2_ntc")


def frame(body):
    data = body.encode("ascii")
    return data + b"*%04X\n" % binascii.crc_hqx(data, 0xFFFF)


def frame_fields(line):
    if len(line) > MAX_FRAME:
        return None
    body, _, checksum = line.partition(b"*")
    if checksum != b"%04X\n" % binascii.crc_hqx(body, 0xFFFF):
        return None
    return body.split(b",")


def parse(line, expected):
    fields = frame_fields(line)
    if not fields or len(fields) != 7 or fields[:2] != [b"1", b"TEMP"]:
        return None
    if not fields[2].isdigit() or int(fields[2]) != expected:
        return None
    age = fields[3]
    if age == b"NA":
        if fields[4:] != [b"NA"] * 3:
            return None
        return None, (None, None, None)
    if not age.isdigit() or int(age) > MAX_ID:
        return None
    values = []
    for field in fields[4:]:
        if field == b"NA":
            values.append(None)
        elif re.fullmatch(rb"-?[0-9]+", field) and -32768 <= int(field) <= 32767:
            values.append(int(field))
        else:
            return None
    return int(age), tuple(values)


class SerialPort:
    def __init__(self, path):
        self.fd = os.open(path, os.O_RDWR | os.O_NOCTTY | os.O_NONBLOCK)
        try:
            attrs = termios.tcgetattr(self.fd)
            attrs[:4] = [0, 0, termios.CLOCAL | termios.CREAD | termios.CS8, 0]
            attrs[4:6] = [termios.B1000000] * 2
            attrs[6][termios.VMIN] = 1
            attrs[6][termios.VTIME] = 0
            termios.tcsetattr(self.fd, termios.TCSANOW, attrs)
            termios.tcflush(self.fd, termios.TCIFLUSH)
        except Exception:
            self.close()
            raise

    def close(self):
        os.close(self.fd)

    def write(self, data, deadline):
        while data:
            left = deadline - time.monotonic_ns()
            if left <= 0 or not select.select([], [self.fd], [], left / SECOND)[1]:
                raise TimeoutError
            try:
                count = os.write(self.fd, data)
            except BlockingIOError:
                continue
            if not count:
                raise OSError("UART disconnected")
            data = data[count:]

    def read(self, deadline):
        while True:
            left = deadline - time.monotonic_ns()
            if left <= 0 or not select.select([self.fd], [], [], left / SECOND)[0]:
                return b""
            try:
                data = os.read(self.fd, 256)
            except BlockingIOError:
                continue
            if not data:
                raise OSError("UART disconnected")
            return data


class Telemetry:
    def __init__(self, path, opener=None, clock=time.monotonic_ns, request_id=None):
        self.path = path
        self.open = opener or SerialPort
        self.clock = clock
        self.request_id = clock() & MAX_ID if request_id is None else request_id
        self.port = None
        self.buffer = bytearray()
        self.io_lock = Lock()
        self.lock = Lock()
        self.started = clock()
        self.received = self.sampled = None
        self.values = (None, None, None)
        self.open_failed = False
        self.stop_event = Event()
        self.thread = Thread(target=self.run, name="temperature-telemetry")

    def start(self):
        self.thread.start()

    def stop(self):
        self.stop_event.set()
        self.thread.join()

    def disconnect(self):
        if self.port is not None:
            try:
                self.port.close()
            except OSError:
                pass
            self.port = None
            self.buffer.clear()

    def run(self):
        try:
            while not self.stop_event.is_set():
                next_poll = self.clock() + SECOND
                self.poll()
                self.stop_event.wait(max(0, next_poll - self.clock()) / SECOND)
        finally:
            with self.io_lock:
                self.disconnect()

    def poll(self):
        exchange = self.exchange("TEMP?", parse)
        if exchange is not None:
            (age, values), sent, received = exchange
            with self.lock:
                self.received = received
                # Subtract the full round trip from receipt time.
                self.sampled = None if age is None else sent - age * MS
                self.values = values
                self.open_failed = False

    def exchange(self, operation, parse_reply, arguments=""):
        with self.io_lock:
            if not self.stop_event.is_set():
                return self._exchange(operation, parse_reply, arguments)

    def _exchange(self, operation, parse_reply, arguments):
        rid = self.request_id
        self.request_id = (rid + 1) & MAX_ID
        try:
            if self.port is None:
                self.port = self.open(self.path)
            sent = self.clock()
            deadline = sent + 200 * MS
            self.port.write(frame(f"1,{operation},{rid}{arguments}"), deadline)
            while self.clock() < deadline and not self.stop_event.is_set():
                chunk = self.port.read(deadline)
                received = self.clock()
                if not chunk or received > deadline:
                    return
                reply = None
                for byte in chunk:
                    # Saturate at 96 non-LF bytes until LF, even across polls.
                    if byte != 10:
                        if len(self.buffer) < MAX_FRAME:
                            self.buffer.append(byte)
                        continue
                    if reply is None:
                        reply = parse_reply(bytes(self.buffer) + b"\n", rid)
                    self.buffer.clear()
                if reply is not None:
                    return reply, sent, received
        except (OSError, termios.error, ValueError):
            if self.port is None:
                with self.lock:
                    self.open_failed = True
            self.disconnect()

    def status(self):
        with self.lock:
            now = self.clock()
            received, sampled, values = self.received, self.sampled, self.values
            failed = self.open_failed
        last = self.started if received is None else received
        if failed or now - last > 5 * SECOND:
            link = "unreachable"
        else:
            link = "unknown" if received is None else "online"
        # Round up so even a fractional millisecond past the limit is stale.
        age = None if sampled is None else (now - sampled + MS - 1) // MS
        fresh = link == "online" and age is not None and age <= 5000
        temperatures = {}
        for channel, value in zip(CHANNELS, values):
            state = "fresh" if fresh else "stale"
            temperatures[channel] = {
                "celsius": value,
                "state": "unavailable" if value is None else state,
            }
        return {"board_link": link, "sample_age_ms": age, "temperatures": temperatures}
