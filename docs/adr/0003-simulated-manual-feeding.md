# ADR 0003 · Simulated manual feeding

- Date 2026-12-19
- Status Accepted for the simulator
- Design [Feeding sequence and interlocks](../DESIGN_SPEC.md#335-integration) and [App/UI](../DESIGN_SPEC.md#36-appui)

## Decision

The Bowls tab offers **Feed Bowl 1–3** when `/status` advertises `manual_feeding: "simulator"`. The app posts the selected bowl and a request ID to `/simulator/manual-feed` and records the terminal outcome in local History. If a response is lost or invalid, **Check feed result** uses a GET for the same ID. A status lookup has no serving side effects.

The dedicated API runs one worker on a private Linux pseudo-terminal. It shares the existing UART exchange with temperature polling and uses simulator-only `SIM_FEED`, `SIM_FEED?` and `SIM_FEED_STATE` operations. A second feed receives HTTP 409 while a feed is active. Reusing the same request ID and bowl returns the same active or final result for the lifetime of the simulator API. Reusing an ID for a different bowl returns HTTP 409. API records live in memory and reset with the process.

The simulator models the §3.3.5 order with compressed timings. It indexes with the bowl down and the door closed, models heating to 38 °C with the door closed, then opens, lifts, dwells, lowers, and closes. Its simulated interlocks guard indexing, heating, lifting, lowering, and closing. `heat-fault` ends a cycle before opening, and `silence` yields an unconfirmed result. Simulated success is reported only after closing. The simulator has no hardware outputs.

The launcher creates a disposable home and bypasses physical camera and cloud classifier initialization. The simulator now checks a deterministic food detection before serving. [Integrated simulated food detection](0005-integrated-simulated-food-detection.md)

Simulator routes are available only in the opt-in mode, which requires a Linux PTY. The existing live service configuration and firmware do not participate. Production motion commands, verified sensor feedback, fault recovery, and durable command records require a separate firmware and backend agreement.

## Expo Go walkthrough

1. In a separate checkout on a Linux machine on the same private network as the phone, install FastAPI and Uvicorn in a Python environment. From the repository root, run `python -B backend/serve_simulator.py --host 0.0.0.0 --port 8001`. Use the simulator machine's LAN IP. The default bind is loopback for local testing. Keep the launcher running during the demo, then stop it with Ctrl+C.
2. On the Expo development machine, start Metro from `UI/`. Replace the address below with the simulator machine's LAN IP. If the OS requests local-network access for Expo Go, allow it for this test network.

   ```powershell
   $env:EXPO_PUBLIC_PI_API_URL = 'http://SIMULATOR_LAN_IP:8001'
   npx expo start --go --lan
   ```

3. Open the project in Expo Go and go to **Bowls**. Run each **Feed Bowl** action and check **History** for the matching bowl and simulated outcome. Restart the simulator with `--scenario heat-fault` or `--scenario silence` to demonstrate failure feedback. The backend and Metro machines may differ if the phone can reach both.

## Verification

Install HTTPX alongside FastAPI and Uvicorn to run the backend tests. From `backend/`, run `python -B -m unittest -v test_manual_feeding test_bowl_positioning test_simulate_telemetry test_temperature_telemetry`. The feed tests use loopback port 8001 and the local PTY. Run `npm test` and `npx tsc --noEmit` from `UI/`.
