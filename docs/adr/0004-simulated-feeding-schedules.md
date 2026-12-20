# ADR 0004 · Simulated feeding schedules

- Date 2026-12-19
- Status Accepted for the simulator
- Design [FS11](../DESIGN_SPEC.md#21-functional-specifications), [serving sequence](../DESIGN_SPEC.md#335-integration), and [App/UI](../DESIGN_SPEC.md#36-appui)

## Decision

The Schedule tab uses `/simulator/schedules` when `/status` advertises scheduled feeding support. It can create, edit, enable, disable, and delete schedules for bowls 1–3. Each schedule runs daily at a 24-hour clock time in the time zone configured by the simulator. Existing local demo schedules stay on the device. History displays the last 30 days of outcomes from the simulator, including runs whose schedule was deleted.

A single background worker on the simulator API owns execution. SQLite persists schedules and claims each `(schedule_id, local_date)` before dispatching through the manual feeding adapter and its existing UART interlocks. A repeated hour can run a schedule at most once that day. A spring-forward gap or a scheduled minute missed during downtime is skipped. A schedule created, edited, or re-enabled after a minute starts first becomes eligible at a subsequent occurrence. Retrying a create for the same bowl, time, and enabled state returns the existing row. A different enabled state or an edit that would duplicate a slot is rejected.

The worker records a completed, failed, skipped, or unconfirmed outcome. If a manual feed owns the serving mechanism when a schedule claims it, the scheduled run is skipped and recorded. If the API restarts after claiming a run without a recorded outcome, it marks that run unconfirmed and leaves it undispatched. A transient outcome write failure is retried while the process retains the result. The app confirms schedule changes after the simulator acknowledges them.

## Simulator configuration

Use one simulator API instance per schedule database. `python -B backend/serve_simulator.py --timezone America/Toronto --schedule-db ./pawplate-sim-schedules.sqlite3` retains schedules and outcomes across launcher restarts. The configured IANA zone is stored in the database. Start with a different file to change the zone. The default zone is UTC, and the default database is disposable. Production storage, HTTPS access, notifications, firmware commands, and hardware safety verification are outside this milestone.

From `backend/` on Linux with FastAPI, Uvicorn, and HTTPX, run `python -B -m unittest -v test_feeding_schedules test_manual_feeding test_bowl_positioning test_simulate_telemetry test_temperature_telemetry`. From `UI/`, run `npm test` and `npx tsc --noEmit`. Manual and physical testing were deferred.
