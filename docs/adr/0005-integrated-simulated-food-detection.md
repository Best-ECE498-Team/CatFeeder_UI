# ADR 0005 · Integrated simulated food detection

- Date 2026-12-19
- Status Accepted for the simulator
- Design [Food Detection Subsystem](../DESIGN_SPEC.md#35-food-detection-subsystem)

## Decision

The isolated simulator API reuses `POST /detect-food`, the scan pipeline, and the app's result and History handling. The simulator confirms the requested bowl through the existing UART positioning exchange before it captures a synthetic image. The fixture adapter crops the image to 512 × 512 and classifies the fixture without camera hardware, OpenCV, or a cloud model. The simulator's position confirmation represents readiness for capture. Lighting and settling behavior require physical verification. Invalid or low-confidence fixture classifications become `unclear`.

When `/status` advertises `food_detection: "simulator"`, the Bowls tab offers individual scans, **Scan all bowls**, and **Refresh saved results**. The all-bowls operation scans bowls 1–3 in order while holding the same operation lock used by feeds. It returns results and per-bowl errors. Each completed scan updates one atomic snapshot that backs both `/simulator/detections` and the existing `/latest-detection`. Refresh fetches that snapshot without capturing another image. It replaces the app's simulated results after a simulator restart and keeps them separate from saved live scans.

Manual and scheduled simulated feeds use the same scan pipeline to check their selected bowl while holding the operation lock. An empty or unclear result records a skipped feed. A position or capture failure records an unconfirmed feed. Those outcomes stop the cycle before any simulated serving command is sent. The live API and firmware remain outside this integration.

## Automated verification

Run `python -B -m unittest -v test_integrated_detection test_feeding_schedules test_manual_feeding test_bowl_positioning test_simulate_telemetry test_temperature_telemetry` from `backend/` on Linux with FastAPI, Uvicorn, and HTTPX. `serve_simulator.py --detection-scenario` accepts `healthy`, `empty`, `unclear`, and `position-faults`. The default profile contains pâté, stew, and milk in bowls 1–3 respectively. Manual and physical testing are deferred.
