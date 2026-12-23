"""Simulator-only HTTP feed operations and UART adapter."""

from datetime import datetime, timezone
from threading import Lock
from time import monotonic, sleep

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from feeding_simulator import FEED_ID, FEED_PHASES, FEED_TERMINAL
from temperature_telemetry import frame_fields

router = APIRouter(prefix="/simulator/manual-feed")


class FeedRequest(BaseModel):
    request_id: str = Field(pattern=f"^{FEED_ID}$")
    bowl_id: int = Field(strict=True, ge=1, le=3)


def execute(uart, request_id, bowl):
    def parse(line, expected):
        fields = frame_fields(line)
        prefix = f"1,SIM_FEED_STATE,{expected},{request_id},{bowl}".encode("ascii").split(b",")
        if fields and len(fields) == 6 and fields[:5] == prefix and fields[5].isascii():
            phase = fields[5].decode("ascii")
            if phase in FEED_PHASES or phase in FEED_TERMINAL:
                return phase

    deadline = monotonic() + 7
    reply = uart.exchange("SIM_FEED", parse, f",{request_id},{bowl}")
    while (not reply or reply[0] in FEED_PHASES) and monotonic() < deadline:
        sleep(0.1)
        reply = uart.exchange("SIM_FEED?", parse, f",{request_id}")

    phase = reply[0] if reply else None
    match phase:
        case "complete":
            return "completed", "Simulated feeding completed."
        case "heat_fault":
            return "failed", "Simulator did not reach the serving temperature. The door stayed closed."
        case "interlock":
            return "failed", "A simulated serving interlock blocked the cycle."
        case "power_lost":
            return "unconfirmed", "Simulated power was lost during feeding. The cycle was not restarted."
        case "actuator_fault":
            return "failed", "The simulated lift jammed. Motion stopped and recovery is required."
        case "sensor_fault":
            return "skipped", "The serving temperature sensor is unavailable. Heating and serving were blocked."
        case _:
            return "unconfirmed", "No final feeding result from the simulator."


class ManualFeeding:
    def __init__(self, uart, operation_lock, before_feed):
        self.uart = uart
        self.operation_lock = operation_lock
        self.lock = Lock()
        self.results = {}
        self.before_feed = before_feed

    def get(self, request_id):
        with self.lock:
            return self.results.get(request_id)

    def start(self, request_id, bowl):
        with self.lock:
            prior = self.results.get(request_id)
            if prior is not None:
                if prior["bowl_id"] != bowl:
                    raise HTTPException(409, "This feeding request ID belongs to another bowl.")
                return prior
            if not self.operation_lock.acquire(blocking=False):
                raise HTTPException(409, "The simulator is already running a bowl operation.")
            self.results[request_id] = {
                "request_id": request_id, "bowl_id": bowl, "status": "running",
                "detail": "Simulated feeding in progress.", "finished_at": None,
            }

        status, detail = "unconfirmed", "No final feeding result from the simulator."
        try:
            status, detail = self.before_feed(bowl) or execute(self.uart, request_id, bowl)
        finally:
            result = {"request_id": request_id, "bowl_id": bowl, "status": status,
                      "detail": detail, "finished_at": datetime.now(timezone.utc).isoformat()}
            with self.lock:
                self.results[request_id] = result
                self.operation_lock.release()
        return result


@router.post("")
def start_feed(feed: FeedRequest, request: Request):
    if feed.request_id.startswith(("s-", "r-")):
        raise HTTPException(422, "This request ID prefix is reserved for queued feeds.")
    return request.app.state.manual_feeding.start(feed.request_id, feed.bowl_id)


@router.get("/{request_id}")
def get_feed(request_id: str, request: Request):
    result = request.app.state.manual_feeding.get(request_id)
    if result is None:
        raise HTTPException(404, "This simulator has no record of the feeding request.")
    return result
