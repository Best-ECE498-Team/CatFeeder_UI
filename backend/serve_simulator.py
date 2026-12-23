"""Run the feeding and food detection simulator with optional cloud telemetry."""

import argparse
import fcntl
import os
from pathlib import Path
import re
import select
import signal
import subprocess
import sys
from contextlib import contextmanager
from tempfile import TemporaryDirectory

import uvicorn
from simulator_cloud import validate_cloud_bind


def terminate(signum, frame):
    # Uvicorn restores this handler before replaying SIGTERM.
    raise SystemExit(0)


@contextmanager
def simulator_home(state_dir):
    if state_dir is None:
        with TemporaryDirectory(prefix="pawplate-simulator-") as home:
            yield home
        return
    state_dir = state_dir.resolve()
    state_dir.mkdir(parents=True, exist_ok=True)
    with (state_dir / ".simulator.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise SystemExit("Another simulator is already using this state directory") from None
        yield str(state_dir)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8001)
    parser.add_argument("--scenario", choices=("healthy", "heat-fault", "silence"), default="healthy")
    parser.add_argument("--timezone", default="UTC", help="IANA time zone for daily schedules.")
    parser.add_argument("--schedule-db", type=Path, help="Use a dedicated SQLite file to retain schedules and runs.")
    parser.add_argument("--state-dir", type=Path, help="Retain simulator scans and pending cloud writes across restarts.")
    parser.add_argument("--detection-scenario", choices=("healthy", "empty", "unclear", "position-faults"), default="healthy")
    parser.add_argument("--thermal", choices=("nominal", "faults", "overheat"), default="nominal")
    parser.add_argument("--power", choices=("nominal", "outage", "bms-fault"), default="nominal")
    parser.add_argument("--fault", choices=("communication", "actuator", "sensor", "thermal", "power"))
    args = parser.parse_args()
    try:
        validate_cloud_bind(args.host)
    except ValueError as error:
        parser.error(str(error))
    signal.signal(signal.SIGTERM, terminate)

    script = Path(__file__).with_name("simulate_telemetry.py")
    positioning = "faults" if args.detection_scenario == "position-faults" else "healthy"
    thermal = {"sensor": "sensor-fault", "thermal": "overheat"}.get(args.fault, args.thermal)
    power = "outage" if args.fault == "power" else args.power
    command = [sys.executable, "-B", script, "--feeding", args.scenario, "--positioning", positioning,
               "--thermal", thermal, "--power", power]
    if args.fault in ("communication", "actuator"):
        command += ["--fault", args.fault]
    with simulator_home(args.state_dir) as home, subprocess.Popen(
        command, stdout=subprocess.PIPE, start_new_session=True
    ) as simulator:
        try:
            if not select.select([simulator.stdout], [], [], 3)[0]:
                raise RuntimeError("UART simulator did not announce its pseudo-terminal")
            announcement = simulator.stdout.readline().decode().strip()
            match = re.fullmatch(r"PAWPLATE_UART_PORT=(/dev/pts/[0-9]+)", announcement)
            if not match:
                raise RuntimeError("UART simulator announced an invalid pseudo-terminal")
            os.environ.update(HOME=home, PAWPLATE_UART_PORT=match[1], PAWPLATE_SIM_MANUAL_FEEDING="1")
            os.environ["PAWPLATE_SIM_TIMEZONE"] = args.timezone
            os.environ["PAWPLATE_SIM_SCHEDULE_DB"] = str(args.schedule_db.resolve()) if args.schedule_db else ""
            os.environ["PAWPLATE_SIM_DETECTION_SCENARIO"] = args.detection_scenario
            os.environ["PAWPLATE_SIM_THERMAL"] = "1"
            os.environ["PAWPLATE_SIM_POWER"] = "1"
            os.environ["PAWPLATE_SIM_FAULTS"] = "1"
            uvicorn.run("app:app", host=args.host, port=args.port, workers=1)
        finally:
            simulator.terminate()
            simulator.wait(timeout=3)


if __name__ == "__main__":
    main()
