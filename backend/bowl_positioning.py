"""Simulator-only implementation of the scan workflow's position(bowl_id) adapter."""

import re
from pathlib import Path

from temperature_telemetry import Telemetry, frame_fields

BOWL_IDS = (1, 2, 3)


class BowlPositionError(Exception):
    pass


def simulator_port(port):
    path = Path(port).resolve() if port else None
    if path is None or not re.fullmatch(r"/dev/pts/[0-9]+", str(path)) or not path.is_char_device():
        raise RuntimeError("Simulated bowl positioning requires a Linux pseudo-terminal UART port")
    return str(path)


def parse_position(line, expected):
    fields = frame_fields(line)
    if fields == [b"1", b"SIM_POSITION_FAULT", str(expected).encode("ascii"), b"jammed"]:
        return "jammed"
    if not fields or len(fields) != 4 or fields[:2] != [b"1", b"SIM_POSITION"]:
        return None
    if fields[2] != str(expected).encode("ascii") or fields[3] not in (b"1", b"2", b"3"):
        return None
    return int(fields[3])


class SimulatedBowlPositioner:
    source = "simulator"

    def __init__(self, port, *, simulated_thermal=False, simulated_power=False, simulated_faults=False):
        self.uart = Telemetry(simulator_port(port), simulated_thermal=simulated_thermal, simulated_power=simulated_power,
                              simulated_faults=simulated_faults)

    def position(self, bowl_id):
        reply = self.uart.exchange("SIM_MOVE", parse_position, f",{bowl_id}")
        if reply is None:
            raise BowlPositionError("No valid bowl position confirmation from the simulator")
        positioned, _, _ = reply
        if positioned == "jammed":
            raise BowlPositionError("The simulated lift is jammed. Recover the feeder before scanning.")
        if positioned != bowl_id:
            raise BowlPositionError(f"Simulator reported bowl {positioned} while positioning bowl {bowl_id}")
        return positioned
