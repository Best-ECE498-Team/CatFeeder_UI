"""Simulate PawPlate telemetry, bowl positioning, and serving on a Linux PTY."""

import argparse
import os
import signal
import tty
from time import monotonic

from feeding_simulator import FeedingCycle
from power_simulator import PowerSimulator
from temperature_telemetry import MAX_FRAME, MAX_ID, frame, frame_fields
from thermal_simulator import ThermalSimulator


def decode_command(line):
    fields = frame_fields(line)
    if not fields or len(fields) < 3 or fields[0] != b"1" or not fields[2].isdigit():
        return None
    rid = int(fields[2])
    if rid > MAX_ID:
        return None
    if fields[1] in (b"TEMP?", b"SIM_THERM?", b"SIM_POWER?", b"SIM_FAULT?", b"SIM_RECOVER") and len(fields) == 3:
        return fields[1], rid, None, None
    if fields[1] == b"SIM_MOVE" and len(fields) == 4 and fields[3] in (b"1", b"2", b"3"):
        return fields[1], rid, int(fields[3]), None
    if fields[1] == b"SIM_FEED" and len(fields) == 5 and fields[4] in (b"1", b"2", b"3"):
        return fields[1], rid, int(fields[4]), fields[3].decode("ascii", errors="replace")
    if fields[1] == b"SIM_FEED?" and len(fields) == 4:
        return fields[1], rid, None, fields[3].decode("ascii", errors="replace")


def decode_request(line):
    command = decode_command(line)
    if command and command[0] in (b"TEMP?", b"SIM_MOVE"):
        return command[1:3]


def request_id(line):
    request = decode_request(line)
    if request is not None and request[1] is None:
        return request[0]


def requests(chunks, decode=request_id):
    line = bytearray()
    for chunk in chunks:
        for byte in chunk:
            # Keep an overlong line saturated until its terminating LF.
            if len(line) < MAX_FRAME:
                line.append(byte)
            if byte == 10:
                request = decode(bytes(line))
                line.clear()
                if request is not None:
                    yield request


def bad_checksum(reply):
    # Change one checksum digit while preserving uppercase hex syntax.
    digit = b"0" if reply[-2:] != b"0\n" else b"1"
    return reply[:-2] + digit + b"\n"


def response(scenario, poll, rid):
    snapshot = "120,31,-3,NA"
    if scenario == "faults":
        if poll == 1:
            snapshot = "NA,NA,NA,NA"
        elif poll == 4:
            rid = (rid + 1) & MAX_ID
        elif 5 <= poll <= 10:
            return b""
        elif poll >= 11:
            snapshot = "120,34,2,NA"
    reply = frame(f"1,TEMP,{rid},{snapshot}")
    if scenario == "faults" and poll == 3:
        return bad_checksum(reply)
    return reply


def position_reply(scenario, move, rid, bowl):
    if scenario == "faults":
        if move == 2:
            bowl = bowl % 3 + 1
        elif move == 4:
            rid = (rid - 1) & MAX_ID
        elif move == 5:
            return b""
    reply = frame(f"1,SIM_POSITION,{rid},{bowl}")
    return bad_checksum(reply) if scenario == "faults" and move == 3 else reply


def thermal_reply(thermal, cycle, poll, rid):
    if thermal.scenario == "faults":
        if 5 <= poll <= 11:
            return b""
        if poll == 4:
            rid = (rid - 1) & MAX_ID
    values, heater, cooling, fault = thermal.snapshot(cycle, poll)
    readings = ",".join("NA" if value is None else str(value) for value in values)
    reply = frame(f"1,SIM_THERM,{rid},0,{readings},{heater},{cooling},{fault}")
    return bad_checksum(reply) if thermal.scenario == "faults" and poll == 3 else reply


def stop(signum, current_frame):
    raise KeyboardInterrupt


