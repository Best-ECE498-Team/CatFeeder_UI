# PawPlate handoff

State checked December 20, 2026.

## Repositories and deployment

| Component | Location | Current state |
| --- | --- | --- |
| Expo app and Pi backend source | `E:\git\CatFeeder_UI`, app in `UI/` | Local and remote `main` are at `e23b751` with simulator PR #6 and UI PR #7 merged. Milestone 3.0 source reconciliation is on `20261220-Pi_Backend_Deployment`. |
| STM32 firmware | `E:\git\CatFeeder_Firmware` (`../CatFeeder_Firmware`) | `main` at `58b3ac8`, clean. Treat this repository as a read-only hardware dependency. |
| Raspberry Pi backend | `pawplate@PawPlate.local`, project in `~/PawPlate`, FastAPI sources in `~/PawPlate/backend` | Port 8000 runs the reconciled production gateway from local checkpoint `2c41019`. The live API remains reachable from Windows with the same route schema, status fields, and saved detection. The isolated simulator remains on port 8001. |

[UI repository](https://github.com/Best-ECE498-Team/CatFeeder_UI) · [Firmware repository](https://github.com/Best-ECE498-Team/CatFeeder_Firmware)

## SSH and backend delegation

Use Windows OpenSSH with the configured `PawPlate.local` host and the existing `pawplate_ed25519` identity in the Windows SSH agent. The identity name is a reference to local configuration. Key contents and credentials are managed separately.

```powershell
ssh -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -i (Join-Path $env:USERPROFILE '.ssh/pawplate_ed25519') pawplate@PawPlate.local
```

From the UI repository root, delegate read-only inspection through the existing wrapper. It runs the Pi’s installed Codex CLI in `~/PawPlate` with a read-only sandbox and ephemeral sessions, and returns JSON lines. Get explicit user approval for the intended change and affected paths before any remote code edit. Use a separate approved operation for writes. [Project instructions](AGENTS.md) · [Pi delegation script](scripts/delegate-pi.py)

```powershell
python -B scripts/delegate-pi.py 'Read backend/app.py and report the HTTP method and path for get_status.'
```

The Pi keeps checksum-verified source backups under `~/PawPlate-backups`. The pre-telemetry backup is `backend-source-20261216T015016Z-26pp8l3v`. The post-telemetry backup is `backend-telemetry-20261216T034601Z-vfdczy0e` and predates the two simulator files. Each has a `SHA256.json` manifest.

## Completed work

- Scan validation rejects failed and mismatched-bowl results. The app restores the latest Pi scan as a fallback and reports local storage write failures. [PR #4](https://github.com/Best-ECE498-Team/CatFeeder_UI/pull/4)
- Home displays the three NTC temperatures as fresh, stale, or unavailable. It shows Pi reachability separately from the STM32 link and polls only while Home is in the foreground. The UI changes and telemetry docs are merged at `15cb65b`. [PR #5](https://github.com/Best-ECE498-Team/CatFeeder_UI/pull/5)
- The Pi backend adds optional `/status.hardware` when `PAWPLATE_UART_PORT` is set. Its background worker validates UART replies and serves a cached snapshot while retaining the existing status fields. `backend/app.py`, `backend/temperature_telemetry.py`, and `backend/test_temperature_telemetry.py` live on the Pi. [Telemetry ADR](docs/adr/0001-pawplate-subsystem-communication.md)
- The Linux pseudo-terminal simulator supports healthy temperature replies and a deterministic fault sequence with an invalid checksum, a mismatched request ID, silence, and recovery. The branch includes the gateway module needed to run the simulator tests. [Simulator](backend/simulate_telemetry.py) · [Simulator tests](backend/test_simulate_telemetry.py)
- Milestone 2.1 is implemented for simulation. The scan positions and identifies bowls 1–3 through the simulator before capture, persists the confirmed ID, and leaves the previous successful scan intact on a positioning failure. [Positioning ADR and firmware discussion](docs/adr/0002-simulated-bowl-positioning.md)
- Milestone 2.2 adds manual feeding for bowls 1–3 in the simulator. The Bowls tab discovers simulator support, displays the outcome, and records it in local History. If a response is lost, **Check feed result** reads the original request without starting another feed. [Manual feeding ADR and Expo Go walkthrough](docs/adr/0003-simulated-manual-feeding.md#expo-go-walkthrough)
- Milestone 2.3 adds daily simulated schedules for bowls 1–3. The Schedule tab creates, edits, enables, disables, and deletes server-managed schedules. The server runs due feeds while the app is closed and stores outcomes for History. [Schedule decisions and configuration](docs/adr/0004-simulated-feeding-schedules.md)
- Milestone 2.4 connects the simulator to the existing detection flow. Bowls can scan individually or in sequence and restore saved simulator results. Manual and scheduled simulated feeds check the selected bowl before serving and stop on empty, unclear, or failed scans. [Integrated food detection](docs/adr/0005-integrated-simulated-food-detection.md)
- Milestone 2.5 adds simulated NTC and food-surface IR readings, thermal state and fault reporting, and a modeled surface-overheat cutoff. Home reuses the existing sample-age and freshness handling and displays simulated temperatures separately by sensor type. [Thermal monitoring and simulator profiles](docs/adr/0006-simulated-thermal-monitoring.md)
- Milestone 2.6 adds simulated wall and backup power, battery percentage and charging state, loss of the battery reading, and recovery after depletion. Home shows power monitor availability separately from the board link. [Power monitoring profiles](docs/adr/0007-simulated-power-monitoring.md)
- Milestone 2.7 consolidates simulator faults on Home. Communication, sensor, and power faults resume reporting when valid conditions return. Lift jams and overheat cutoffs require confirmed simulator recovery, and interrupted feeds keep their original outcomes. [Fault profiles and recovery](docs/adr/0008-simulated-fault-recovery.md)

## Verification and limitations

Milestone 2.7 passed 43 backend tests in the isolated Pi simulator and 26 UI tests. TypeScript and Android and iOS bundle exports passed. The fault matrix exercised controller dropout and reconnect, lift jam and confirmed homing, serving sensor loss and return, overheat cutoff and cooldown, and backup depletion and wall-power recovery. It verified saved-result retention, no automatic feed replay, and last-reported critical faults during incomplete diagnostics. [Fault verification commands](docs/adr/0008-simulated-fault-recovery.md#automated-verification)

Milestone 2.6 passed 37 backend tests in the isolated Pi simulator and 24 UI tests. TypeScript and Android and iOS bundle exports passed. The automated loopback test observed a wall outage, backup discharge and low charge, depletion with an unreachable controller, and wall recovery through charging to full. It also verified that an interrupted feed was not repeated and that scans worked again after recovery. The BMS fault test retained wall status while reporting an unavailable battery reading. [Power verification commands](docs/adr/0007-simulated-power-monitoring.md#simulator-profiles-and-verification)

Milestone 2.5 passed 33 backend tests on the isolated Pi simulator and 23 UI tests. TypeScript and Android and iOS bundle exports passed. The tests observed the warming ramp and overheat cutoff over HTTP and verified missing sensors, bad frames, stale readings, and recovery over the private PTY. The simulator refused to open the serving door after cutoff. [Thermal verification commands](docs/adr/0006-simulated-thermal-monitoring.md#simulator-profiles-and-checks)

Milestone 2.4 passed 29 backend tests on the isolated Pi simulator and 21 UI tests. TypeScript and Android and iOS bundle exports passed. Coverage includes three-bowl scans, partial positioning failures, saved-result recovery after a lost response, and empty or unclear results stopping a feed. The scheduled feed integration used the real simulator PTY and checked both a completed feed and an empty-bowl skip. [Detection verification commands](docs/adr/0005-integrated-simulated-food-detection.md#automated-verification)

Milestone 2.3 passed 25 backend tests in an isolated Pi directory and 18 UI tests. TypeScript and Android and iOS bundle exports also passed. The backend tests exercised wireless schedule CRUD, a due run through the actual simulator PTY, history after deletion, duplicate requests, database retry, restart reconciliation, and the repeated hour at the end of daylight saving time. [Schedule verification commands](docs/adr/0004-simulated-feeding-schedules.md#simulator-configuration)

Milestone 2.2 verification passed 16 UI tests, TypeScript, and Android and iOS bundle exports. Metro served both Expo Go platform manifests and launch bundles. All 21 backend tests passed in the disposable Pi directory, including loopback HTTP feeding through the private PTY, interlocks, heat failure, UART silence, missed-reply recovery, and duplicate handling. The live Pi `/status` still returned its original fields. A physical Expo Go phone was outside this verification. [Earlier telemetry verification](docs/verification/temperature-telemetry.md)

```powershell
cd UI
npm test
npx tsc --noEmit
npx expo export --platform android --platform ios
```

```bash
cd backend
python -B -m unittest -v test_fault_recovery test_power_monitoring test_thermal_monitoring test_integrated_detection test_feeding_schedules test_manual_feeding test_bowl_positioning test_simulate_telemetry test_temperature_telemetry
python -B simulate_telemetry.py --positioning faults
```

For manual testing, use the printed `PAWPLATE_UART_PORT` and set `PAWPLATE_SIM_BOWL_POSITIONING=1` in a single backend worker with a dedicated pseudo-terminal and disposable `HOME`. The simulator saves results in `results-simulator/`. Manual scans still call the configured camera and classifier. The automated suite stubs both and needs Linux pseudo-terminal support plus FastAPI and HTTPX. Physical positioning, physical UART, sensor calibration, live camera behavior, and on-device iOS and Android behavior remain unverified.

The simulator launcher uses a dedicated PTY and fixture images. It serves loopback on port 8001 by default. The [Expo Go walkthrough](docs/adr/0003-simulated-manual-feeding.md#expo-go-walkthrough) is available for a later phone check. The approved Pi verification uses a disposable `/tmp` candidate and leaves the live API on port 8000 and firmware untouched.

## Pending work

### Milestone 2.1 · Bowl positioning and identification

Agree with the firmware group on movement acceptance, independently confirmed bowl identity, homing, fault handling, and timeout and retry behavior. Then implement the hardware adapter and verify physical positioning for all three bowls. Pi deployment requires separate approval for the affected paths. [Firmware discussion checklist](docs/adr/0002-simulated-bowl-positioning.md#firmware-discussion)

### Milestone 2.2 · Manual feeding

The simulator demonstration is ready for a physical phone smoke test. Production feeding still needs a firmware command contract, safe sensor-backed interlocks, durable request tracking, and supervised bench verification.

### Milestone 2.3 · Automated feeding schedules

Manual Expo Go and physical test runs are deferred. The simulator defaults to UTC and a disposable schedule database. Pass `--timezone` and a dedicated `--schedule-db` to preserve simulator schedules across restarts. Production schedule ownership, HTTPS access, and physical execution remain open.

### Milestone 2.4 · Integrated food detection

Manual Expo Go and physical detection tests are deferred. Bench work still needs real lighting and settling measurements, camera crop calibration, classifier validation, and confirmation that the physical feeder handles empty or unclear bowls safely.

### Milestone 2.5 · Thermal monitoring

Manual and physical tests are deferred. Bench work still needs a firmware sensor and fault reporting contract, calibrated comparisons of the NTC and IR sensors, and physical validation of food temperature, accessible-surface limits, and heater cutoff behavior.

### Milestone 2.6 · Power and battery monitoring

Physical testing is deferred. Bench work still needs verification of actual BMS reporting, charge termination, wall-to-battery switchover, controller homing, regulator and protection behavior, and the specification's one-hour cooling backup target.

### Milestone 2.7 · Fault handling and recovery

Bench work still needs a firmware fault and reset contract, supervised interlock and recovery verification, and on-device validation of diagnostics. The simulator reset only changes its modeled mechanism state.

### Milestone 2.8 · Expo Go hands-on testing

Windows verified the isolated simulator API and both Expo Go manifests and bundles over the test LAN. The phone checklist remains open. [Startup commands, profile switching, and phone checklist](docs/verification/expo-go-milestone-2-8.md)

Phone feedback fixes are in the active Metro bundles. Each bowl card places Scan and Feed in a wrapping action row. Schedule uses a darker time placeholder, each tab has one screen heading, and History uses a clock icon. Home and Settings identify the simulator API and Home labels the simulated controller link separately. All 27 UI tests and TypeScript passed, and Windows fetched the updated Android and iOS Expo Go bundles. Recheck the layout on the phone, including enlarged system text. No backend or firmware changes were made for these fixes.

### Milestone 2.9 · Figma UI redesign

Home, Bowls, Schedule, History, Settings, and Diagnostics now follow the [Figma design](https://www.figma.com/design/opoOv272Yjv3MP9Xn17fxz). The original Figma icons and cat illustration are bundled locally. The five tabs remain visible, and Home and Settings open Diagnostics with a return link to the originating tab.

Home shows upcoming simulator schedules, saved bowl results, compact telemetry, and active or last-reported faults. Diagnostics displays sensor freshness, power, controller and API connectivity, and guarded simulator recovery. The UI shows saved scan times and recorded scan and feed outcomes. Current tray position and power and schedule-edit history require additional API fields. Bowls retains scan, refresh, feed, and pending-feed checks. A confirmed empty saved result disables Feed until a subsequent scan updates it. Schedule retains the existing local demo flow and simulator CRUD. The live Pi backend and firmware were untouched.

All 30 UI regression tests passed. TypeScript and Android and iOS Expo exports passed after reinstalling from the project lockfile. Local browser verification used read-only API fixtures. It exercised all six screens at a 390 px viewport, checked the five main tabs for horizontal overflow at 320 px, and verified both Diagnostics entry and return paths. The 34 bundled SVG files were checked against their source references. Expo Go phone checks and physical testing remain pending.

The 2.9 polish aligns the six page headings and simulator badges. Home’s **Next feeding** control opens Schedule. The schedule editor offers a native time picker in Expo Go and keeps direct HH:MM entry. The selected clock time is saved in the schedule’s displayed time zone, regardless of the phone’s time zone. Bowls shows feeding progress and outcomes beside the selected bowl. **Check feed result** still retrieves the original request. History separates the outcome title, time, and details, including previously saved feed messages.

Release verification passed all 30 UI regressions, TypeScript, and Android and iOS Expo exports. Read-only HTTP checks passed against the isolated simulator for status, schedules, and saved detections. Milestone 2.9 builds on the simulator backend already merged into `main` in [PR #6](https://github.com/Best-ECE498-Team/CatFeeder_UI/pull/6). On the phone, reload Expo Go, open Schedule from Home, and check that a time chosen in **Pick time** matches the saved schedule. Then try a simulator feed and compare the bowl’s outcome and the History entry. Native picker interaction and physical testing remain pending.

### Milestone 3.0 · Raspberry Pi backend source

Imported `analyze_food.py`, `camera_capture.py`, `image_processing.py`, and the interactive `test_capture_analyze.py`. All four match the Pi and both historical source backups byte for byte. Verified all five files in the pre-telemetry manifest and all seven files in the post-telemetry manifest. The candidate retains `main`'s recorder, telemetry, simulator routes, and guards. The four live production routes were inventoried read-only. The existing `raspberry_pi_ip` status field now accepts `PAWPLATE_PI_IP` from the service environment and defaults to an empty string.

The [backend setup and isolation guide](backend/README.md) records the Pi's Python dependencies, camera and cloud requirements, source-backup scope, and isolated startup steps. Source imports excluded credentials and generated data. All 30 UI regressions and TypeScript passed. All backend Python files parsed, and Git ignore checks covered the private environment, virtual environment, camera images, results, and SQLite state. An isolated Windows FastAPI smoke test used a serial-module stub that fails on use. It verified the four production routes, configured display address, empty and populated results, and invalid scan request handling. The imported Pillow pipeline processed a generated fixture, and the classifier refused to run without a key.

Pi-native production startup passed on `127.0.0.1:8002` from a disposable `/tmp/pawplate-milestone-3-0.*` directory and separate home. All eight staged files matched their transfer hashes and the Pi virtual environment matched the declared versions. The candidate matched the live API's four routes and status keys, returned 404 for a fresh home, rejected an invalid scan with 422, and returned a synthetic saved result. Port 8002 was closed and the temporary directory removed after the test. The original listeners on ports 8000 and 8001 were unchanged and the live API still responded. Physical camera, UART, and cloud classification remain outside this verification.

### Milestone 3.1 · Live Pi backend deployment

Checkpointed milestone 3.0 locally as `2c41019`. With explicit approval, deployed that revision's `app.py`, `temperature_telemetry.py`, and `bowl_positioning.py` to `~/PawPlate/backend`. The existing camera, image processing, and classifier modules already matched the checkpoint. The deploy restarted the existing Uvicorn command with the original venv, working directory, and bind on port 8000. It kept the previous display address through `PAWPLATE_PI_IP`. The original process was launched from a shell. Its replacement runs detached, and no boot service was configured.

Both historical backups were reverified before deployment. The new source rollback backup is `~/PawPlate-backups/backend-deployment-3.1.a8aqx2fz`. Its five source hashes were checked before restart. The backup also contains the replacement process's `startup.log`. Rollback would restore the original `app.py` and `temperature_telemetry.py`, remove the newly added `bowl_positioning.py`, and relaunch the previous Uvicorn command. Rollback was unnecessary.

Verified identical OpenAPI operations, root and status responses apart from the timestamp, and the full existing saved-detection response. An invalid bowl request returned 422 before reaching the camera. The credentials and venv configuration files and latest result kept their hashes. The results and venv directories and the simulator listener stayed in place. Windows confirmed port 8000 and the simulator API were reachable after the deployment SSH session closed. No firmware or boot configuration changed. A physical capture, UART exchange, and cloud classification were outside this deployment check.

Live Expo Go connectivity passed. Windows verified that the Android and iOS bundles served by Metro on port 8082 use the production Pi API on port 8000. Production `GET /status` and `GET /latest-detection` passed. The separate simulator Metro session on port 8081 still serves Android and iOS bundles configured for the isolated simulator on port 8001. All 30 UI tests and TypeScript passed on the deployment branch. Verification used read-only requests and exercised no physical actuators.

### Other pending work

1. Confirm the actual Pi UART device and service configuration, the matching STM32 firmware, and sensor validity. Then compare a phone reading with the STM32 diagnostic value and verify board-disconnect behavior while the Pi and camera remain available. [Telemetry plan](docs/plans/temperature-telemetry.md)
2. Resolve responsibility for Supabase synchronization and real scheduled feeding before implementing those flows. [PawPlate milestones](docs/plans/pawplate-milestones.md)
