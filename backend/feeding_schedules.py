"""Daily schedules and run history for the isolated feeding simulator."""

from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
import logging
import sqlite3
from threading import Event, Thread
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, Path, Request
from pydantic import BaseModel, Field


router = APIRouter(prefix="/simulator/schedules")
logger = logging.getLogger(__name__)
ScheduleId = Annotated[int, Path(gt=0, le=2**63 - 1)]


class ScheduleInput(BaseModel):
    bowl_id: int = Field(strict=True, ge=1, le=3)
    time: str = Field(pattern=r"^(?:[01][0-9]|2[0-3]):[0-5][0-9]$")
    enabled: bool = Field(strict=True)


def utc_now():
    return datetime.now(timezone.utc)


class FeedingSchedules:
    def __init__(self, database, zone, feeding, clock=utc_now):
        self.database = database
        self.zone = ZoneInfo(zone)
        self.feeding = feeding
        self.clock = clock
        self.stop_event = Event()
        self.thread = Thread(target=self.run, name="simulated-feeding-schedules")
        self.pending_outcome = None
        with self.connect() as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK (id = 1), zone TEXT);
                CREATE TABLE IF NOT EXISTS schedules (
                    id INTEGER PRIMARY KEY AUTOINCREMENT, bowl_id INTEGER, time TEXT,
                    enabled INTEGER, eligible_from REAL
                );
                CREATE UNIQUE INDEX IF NOT EXISTS schedule_slot ON schedules (bowl_id, time);
                CREATE TABLE IF NOT EXISTS runs (
                    schedule_id INTEGER, day TEXT, bowl_id INTEGER, status TEXT, detail TEXT,
                    timestamp TEXT, PRIMARY KEY (schedule_id, day)
                );
            """)
            db.execute("INSERT OR IGNORE INTO settings VALUES (1, ?)", (zone,))
            if db.execute("SELECT zone FROM settings WHERE id=1").fetchone()["zone"] != zone:
                raise ValueError("The schedule database belongs to another time zone")
            db.execute("UPDATE runs SET status='unconfirmed', detail=? WHERE status='running'",
                       ("The simulator restarted before confirming the feed.",))

    @contextmanager
    def connect(self):
        connection = sqlite3.connect(self.database)
        connection.row_factory = sqlite3.Row
        try:
            with connection:
                yield connection
        finally:
            connection.close()

    def snapshot(self):
        cutoff = (self.clock() - timedelta(days=30)).isoformat()
        with self.connect() as db:
            schedules = [dict(row, enabled=bool(row["enabled"])) for row in db.execute(
                "SELECT id, bowl_id, time, enabled FROM schedules ORDER BY time, id")]
            runs = [dict(row) for row in db.execute(
                "SELECT * FROM runs WHERE timestamp >= ? AND status != 'running' ORDER BY timestamp DESC, schedule_id DESC",
                (cutoff,))]
        return {"timezone": self.zone.key, "schedules": schedules, "runs": runs}

    def save(self, schedule, schedule_id=None):
        values = (schedule.bowl_id, schedule.time, schedule.enabled, self.clock().timestamp())
        with self.connect() as db:
            if schedule_id is None:
                db.execute("""
                    INSERT INTO schedules (bowl_id, time, enabled, eligible_from) VALUES (?, ?, ?, ?)
                    ON CONFLICT (bowl_id, time) DO NOTHING
                """, values)
                row = db.execute("SELECT id, enabled FROM schedules WHERE bowl_id=? AND time=?", values[:2]).fetchone()
                if bool(row["enabled"]) != schedule.enabled:
                    raise HTTPException(409, "A schedule already exists for that bowl and time. Edit the existing schedule.")
                schedule_id = row["id"]
            else:
                try:
                    updated = db.execute("UPDATE schedules SET bowl_id=?, time=?, enabled=?, eligible_from=? WHERE id=?",
                                         (*values, schedule_id)).rowcount
                except sqlite3.IntegrityError as error:
                    raise HTTPException(409, "A schedule already exists for that bowl and time.") from error
                if not updated:
                    raise HTTPException(404, "Schedule not found.")
        return {"id": schedule_id, **schedule.model_dump()}

    def delete(self, schedule_id):
        with self.connect() as db:
            if not db.execute("DELETE FROM schedules WHERE id=?", (schedule_id,)).rowcount:
                raise HTTPException(404, "Schedule not found.")

    def tick(self):
        self.persist_outcome()
        local = self.clock().astimezone(self.zone).replace(second=0, microsecond=0)
        day, time, cutoff = local.date().isoformat(), local.strftime("%H:%M"), local.timestamp()
        with self.connect() as db:
            ids = [row["id"] for row in db.execute(
                "SELECT id FROM schedules WHERE enabled=1 AND time=? AND eligible_from<=? ORDER BY id",
                (time, cutoff))]
        for schedule_id in ids:
            if self.stop_event.is_set():
                break
            timestamp = self.clock().isoformat()
            with self.connect() as db:
                claimed = db.execute("""
                    INSERT OR IGNORE INTO runs
                    SELECT id, ?, bowl_id, 'running', '', ? FROM schedules
                    WHERE id=? AND enabled=1 AND time=? AND eligible_from<=?
                    RETURNING bowl_id
                """, (day, timestamp, schedule_id, time, cutoff)).fetchone()
            if claimed is None:
                continue
            try:
                token = f"s-{schedule_id:x}-{local:%Y%m%d}"
                result = self.feeding.start(token, claimed["bowl_id"])
                status, detail = result["status"], result["detail"]
            except HTTPException as error:
                status, detail = "skipped", str(error.detail)
            except Exception:
                status, detail = "unconfirmed", "The simulator could not confirm the scheduled feed."
            self.pending_outcome = (status, detail, self.clock().isoformat(), schedule_id, day)
            self.persist_outcome()

    def persist_outcome(self):
        if self.pending_outcome is not None:
            with self.connect() as db:
                db.execute("UPDATE runs SET status=?, detail=?, timestamp=? WHERE schedule_id=? AND day=?",
                           self.pending_outcome)
            self.pending_outcome = None

    def run(self):
        while not self.stop_event.is_set():
            try:
                self.tick()
            except sqlite3.Error:
                logger.exception("Simulator schedule database unavailable; retrying")
            self.stop_event.wait(1)

    def start(self):
        self.thread.start()

    def stop(self):
        self.stop_event.set()
        self.thread.join()


@router.get("")
def list_schedules(request: Request):
    return request.app.state.feeding_schedules.snapshot()


@router.post("", status_code=201)
def create_schedule(schedule: ScheduleInput, request: Request):
    return request.app.state.feeding_schedules.save(schedule)


@router.put("/{schedule_id}")
def update_schedule(schedule_id: ScheduleId, schedule: ScheduleInput, request: Request):
    return request.app.state.feeding_schedules.save(schedule, schedule_id)


@router.delete("/{schedule_id}", status_code=204)
def delete_schedule(schedule_id: ScheduleId, request: Request):
    request.app.state.feeding_schedules.delete(schedule_id)