def main():
    parser = argparse.ArgumentParser(
        description=__doc__,
        epilog="Keep this running. Set the printed PAWPLATE_UART_PORT assignment "
               "in the test backend's environment. Press Ctrl-C to stop.")
    parser.add_argument(
        "--scenario", choices=("healthy", "faults"), default="healthy",
        help="healthy (default) returns 31, -3, NA in degrees C. faults counts "
             "valid requests: 1 no snapshot, 2 healthy, 3 bad CRC, 4 wrong ID, "
             "5-10 silent (stale/unreachable at 1 Hz), 11 onward 34, 2, NA.")
    parser.add_argument(
        "--positioning", choices=("healthy", "faults"),
        help="Enable simulator-only positioning. faults returns success, wrong bowl, "
             "bad CRC, wrong request ID, silence, then recovery.")
    parser.add_argument("--feeding", choices=("healthy", "heat-fault", "silence"),
                        help="Enable simulator-only feeding with optional fault injection.")
    parser.add_argument("--thermal", choices=("nominal", "faults", "overheat", "sensor-fault"))
    parser.add_argument("--power", choices=("nominal", "outage", "bms-fault"))
    parser.add_argument("--fault", choices=("communication", "actuator"))
    args = parser.parse_args()
    signal.signal(signal.SIGTERM, stop)
    master, slave = os.openpty()
    try:
        # Keep the slave open between clients so master reads do not fail with EIO.
        tty.setraw(slave)
        print(f"PAWPLATE_UART_PORT={os.ttyname(slave)}", flush=True)
        chunks = iter(lambda: os.read(master, 256), b"")
        thermal = ThermalSimulator(args.thermal) if args.thermal else None
        power = PowerSimulator(args.power) if args.power else None
        cycle = FeedingCycle(args.feeding, thermal=thermal, inject_jam=args.fault == "actuator")
        poll = thermal_poll = move = 0
        started = previous = monotonic()
        for operation, rid, bowl, token in requests(chunks, decode_command):
            now = monotonic()
            source, level, charging = power.snapshot(now) if power is not None else ("wall", None, "unknown")
            depleted_at = power.depletion_since(previous, now) if power is not None else None
            if depleted_at is not None:
                cycle.advance(depleted_at)
                cycle.interrupt_power()
                if source != "offline":
                    cycle.rehome()
            previous = now
            if args.fault == "communication" and 3 <= now - started < 10:
                if source != "offline":
                    cycle.advance()
                continue
            if operation == b"SIM_POWER?" and power is not None:
                percent = "NA" if level is None else str(level)
                data = frame(f"1,SIM_POWER,{rid},{source},{percent},{charging}")
            elif source == "offline":
                continue
            elif operation == b"SIM_FAULT?":
                cycle.advance()
                data = frame(f"1,SIM_FAULT,{rid},{'jammed' if cycle.jammed else 'ready'}")
            elif operation == b"SIM_RECOVER":
                cycle.advance()
                data = frame(f"1,SIM_RECOVERY,{rid},{cycle.recover()}")
            elif operation == b"TEMP?":
                cycle.advance()
                poll += 1
                data = response(args.scenario, poll, rid)
            elif operation == b"SIM_THERM?" and thermal is not None:
                cycle.advance()
                thermal_poll += 1
                data = thermal_reply(thermal, cycle, thermal_poll, rid)
            elif operation == b"SIM_MOVE" and args.positioning:
                cycle.advance()
                if cycle.jammed:
                    data = frame(f"1,SIM_POSITION_FAULT,{rid},jammed")
                elif not cycle.can_index():
                    continue
                else:
                    move += 1
                    data = position_reply(args.positioning, move, rid, bowl)
            elif token is not None and args.feeding not in (None, "silence"):
                data = cycle.reply(rid, token, bowl)
            else:
                continue
            while data:
                data = data[os.write(master, data):]
    except KeyboardInterrupt:
        pass
    finally:
        os.close(master)
        os.close(slave)


if __name__ == "__main__":
    main()
