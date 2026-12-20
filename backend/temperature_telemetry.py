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
THERMAL_CHANNELS = ("heatsink_1_ntc", "heatsink_2_ntc", "serving_food_ir", "cooling_1_food_ir",
                    "cooling_2_food_ir", "accessible_surface")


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
    return parse_temperatures(fields[3], fields[4:])


def parse_temperatures(age, readings):
    if age == b"NA":
        if readings != [b"NA"] * len(readings):
            return None
        return None, (None,) * len(readings)
    if not age.isdigit() or int(age) > MAX_ID:
        return None
    values = []
    for field in readings:
        if field == b"NA":
            values.append(None)
        elif re.fullmatch(rb"-?[0-9]+", field) and -32768 <= int(field) <= 32767:
            values.append(int(field))
        else:
            return None
    return int(age), tuple(values)


def parse_simulated_thermal(line, expected):
    fields = frame_fields(line)
    if not fields or len(fields) != 16 or fields[:3] != [b"1", b"SIM_THERM", str(expected).encode("ascii")]:
        return None
    heater, cooling, fault = fields[-3:]
    if (heater not in (b"idle", b"heating", b"cutoff") or cooling not in (b"cooling", b"holding") or
            fault not in (b"none", b"sensor_missing", b"overheat", b"heat_failed")):
        return None
    snapshot = parse_temperatures(fields[3], fields[4:-3])
    if snapshot is not None:
        age, values = snapshot
        missing = None in values
        if ((heater == b"cutoff") != (fault in (b"overheat", b"heat_failed")) or
                (age is not None and ((fault == b"none" and missing) or (fault == b"sensor_missing" and not missing)))):
            return None
        return age, values, (heater.decode(), cooling.decode(), fault.decode())


def parse_simulated_power(line, expected):
    fields = frame_fields(line)
    if not fields or len(fields) != 6 or fields[:3] != [b"1", b"SIM_POWER", str(expected).encode("ascii")]:
        return None
    source, percent, charging = fields[3:]
    if (source, percent, charging) == (b"wall", b"NA", b"unknown"):
        return "wall", None, "unknown"
    if not percent.isdigit() or int(percent) > 100:
        return None
    level = int(percent)
    if ((source == b"wall" and charging == (b"full" if level == 100 else b"charging")) or
            (source == b"battery" and level > 0 and charging == b"discharging") or
            (source == b"offline" and level == 0 and charging == b"depleted")):
        return source.decode(), level, charging.decode()


def parse_status_reply(line, expected, operation, allowed):
    fields = frame_fields(line)
    if (fields and len(fields) == 4 and fields[:3] == [b"1", operation, str(expected).encode("ascii")] and
            fields[3] in allowed):
        return fields[3].decode("ascii")


def parse_actuator(line, expected):
    return parse_status_reply(line, expected, b"SIM_FAULT", (b"ready", b"jammed"))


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
    def __init__(self, path, opener=None, clock=time.monotonic_ns, request_id=None, *,
                 simulated_thermal=False, simulated_power=False, simulated_faults=False):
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
        self.simulated_thermal = simulated_thermal
        self.channels = CHANNELS + THERMAL_CHANNELS if simulated_thermal else CHANNELS
        self.values = (None,) * len(self.channels)
        self.thermal_state = ("unknown", "unknown", "unknown")
        self.simulated_power = simulated_power
        self.power_sample = None
        self.simulated_faults = simulated_faults
        self.actuator_sample = None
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
        exchange = (self.exchange("SIM_THERM?", parse_simulated_thermal) if self.simulated_thermal
                    else self.exchange("TEMP?", parse))
        if exchange is not None:
            reply, sent, received = exchange
            age, values = reply[:2]
            with self.lock:
                self.received = received
                # Subtract the full round trip from receipt time.
                self.sampled = None if age is None else sent - age * MS
                self.values = values
                if self.simulated_thermal:
                    self.thermal_state = reply[2]
                self.open_failed = False
        if self.simulated_power:
            power = self.exchange("SIM_POWER?", parse_simulated_power)
            if power is not None:
                with self.lock:
                    self.power_sample = power[:2]
        if self.simulated_faults:
            actuator = self.exchange("SIM_FAULT?", parse_actuator)
            if actuator is not None:
                with self.lock:
                    self.actuator_sample = actuator[:2]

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
            thermal_state = self.thermal_state
            power_sample = self.power_sample
            actuator_sample = self.actuator_sample
            failed = self.open_failed
        controller_received = [stamp for stamp in (received, actuator_sample[1] if actuator_sample else None) if stamp is not None]
        last = max(controller_received, default=self.started)
        power = self.power_status(power_sample, now) if self.simulated_power else None
        if failed or now - last > 5 * SECOND or (power and power["power_source"] == "offline"):
            link = "unreachable"
        else:
            link = "online" if controller_received else "unknown"
        # Round up so even a fractional millisecond past the limit is stale.
        age = None if sampled is None else (now - sampled + MS - 1) // MS
        fresh = link == "online" and age is not None and age <= 5000
        temperatures = {}
        for channel, value in zip(self.channels, values):
            state = "fresh" if fresh else "stale"
            temperatures[channel] = {
                "celsius": value,
                "state": "unavailable" if value is None else state,
            }
        hardware = {"board_link": link, "sample_age_ms": age,
                    "temperatures": {channel: temperatures[channel] for channel in CHANNELS}}
        if self.simulated_thermal:
            heater, cooling, fault = thermal_state if fresh else ("unknown", "unknown", "unknown")
            hardware["thermal"] = {
                "source": "simulator", "temperatures": {channel: temperatures[channel] for channel in THERMAL_CHANNELS},
                "heater_state": heater, "cooling_state": cooling, "fault": fault,
            }
        if power is not None:
            hardware["power"] = power
        if self.simulated_faults:
            hardware["actuator"] = (actuator_sample[0] if actuator_sample and
                                    now - actuator_sample[1] <= 5 * SECOND and link == "online" else "unknown")
            hardware["last_latched_faults"] = [code for code, latched in (
                ("actuator_jammed", actuator_sample and actuator_sample[0] == "jammed"),
                ("overheat", thermal_state[2] == "overheat"),
            ) if latched]
        return hardware

    @staticmethod
    def power_status(sample, now):
        if sample is None:
            return {"source": "simulator", "state": "unavailable", "sample_age_ms": None,
                    "power_source": "unknown", "battery_percent": None, "charge_state": "unknown"}
        (source, percent, charging), sampled = sample
        age = (now - sampled + MS - 1) // MS
        fresh = age <= 5000
        return {"source": "simulator", "state": "fresh" if fresh else "stale", "sample_age_ms": age,
                "power_source": source if fresh else "unknown", "battery_percent": percent,
                "charge_state": charging if fresh else "unknown"}
