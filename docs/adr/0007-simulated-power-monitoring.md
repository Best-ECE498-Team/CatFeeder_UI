# ADR 0007 · Simulated power and battery monitoring

- Date 2026-12-19
- Status Accepted for the simulator
- Design [Power subsystem](../DESIGN_SPEC.md#34-power-subsystem-overview), [functional requirements](../DESIGN_SPEC.md#21-functional-specifications), and [battery requirements](../DESIGN_SPEC.md#22-non-functional-specifications)

## Decision

The simulator reports the active power source, battery percentage, and charging state on Home. The Pi gateway adds optional `hardware.power` to `GET /status` using simulator-only `SIM_POWER?` and `SIM_POWER` frames over the existing private UART connection. The power snapshot has an independent age. Home displays expired battery percentages as stale and suppresses old source and charging states. A BMS reporting fault leaves wall power visible while the battery percentage and charging state are unknown.

The simulator charges the backup battery on wall power until full. When wall power fails, it switches to battery and reports the remaining level as it drains. On depletion, the simulated controller stops answering and serving is interrupted. The isolated gateway remains reachable and the simulator's power monitor continues to report depletion. Restored wall power resumes charging and simulates controller homing. An interrupted feed remains unconfirmed and is never replayed automatically.

The model uses compressed timing and synthetic charge percentages. It does not measure real backup runtime, electrical rail regulation, current limiting, or BMS protection. The live API and firmware do not use these simulator messages.

## Simulator profiles and verification

`python -B backend/serve_simulator.py --power nominal` models wall power and charging. `--power outage` exercises backup transfer, low battery, depletion, wall recovery, and return to full charge. `--power bms-fault` reports a missing battery reading while wall power remains available.

From `backend/` on Linux with FastAPI, Uvicorn, and HTTPX, run `python -B -m unittest -v test_power_monitoring test_thermal_monitoring test_integrated_detection test_feeding_schedules test_manual_feeding test_bowl_positioning test_simulate_telemetry test_temperature_telemetry`. From `UI/`, run `npm test` and `npx tsc --noEmit`. Physical testing is deferred.
