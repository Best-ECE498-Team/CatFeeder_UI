# ADR 0006 · Simulated thermal monitoring

- Date 2026-12-19
- Status Accepted for the simulator
- Design [Thermal sensors](../DESIGN_SPEC.md#313-thermal-control-sensors-interface), [Thermal subsystem](../DESIGN_SPEC.md#32-thermal-subsystem), and [Heated surfaces](../DESIGN_SPEC.md#453-heated-surfaces-within-reach-of-the-cat)

## Decision

The simulator reuses the existing `GET /status` cache, UART framing, sample age, and Home polling. Its private PTY supports `SIM_THERM?` and `SIM_THERM`, which carry one snapshot with five NTC readings, three food-surface IR readings, a modeled accessible-surface temperature, and heater, cooling, and fault states. The existing three NTC fields remain in their original locations. The remaining readings and state are grouped under `hardware.thermal` with the simulator source label. The production UART exchange and legacy API payload remain compatible.

Home identifies NTC readings separately from food-surface IR readings. A lost sensor is unavailable. Aged readings can remain visible as stale, while current heater, cooling, and fault states become unavailable. The app continues to report Pi and board reachability independently.

The model compresses cooling toward 4–5 °C and heating to a simulated 38 °C serving target. The simulator heater runs for about 3.25 seconds, allowing the normal telemetry poll to observe the warming ramp. The overheat profile injects a modeled accessible surface above the design narrative's 42 °C limit. It latches the simulated cutoff and ends the feed before opening the door or lifting the bowl. These values describe simulator behavior. Thermal calibration, physical thresholds, settling times, and hardware safety verification remain open.

## Simulator profiles and checks

`python -B backend/serve_simulator.py --thermal nominal` enables the normal thermal model. `--thermal faults` sends a valid sample, drops one IR channel, sends a bad checksum and an incorrect request ID, then goes silent before recovering. `--thermal overheat` triggers the cutoff during the heating stage of a simulated feed. All profiles use a private PTY.

From `backend/` on Linux with FastAPI, Uvicorn, and HTTPX, run `python -B -m unittest -v test_thermal_monitoring test_integrated_detection test_feeding_schedules test_manual_feeding test_bowl_positioning test_simulate_telemetry test_temperature_telemetry`. Run `npm test` and `npx tsc --noEmit` from `UI/`. Manual and physical testing are deferred.
