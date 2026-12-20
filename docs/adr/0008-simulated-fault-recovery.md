# ADR 0008 · Simulated fault handling and recovery

- Date 2026-12-19
- Status Accepted for the simulator
- Design [UART recovery](../DESIGN_SPEC.md#316-serial-communication-interface), [feeding interlocks](../DESIGN_SPEC.md#335-integration), [App/UI](../DESIGN_SPEC.md#36-appui), and [hazards](../DESIGN_SPEC.md#45-potential-safety-hazards)

## Decision

The isolated simulator gateway consolidates current communication, actuator, thermal, sensor, and power faults in `GET /status`. Home shows one fault panel, retains last-reported jams and overheat when diagnostics become incomplete, and offers recovery for a currently reported lift jam or latched overheat. Fresh actuator diagnostics can confirm the controller link while thermal telemetry is unavailable. The server serializes recovery with feeding and scanning. The UART reply must confirm recovery. Existing scan results and recorded feed outcomes remain available after a fault. Recovery never starts or resumes a feed.

| Simulator profile | Response and recovery |
| --- | --- |
| `communication` | Drops controller replies, retains saved results, and reports loss of contact after the freshness window. Diagnostics resume when valid replies return. CRC, request correlation, and timeout checks still apply. |
| `actuator` | Injects a lift jam during lowering. The simulated mechanism stays in place, blocks indexing and serving, and requires an explicit simulated obstruction-clear and home operation. |
| `sensor` | Suppresses the serving IR reading and blocks heating and serving. A new feed is eligible after valid readings return. |
| `thermal` | Latches the modeled overheat cutoff before opening or lifting. Recovery is rejected while the simulated heater cools. An explicit recovery then clears the cutoff. |
| `power` | Transfers to backup power, reports depletion, and interrupts active feeding. Restored wall power permits simulated homing and new operations. A known power outage explains the unavailable controller without a second communication-loss alert. |

Fault and recovery messages are private to the simulator. Production firmware fault codes, physical reset and obstruction procedures, persistent diagnostics, and push notifications are separate work.

## Automated verification

Use `python -B backend/serve_simulator.py --fault actuator` to select the actuator profile. Replace `actuator` with another name from the table for the corresponding scenario. The simulator uses a private Linux PTY and defaults to a loopback-only API.

From `backend/` on Linux with FastAPI, Uvicorn, and HTTPX, run `python -B -m unittest -v test_fault_recovery test_power_monitoring test_thermal_monitoring test_integrated_detection test_feeding_schedules test_manual_feeding test_bowl_positioning test_simulate_telemetry test_temperature_telemetry`. From `UI/`, run `npm test` and `npx tsc --noEmit`.
