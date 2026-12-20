"""Simulate PawPlate temperature telemetry and optional bowl positioning on a Linux PTY."""

import argparse
import os
import signal
import tty

from temperature_telemetry import MAX_FRAME, MAX_ID, frame, frame_fields


def decode_request(line):
    fields = frame_fields(line)
    if not fields or len(fields) < 3 or fields[0] != b"1" or not fields[2].isdigit():
        return None
    rid = int(fields[2])
    if rid > MAX_ID:
        return None
    if fields[1] == b"TEMP?" and len(fields) == 3:
        return rid, None
    if fields[1] == b"SIM_MOVE" and len(fields) == 4 and fields[3] in (b"1", b"2", b"3"):
        return rid, int(fields[3])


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
    args = parser.parse_args()
    signal.signal(signal.SIGTERM, stop)
    master, slave = os.openpty()
    try:
        # Keep the slave open between clients so master reads do not fail with EIO.
        tty.setraw(slave)
        print(f"PAWPLATE_UART_PORT={os.ttyname(slave)}", flush=True)
        chunks = iter(lambda: os.read(master, 256), b"")
        poll = move = 0
        for rid, bowl in requests(chunks, decode_request):
            if bowl is None:
                poll += 1
                data = response(args.scenario, poll, rid)
            elif args.positioning:
                move += 1
                data = position_reply(args.positioning, move, rid, bowl)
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
