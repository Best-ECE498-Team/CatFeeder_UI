# PawPlate handoff

Milestone 4 UI checked December 25, 2026. The repository and deployment inventory below dates from December 20.

The [PawPlate milestone roadmap](docs/plans/PawPlate_Milestone_Roadmap.md) is authoritative for milestone numbering, sequence, and progress. The [technical task and acceptance criteria plan](docs/plans/pawplate-milestones.md) retains the implementation tasks and verification criteria.

## Hybrid AI backend · December 25, 2026

The local branch `20261225-Hybrid_AI_Backend` starts at `8a5edc5`. [ADR 0015](docs/adr/0015-local-first-classification.md) and the [integration guide](backend/AI_INTEGRATION.md) describe this unnumbered research change. No UI, Supabase, firmware or live Pi changes were made. AI-facing UI stays in Phase 4.

- Compared the handoff, source, tests and MIT license with [PawPlate_AI at 2525171](https://github.com/Best-ECE498-Team/PawPlate_AI/tree/252517101bf2be2d630c8934b89347b8bc547b48). Verified the private ZIP and staged graph, heads, manifest and Apple license. The model remains outside Git and restricted to research.
- Explicitly select `shadow` for isolated staging. An unset mode retains legacy cloud behavior. New AI modes load the classifier once, preserve the scan lock and latest detection contract, and fail closed on readiness errors. Shadow guesses cannot permit feeding. Hybrid uploads require separate server policy and budgets.
- Windows CPython 3.13.17 passed 26 inference, route, mocked cloud, simulator sync, command and notification tests with zero skips. Another 20 selected regressions passed with a test-only Linux terminal stub and Windows time-zone data. A synthetic route check exercised the mock HTTP transport, latest-record readback and timeout. Dependency checks passed. No paid requests were made.
- **No live deployment approval.** The user approved temporary isolated Pi verification and cleanup only. Any further staging or deployment needs fresh scope approval. The deployment inventory below is historical.

### Isolated Raspberry Pi verification · December 25, 2026

On a Raspberry Pi 4 Model B Rev 1.4, Linux ARM64 6.18.34 and CPython 3.13.5, the approved test ran in a private directory under `/tmp`. The temporary environment used offline ARM64 wheels, a scratch home, no credentials, no dotenv and a network namespace with only loopback. Simulator HTTP used port 18765 and simulated serial devices. The host had no listener on the historically documented port 8000 at preflight. No attempt was made to start, stop, deploy to or change the live backend.

The 44-file candidate matched the Windows workspace. SHA-256 of the sorted `sha256sum` listing was `38e9bbd7c016b938c4dca87db67619f373145422b572574520a655c59b756dda` for the backend Python sources, requirements, inference source, pins and MIT license. Linux initially preserved the ZIP's Windows backslashes. The offline [release verifier](backend/verify_ai_release.py) now normalizes member names after verifying the archive hash. Windows and Linux both passed the release check. Pi `pip check` passed.

| Verification on Pi | Result |
| --- | --- |
| All 13 Linux modules in [AGENTS.md](AGENTS.md), including `test_simulator_offline`, via `python -B -m unittest -bv` from the staged backend | 54 passed in 181.374 s, zero skips. Covered PTY movement, feed interlocks, schedules, thermal and power faults, local cloud stand-in, lost replies, restart and deduplication. |
| `python -B -m unittest -bv test_pawplate_inference test_ai_detection test_ai_fallback` with `PAWPLATE_S0_TEST_BUNDLE` set to the verified directory | 16 passed in 9.238 s, zero skips. Included real CPU inference, neutral shadow results, readiness failures, latest-record preservation, scan contention, image metadata removal, consent, expiry, budgets, rate limits, concurrent reservations, duplicates, malformed replies, offline, timeout and overage shutdown. |

#### Classification and thermal replay

The private PawPlate Web Benchmark v1 manifest matched SHA-256 `542236dd1b4b816aecb400e3da04727d00557c20ae85db0ab59fdf1f5fb75b1e`. All 80 image hashes matched, with 20 images per class. This reuses the earlier model-selection pilot. The scores cannot establish independent camera accuracy.

The isolated in-process FastAPI client substituted an image path for camera capture. Each `POST /detect-food` still performed JPEG processing, the `center-v1` quality check, MobileCLIP-S0 FP32 Tip inference and result persistence. The test explicitly exercised `local_only` using the illustrative 0.02/0.04 bands in a disposable process. These are **uncommissioned** values. No feeding or actuator was enabled. Timing excludes camera exposure, tray movement, network transit and UI work.

**Continuous load stopped during pass two.** The first pass returned 73 correct labels and seven abstentions in 80 scans. Warm single-scan median and p95 were 579 and 805 ms. The SoC started at 63.8 °C and reached 78.4 °C, crossing the test harness's conservative 78 °C stop. At that sample process RSS was 241.6 MiB and system swap use was zero. The [Pi firmware status](https://www.raspberrypi.com/documentation/computers/os.html#get_throttled) already reported `0x80000` before testing and showed the same value at the stop. That bit records a previous soft temperature limit event. No current throttle bit was set at the stop. This run does not establish sustained thermal headroom.

**Paced API replay passed.** Run one first request and five warmups, then two round-robin passes across the four labels. Cycle bowl IDs 1–3. Between groups of three, pause if the sampled SoC temperature reaches 72 °C until it falls to 68 °C or below. These are test-only pauses. The application has no such pacing change. Readings include the server and in-process test client. Each image produced the same outcome in both passes.

| Pilot class | Correct accepted / 20 | Incorrect accepted | Unclear |
| --- | ---: | ---: | ---: |
| Empty | 19 | 0 | 1 |
| Milk | 15 | 0 | 5 |
| Pâté | 19 | 0 | 1 |
| Stew | 20 | 0 | 0 |

Per pass, 73/80 (91.25%) were correct counting abstentions as misses. All 73 accepted labels were correct on this pilot. Six low margins (7.5%) qualified for fallback consideration and one capture failed quality screening. The local-only run made zero cloud calls. Black, gray and white synthetic frames all abstained. Of the 79 usable processed images, 76 had a correct top label before the margin gate.

| Paced replay timing | Median | Nearest-rank p95 | Max |
| --- | ---: | ---: | ---: |
| 160 warm API scans | 584 ms | 807 ms | 900 ms |
| 53 groups of three consecutive API scans | 1.830 s | 2.255 s | 2.293 s |

The timing table excludes cooldowns. The 160 scans took 271.88 s including pauses. Imports took 5.77 s, lifespan startup 0.755 s and the first route call 761 ms. RSS was 161.3 MiB ready and 241.6/241.7 MiB after the two passes. A three-request replay cannot establish physical three-bowl p95.

**Direct model cross-check.** On the original 80 files without API preprocessing or abstention, the CPU classifier matched 80/80 archived top labels and got 77/80 correct (96.25%). Two milk images were called pâté and one empty. Direct file-to-decision median/p95 were 522/615 ms. These raw predictions are separate from the gated API outcomes above.

**Resource envelope.** The continuous run saved 144 scans including startup and warmups before the thermal stop. The complete paced workload (API, three blank images and direct replay) ran 420.18 s with 43 cooldowns. Across 835 samples at approximately 0.5 s intervals, the SoC peaked at 74.5 °C and all status readings were `0x80000`. Peak process RSS was 274.9 MiB, minimum system memory available was 2,664 MiB and swap use stayed at zero. The paced result does not clear the continuous-load limitation.

**Hybrid route replay passed.** Reused a genuinely low-margin pilot image through the API with outbound HTTP intercepted. Missing policy and mismatched image permission made zero requests. A simulated disconnection and slow reply both saved `unclear` and kept their full reservations. The three-second fallback timeout produced a 3.54 s total scan. A valid synthetic reply reconciled the reserve to the mocked usage. The detection IDs matched the ledger and latest record. No real cloud request, charge, Supabase write or delayed upload occurred.

**Cleanup and open gates.** The approved temporary Pi directory and the local private transfer archive were removed. Host listening ports matched preflight, including the absence of port 8000. The live backend was left untouched. Before activation, confirm reference-data rights, validate the actual enclosure under sustained load and test coexistence with the deployed service. Obtain separate hardware approval for camera framing, frozen calibration bands, an independent holdout with ambiguous images, physical timing and real feed interlocks. Paid provider behavior and production consent, prices and caps remain unverified. Keep live activation on hold.

## Repositories and deployment

| Component | Location | Current state |
| --- | --- | --- |
| Expo app and Pi backend source | `E:\git\CatFeeder_UI`, app in `UI/` | Local and remote `main` are at `42461f4` with simulator PR #6, UI PR #7, and backend deployment PR #8 merged. The Supabase integration branch starts at this revision. |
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

All 30 UI regression tests passed. TypeScript and Android and iOS Expo exports passed after reinstalling from the project lockfile. Local browser verification used read-only API fixtures. It exercised all six screens at a 390 px viewport, checked the five main tabs for horizontal overflow at 320 px, and verified both Diagnostics entry and return paths. The 34 bundled SVG files were checked against their source references. The full simulator phone checklist and physical testing remain pending.

The 2.9 polish aligns the six page headings and simulator badges. Home’s **Next feeding** control opens Schedule. The schedule editor offers a native time picker in Expo Go and keeps direct HH:MM entry. The selected clock time is saved in the schedule’s displayed time zone, regardless of the phone’s time zone. Bowls shows feeding progress and outcomes beside the selected bowl. **Check feed result** still retrieves the original request. History separates the outcome title, time, and details, including previously saved feed messages.

Release verification passed all 30 UI regressions, TypeScript, and Android and iOS Expo exports. Read-only HTTP checks passed against the isolated simulator for status, schedules, and saved detections. Milestone 2.9 builds on the simulator backend already merged into `main` in [PR #6](https://github.com/Best-ECE498-Team/CatFeeder_UI/pull/6). On the phone, reload Expo Go, open Schedule from Home, and check that a time chosen in **Pick time** matches the saved schedule. Then try a simulator feed and compare the bowl’s outcome and the History entry. Native picker interaction and physical testing remain pending.

### Backend preparation A · Raspberry Pi backend source

Imported `analyze_food.py`, `camera_capture.py`, `image_processing.py`, and the interactive `test_capture_analyze.py`. All four match the Pi and both historical source backups byte for byte. Verified all five files in the pre-telemetry manifest and all seven files in the post-telemetry manifest. The candidate retains `main`'s recorder, telemetry, simulator routes, and guards. The four live production routes were inventoried read-only. The existing `raspberry_pi_ip` status field now accepts `PAWPLATE_PI_IP` from the service environment and defaults to an empty string.

The [backend setup and isolation guide](backend/README.md) records the Pi's Python dependencies, camera and cloud requirements, source-backup scope, and isolated startup steps. Source imports excluded credentials and generated data. All 30 UI regressions and TypeScript passed. All backend Python files parsed, and Git ignore checks covered the private environment, virtual environment, camera images, results, and SQLite state. An isolated Windows FastAPI smoke test used a serial-module stub that fails on use. It verified the four production routes, configured display address, empty and populated results, and invalid scan request handling. The imported Pillow pipeline processed a generated fixture, and the classifier refused to run without a key.

Pi-native production startup passed on `127.0.0.1:8002` from a disposable `/tmp/pawplate-milestone-3-0.*` directory and separate home. All eight staged files matched their transfer hashes and the Pi virtual environment matched the declared versions. The candidate matched the live API's four routes and status keys, returned 404 for a fresh home, rejected an invalid scan with 422, and returned a synthetic saved result. Port 8002 was closed and the temporary directory removed after the test. The original listeners on ports 8000 and 8001 were unchanged and the live API still responded. Physical camera, UART, and cloud classification remain outside this verification.

### Backend preparation B · Live Pi backend deployment

Checkpointed backend preparation A as `2c41019`. With explicit approval, deployed that revision's `app.py`, `temperature_telemetry.py`, and `bowl_positioning.py` to `~/PawPlate/backend`. The existing camera, image processing, and classifier modules already matched the checkpoint. The deploy restarted the existing Uvicorn command with the original venv, working directory, and bind on port 8000. It kept the previous display address through `PAWPLATE_PI_IP`. The original process was launched from a shell. Its replacement runs detached, and no boot service was configured. Earlier CLI work called preparations A and B 3.0 and 3.1. The authoritative roadmap reserves those milestone numbers for database integration and telemetry synchronization. [Deployment PR #8](https://github.com/Best-ECE498-Team/CatFeeder_UI/pull/8)

Both historical backups were reverified before deployment. The new source rollback backup is `~/PawPlate-backups/backend-deployment-3.1.a8aqx2fz`. Its five source hashes were checked before restart. The backup also contains the replacement process's `startup.log`. Rollback would restore the original `app.py` and `temperature_telemetry.py`, remove the newly added `bowl_positioning.py`, and relaunch the previous Uvicorn command. Rollback was unnecessary.

Verified identical OpenAPI operations, root and status responses apart from the timestamp, and the full existing saved-detection response. An invalid bowl request returned 422 before reaching the camera. The credentials and venv configuration files and latest result kept their hashes. The results and venv directories and the simulator listener stayed in place. Windows confirmed port 8000 and the simulator API were reachable after the deployment SSH session closed. No firmware or boot configuration changed. A physical capture, UART exchange, and cloud classification were outside this deployment check.

Live Expo Go connectivity passed. Windows verified that the Android and iOS bundles served by Metro on port 8082 use the production Pi API on port 8000. Production `GET /status` and `GET /latest-detection` passed. The separate simulator Metro session on port 8081 still serves Android and iOS bundles configured for the isolated simulator on port 8001. All 30 UI tests and TypeScript passed on the deployment branch. Verification used read-only requests and exercised no physical actuators.

### Phase 3 · Supabase integration

Milestone 3.0 authentication and database integration is implemented on `20261220-Supabase_Integration` against Group 53’s existing project `drliomxpvhebeixybzxf`. The November 15–17 Codex rolls were unavailable locally. The branch `20261115-Supabase_Authentication_Backend` and the original Expo authentication source did not turn up in the available local Git history, session index, or artifacts. The live migration history contains the original `20261117013751_pawplate_auth_backend_foundation` SQL in `supabase_migrations.schema_migrations.statements`. [Integration decision and setup](docs/adr/0009-supabase-feeder-accounts.md)

On December 20 the project API reported `ACTIVE_HEALTHY`, the issues service reported hibernation, and MCP returned PostgreSQL `28P01` for `postgres`. The signed-in Dashboard SQL Editor then ran `select 1` and the catalog queries successfully. MCP subsequently passed the same probe and listed migration history. The failure’s cause was unconfirmed. [Group 53 SQL Editor](https://supabase.com/dashboard/project/drliomxpvhebeixybzxf/sql/new)

Live catalog queries confirmed RLS on all six public tables and no anonymous CRUD privileges on them. `feeders.owner_id` references `auth.users.id`, and the policies use `auth.uid()` to limit access to the owner's feeder, bowls, schedules, detections, and events. Profiles are self-scoped. Schedule insert and update check ownership of the target feeder, and a composite foreign key ties each schedule to a bowl on that feeder. Authenticated users can update only the feeder name on `feeders`, and can read bowls, detections, and events through their owner policies.

Settings now supports email/password sign-in, native session storage, sign-out, and reads of owned feeders and recent cloud activity. The live two-account check used the app’s Supabase client and two disposable Auth users. It verified owner reads and disabled schedule writes, denial of the second account’s reads and schedule writes, session restoration, and access loss after sign-out. Cleanup confirmed zero remaining test users, profiles, feeders, bowls, events, and schedules. The UI suite, TypeScript, and configured Android and iOS exports passed. The phone sign-in and relaunch walkthrough remains open. Milestone 3.1 telemetry synchronization is tracked separately. [T04–T06 and AC-03](docs/plans/pawplate-milestones.md#t04-agree-on-supabase-and-schedule-ownership)

### Milestone 3.1 · Simulator telemetry synchronization

The isolated simulator publishes status and saved food detections to Group 53’s existing Supabase database. It uses a development feeder with three assigned bowls. Home shows the synced status, Bowls shows the latest cloud result per bowl, and History matches local and cloud scans by source detection ID. Database writes run in the simulator background worker. [Setup and verification](docs/adr/0010-simulator-cloud-telemetry.md)

The approved Pi tests staged a disposable copy under `/tmp/pawplate-m31.*`. The 46-test Linux suite passed on port 18311. The live test on port 18312 verified a scan saved during an interrupted upload, one matching detection and History event after reconnect, and a status update under the same row ID. A second signed-in owner session saw the same activity. The non-owner account saw no telemetry for that feeder. Both temporary directories were removed. The suite confirmed the existing listeners on ports 8000 and 8001. A final SSH check after the live test was blocked by failure to resolve `PawPlate.local`.

The disposable feeder and its records were removed. A Pi DNS failure interrupted Auth account cleanup, which was completed separately against the two exact test users. A fresh Dashboard reload confirmed deletion of the temporary key and showed both existing default keys. The immediate gateway probe still returned HTTP 200. The local key file was removed, so gateway rejection was unverified. All 31 UI tests, TypeScript, and Android and iOS Expo exports passed. On-device verification remains open. No database migration was needed.

### Milestone 3.2 · Simulator remote commands

The signed-in feeder owner can request a remote feed from Bowls and create, edit, enable, disable, or delete a remote schedule from Schedule. The applied Supabase migration adds an owner-scoped request ledger and a service-only claim function. The simulator opts in with `PAWPLATE_SIM_REMOTE_COMMANDS=1` and reuses the existing food checks and feeding interlocks. Existing schedules retain their previous behavior. [Remote command design and setup](docs/adr/0011-simulator-remote-commands.md)

The live Pi test against Group 53 completed one manual feed after concurrent submissions and one scheduled feed. Restart and retry produced no third feed. The second account could neither submit nor read the owner’s requests or edit the schedule. Live SQL assertions also verified rejection for non-development feeders and no replay after a lost claim. The 49-test Linux suite, 32 UI tests, TypeScript, Android and iOS Expo exports, and `git diff --check` passed. The original Pi services were still listening after the live test. The disposable accounts, feeder data, and staging directories were removed. The Dashboard confirmed deletion of the temporary key and retained both existing default keys. The Data API rejection probe remained inconclusive during the verification window. The ignored local key file was removed. On-device and physical feeder verification remain open.

### Milestone 3.3 · Simulator offline synchronization

Start the simulator with `--state-dir` to retain scan files, cloud delivery receipts, and feeding outcomes across restarts. On reconnect the worker repeats unacknowledged writes with their original IDs. It can report a locally confirmed outcome after restart without initiating a feed. Existing command expiry and the no-replay rule remain in effect. [Setup and recovery design](docs/adr/0012-simulator-offline-sync.md)

The approved isolated Pi suite passed all 51 backend tests on a separate loopback port. The outage test retained two scan files and one confirmed feed outcome, restarted while the endpoint was offline, simulated lost replies after cloud commits, and verified one row per detection and event plus one confirmed outcome. A further restart sent no acknowledged records again and started no feed. The endpoint was a local Data API stand-in. Existing Group 53 role grants were checked read-only. All 32 UI tests, TypeScript, Android and iOS exports, and `git diff --check` passed.

### Milestone 3.4 · Feeder authorization and credential handling

The live Group 53 database passed rollback-only checks for anonymous access, owner and non-owner reads, schedule writes, worker-only claims, and ownership transfer. After transfer, the former owner's pending request expired and the former owner's schedule stayed ineligible. No fixture accounts remained. Expo now rejects a server key or an untrusted project URL before bundling, and the cloud-backed simulator launcher requires a loopback bind. Configured Android and iOS bundles and the available source history had no matching privileged credential patterns. [Security design and verification](docs/adr/0013-feeder-authorization.md)

The dependency audits now report zero findings for the candidate npm and Python trees. The updated Pillow 13.0.0 pin passed the normal image pipeline smoke test. All 52 isolated Pi backend tests, 33 UI tests, TypeScript, Android and iOS exports, and git diff checks passed. The isolated Pi test files were removed and the original listeners remained available.

The running Pi virtual environment still contains Pillow 12.3.0. Its upgrade requires a separate deployment. Supabase leaked-password protection remains unavailable on the project's Free plan. On-device verification remains open.

### Milestone 3.5 · Remote end-to-end testing

The isolated Pi simulator and live Group 53 project passed two-account sign-in and feeder isolation, status and detection delivery, concurrent manual requests with the same ID, and schedule creation, editing, execution, disabling, and deletion. The simulator lost cloud connectivity after accepting a manual request, stored the result and an offline scan, and restarted with both records intact. Reconnection delivered one outcome and one detection with its matching history entry despite dropped responses after cloud commits. Retrying the manual request and restarting after the scheduled feed did not produce additional feeds. Live SQL rollback checks also passed for ownership transfer and expiry.

All 52 Linux backend tests, 33 UI tests, TypeScript, and Android and iOS exports passed. Bundle inspection found no privileged credential patterns. Both disposable Pi directories were removed, both existing Pi listeners were still available, and a database query confirmed zero fixture rows. The [Expo Go manual checklist](docs/verification/expo-go-milestone-3-5.md) covers Android and iOS. The iPhone 16 results are recorded below.

The dedicated test key was deleted from the Supabase Dashboard. Its absence was confirmed after reload, and both default keys remained listed. The Data API still returned HTTP 200 for a worker-only RPC scoped to the deleted test feeder. Repeated Data API reads also returned HTTP 200 during the post-deletion check, so gateway enforcement of the revocation remains unverified. The ignored local credential file was removed. [Supabase API key removal](https://supabase.com/docs/guides/security/rotate-leaked-api-keys)

On iPhone 16 with Expo Go, the owner signed in and saw the simulator status card. Supabase recorded one completed manual feed and one completed scheduled feed. The user confirmed Wi-Fi loss and recovery and reported that the non-owner account showed no cloud feeder data or controls. During the phone session, the isolated simulator retained a Bowl 3 scan across an offline restart and delivered one scan and one matching history entry after reconnection. A database check found no remaining remote schedule for the test feeder. The user confirmed on iPhone that the recovered Bowl 3 result was unchanged after restarting Expo Go. The test simulator and scratch directory were removed, and Supabase reported zero remaining test accounts or fixture rows. A refreshed Dashboard confirmed deletion of this phone test's dedicated key and showed both default keys still listed. Data API rejection of this deleted key was not tested.

### Phase 4 app completion candidate

Continue on local branch `20261222-Milestone_4_UI_Completion` from `cbb27da` (the merged Phase 3 baseline). The user's updated roadmap remains in place. The [technical acceptance plan](docs/plans/pawplate-milestones.md#phase-4-acceptance-checks) maps each milestone to its checks. The [Phase 4 checklist](docs/verification/phase4-app-completion.md) records the 15 frames and the deferred device tests.

| Milestone | Implemented and checked locally | Remaining acceptance evidence |
| --- | --- | --- |
| 4.0 | Cloud sign-in gate and authorized feeder chooser, secure session restoration, account-scoped saved selection, and selected-feeder dashboard. Focused tests cover scoped reads, telemetry parsing, and timezone-aware next feeding. | Device sign-in, relaunch, and switching; a source that reports current bowl position. |
| 4.1 | Cloud bowl cards show contents, confidence, unclear results, scan times, pending requests, and outcomes. Local and remote simulated feeds require confirmation. Existing retry identity and feeder interlocks remain in place. | Check confirmation, pending outcomes, and layout on a supported phone. |
| 4.2 | Cloud and local modes retain their own scheduling paths. The cloud editor adds a native time picker, feeder time zone, save feedback, and refresh. Local schedule CRUD and timezone regression checks passed. | Design parity of the schedule screens and device-level picker verification. |
| 4.3 | Scoped 30-day cloud activity with time and category filters. New local SQL migration records schedule changes and observed fault transitions. The SQL fixture verified one event per transition and no duplicate change for a no-op save. | Apply and test the migration on an approved isolated Supabase instance. |
| 4.4 | Per-feeder, per-installation notification preferences, registration, and server dispatcher. SQL checks covered RLS, preference filtering, and one-time claims. Backend checks used mocked Expo responses. | An EAS project and supported native development build, approved database migration and worker configuration, and actual device delivery. |
| 4.5 | Text and icons indicate status. Shared controls retain 44-point touch targets. Automated checks verify foreground contrast against theme surfaces. | VoiceOver and TalkBack traversal, large text, and device layout. |
| 4.6 | Explicit cloud and direct development modes, last-reported readings, and cloud retry. Direct API configuration uses `EXPO_PUBLIC_PI_API_URL` and the Settings connection test. Freshness tests cover expired, failed, invalid, and future timestamps. | Phone and simulator outage integration on this branch. The local API endpoint is configured at startup rather than edited on the phone. |
| 4.7 | Cloud diagnostics reads selected-feeder telemetry. Direct simulator diagnostics retain guarded recovery. The new tabs preserve the five main destinations. | Full device layout comparison and remaining Figma context. |

The School connector can read the file and returned metadata for all 15 frames. It returned design context and screenshots for Choose feeder, Home, History, Settings, Feed confirmation, and Feed request pending before returning its Starter-plan read limit for the other nine. The checklist records the exact frame links and access level. This is not complete visual verification.

Final candidate checks passed: 38 UI tests, TypeScript, Android and iOS Expo exports, and 10 portable Python cloud, command, and push-worker tests. The local SQL runner is available under the ignored `UI/.expo/phase4-sql-check/` directory. The Linux-only PTY suite and rendered mobile comparison were not rerun in this session.

Activity and notification migrations are local files. The notification migration now limits feeding outcomes to devices belonging to the request's account while it still owns the feeder. A regression reproduced a former owner's expired request queuing a notification for the new owner before the fix.

On December 23, verification again passed all 38 UI tests, TypeScript, Android and iOS Expo exports, and 10 portable Python tests. A local PGlite fixture applied the checked-in Phase 3 command migration followed by both Phase 4 migrations and passed `simulator_remote_commands.sql`, `feeder_authorization.sql`, and `phase4_activity_notifications.sql`. The base tables and policies in that fixture are modeled locally. The Linux PTY suite could not run on this Windows host because no WSL distribution is installed. The Figma screenshot retry still reached the School account's Starter-plan limit.

Use [ADR 0014](docs/adr/0014-phase4-connection-activity-push.md) for the worker contract and the [Phase 4 checklist](docs/verification/phase4-app-completion.md) for the pending iOS and Android walkthrough. Hosted migration verification, push delivery, and full visual and accessibility acceptance remain open. No hosted migrations, Pi deployment, or Git push were performed. The earlier app dependency audit reported the same 12 high findings on the main lockfile and the candidate through the existing Expo dependency chain.

The next local checkpoint adds screen-level regressions for 4.0, 4.1, 4.2, 4.3, and 4.6. Cloud Home displays the serving food temperature when available, uses the heater or cooling NTC readings when corresponding IR readings are unavailable, and identifies a stale feeder snapshot separately from a failed cloud read. The regression verifies recovery and immediate removal of old readings on feeder switch. Other new checks cover feed confirmation and pending status, cloud schedule creation, disabling and deletion with the selected wall-clock time, plus History filters and duplicate scan suppression. All 42 UI tests, TypeScript, both mobile Expo exports, 10 portable Python tests, and all three SQL suites passed. The new screen tests use mocked responses. Device and hosted acceptance still follow the checklist above.

### Milestone 4 Figma and app refinement

Preserved the 15 editable frames on [Milestone 4 · Original designs](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=17-2) before editing the [working Cloud UI page](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=9-2). The School Starter MCP quota blocked file reads and edits. The signed-in Figma editor was used to review the original canvas, apply scoped text changes on the working page, and inspect all 15 frames together after editing. The changes retain the existing artwork, layouts, and five-tab navigation.

| Figma frames | Implemented app refinement |
| --- | --- |
| 01 Sign in, 02 Choose feeder, 10 No assigned feeder | PawPlate mascot panel, account creation guidance, a visible radio selection, and a dedicated empty state with **Check again** and feeder assignment instructions. |
| 03 Home, 09 Offline dashboard | Clearer bowl results heading, aligned numeric readings, and distinct wording for stale feeder data and a failed cloud request. |
| 04 Bowls, 11 Feed confirmation, 15 Feed request pending | Local scanning guidance, native feed confirmation, and a dedicated card for pending requests and outcomes. The original request ID and offline feed guards remain in use. |
| 05 Schedule, 12 Edit schedule | Daily schedule heading, a distinct editor, accessible bowl selection, a native enable switch, and a clear save action. The time picker still preserves the feeder's wall-clock time. |
| 06 History | Explicit date ranges and separate historical event and present connection wording in the designs. Feeder scoping and duplicate scan suppression remain in use. |
| 07 Settings, 13 Notification preferences, 14 Local development mode | Grouped settings navigation, a visible return action from notifications, and a labeled direct API address. The original Expo push capability checks and test connection remain in use. |
| 08 Hardware diagnostics | Cloud diagnostics show the heater and both cooling NTC readings with freshness labels. Local recovery remains guarded. |

Local verification covered account and feeder entry, feed confirmation and duplicate-request prevention, local and remote schedule editing, History filters and isolation, stale snapshot recovery, and diagnostics safeguards. All 45 UI tests, TypeScript, both mobile Expo exports, 10 portable Python tests, and all three local SQL suites passed. The [Phase 4 checklist](docs/verification/phase4-app-completion.md) still governs native phone acceptance. This Windows environment had no available mobile simulator for rendered comparison, motion recording, large text, dark appearance, or platform back gestures. Live push delivery, Linux PTY verification, and the complete on-device walkthrough remain open. No deployment, Git push, or merge was performed.

### Dashboard redesign follow-up

Simplified [Home](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=9-94) and the [Offline dashboard](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=10-4) on the editable Figma page. The next-feeding card, connection warning, and retry action take priority. The default dashboards show a bowl summary and links to Bowls and Hardware Diagnostics. Cloud readings are collapsed until requested, with last-reported time and status retained when offline. The direct development dashboard follows the same hierarchy and uses Diagnostics for detailed readings.

All 45 UI tests, TypeScript, Android and iOS Expo exports, and `git diff --check` passed. The dashboard regression verified the collapsed default, readable stale values on expansion, visible retry when collapsed, recovery, and feeder isolation. Native layout and motion remain unverified. The subsequent Figma MCP pass restored `Bowl 3` in Edit Schedule at layer `10:389`.

### PanelUI migration and Figma pass

Refined all 15 working Figma frames through Figma MCP and inspected the rendered overview. The pass kept both dashboard variants focused on feeding and connection status, clarified account and feeder entry, and aligned scheduling, notifications, and Local mode with the app’s available actions. The original frames are preserved on their separate page. [Working designs](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=9-2), [Original designs](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=17-2)

The Expo app now uses PanelUI Native 1.11.1 and Uniwind 1.14.1 on Expo SDK 58 and React Native 0.88.1. The root provider and Metro integration were verified on Android and iOS before the screen migration. `UI/global.css` and `UI/components/feederDesign.tsx` carry the shared light and dark PawPlate palette. PanelUI cards, buttons, and inputs are used throughout the UI. Button press feedback respects reduced motion, and the intro is skipped when the system requests reduced motion. The tab routes, Supabase integration, feeder scoping, native feed confirmation, scheduling controls, and safety gates are preserved. Restart Metro when picking up the new configuration in an existing development session.

All 46 UI tests, TypeScript, both mobile Expo exports, 10 portable Python tests, and three local SQL suites passed. The automated checks cover account and feeder entry, offline recovery, selected-feeder isolation, feed confirmation and retry, scan and schedule paths, History, Diagnostics, notification navigation and gating, and contrast in both themes. The mobile export bundle is about 5.7 MB per platform with the new dependencies. No deployment, Git push, or merge was performed.

`npm audit` reported two high and four moderate findings in the SVG selector dependency chain. Its suggested `react-native-svg` downgrade to 10.0.0 is incompatible with Expo SDK 58 and PanelUI. The Expo-matched version 15.16.0 remains installed.

Native phone acceptance remains open in the [Phase 4 checklist](docs/verification/phase4-app-completion.md). It includes the rendered screen walkthrough, large text, assistive technology, motion and back gestures, live push delivery, and the Linux PTY checks.

The top-right appearance switch is shared by the screen headings, including sign-in, feeder selection, and Notifications. PawPlate follows the device appearance until the first manual selection, then saves the choice on the device and applies it to PanelUI, navigation, and the native appearance together.

### Milestone 4 · Grass themes and feeder overview

The current design uses a local library of 76 main components with Grass light and dark modes, semantic colors, radii and theme-dependent glyphs. Figma MCP rendered the eight core screens and seven supporting states in both appearances. The overview review caught a clipped Retry label and an incorrect dark-mode glyph. Both fixes were checked in the rendered designs before Expo implementation. The separate original-design page is preserved. [Component library](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=44-16) · [Light core](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=9-3) · [Light states](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=10-2) · [Dark core](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=47-4362) · [Dark states](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=47-6253)

Restart Metro for the new Uniwind registrations. The system-adaptive palette follows the Grass shape and color overrides until a user selects an appearance. PanelUITheme then applies `grass` or `grass-dark` with the existing saved light/dark preference. The app uses the installed PanelUI Native 1.11.1 controls. [Theming](https://panelui.dev/docs/customization/theming) · [Kpi](https://panelui.dev/docs/components/kpi) · [Badge](https://panelui.dev/docs/components/badge) · [BottomSheet](https://panelui.dev/docs/components/bottom-sheet)

The original next-feeding card sits above an always-visible status group and three bowl summaries. This supersedes the earlier expandable readings. Detailed temperatures and recovery remain in Diagnostics. Operation is inferred from available scan, request and local activity signals. The app marks missing readings unavailable and ages power and thermal samples independently of cloud connectivity. Secondary screens share compact feeder selection and status. History groups activity by date.

Confirmation, request status and schedule editing use scrollable sheets. Confirmation checks the current bowl and cloud report again before submission. Closing the status sheet keeps the same pending request ID. Restoring a request during stale connectivity uses a lookup without resubmitting. The native time pickers and switches remain available in the schedule editors.

Local checks passed for 48 UI regressions, TypeScript, Android and iOS Expo exports, 10 portable Python tests in the existing local virtual environment, and three local PGlite suites. Tests use mocked native controls and isolated data. The Appllama simulator loop remains open because this host lacks an Android emulator and iOS Simulator. Check light and dark layouts, large text, screen-reader focus, sheet drags, back navigation, keyboard avoidance, and motion on a device. Live Pi, push delivery, and Linux PTY verification remain open. No deployment, push, or merge was performed.

### Home feeder status update

Figma [light Home](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=9-94) and [dark Home](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=47-4462) use the same 354 × 231 dashboard component. Both retain their original next-feeding card. The component description records the motion and freshness rules.

Local and cloud Home share `UI/components/FeederOverview.tsx`. PanelUI Kpi and Progress use PawPlate colours and named icons from `lucide-react-native`. Feeding, scanning, charging and cooling icons pulse while active and focused, unless Reduce Motion is enabled. Low backup power uses the existing 20% threshold. Stale percentages keep their label and lose the meter. Install the updated UI lockfile before starting Metro on another machine.

All 50 UI tests, TypeScript and both native Expo exports passed. The reported Metro failure did not reproduce locally. Expo Go development bundle requests returned HTTP 200 for iOS and Android before and after the import change. Tests now load Lucide's real exports and guard against icon subpaths. Named imports increased each exported Hermes bundle from 5.9 MB to 8.5 MB.

Eight isolated Expo web previews matched pixel for pixel at the same animation time, including light and dark themes, warnings, stale and missing readings, narrow layouts, enlarged text and reduced motion. A separate read confirmed fresh development simulator telemetry in Supabase. Native Dynamic Type, screen readers and motion performance still need a device or emulator.

### Schedule time entry

The [light wheel](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=10-311), [light keyboard](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=59-4007), [dark wheel](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=47-6703) and [dark keyboard](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=59-4454) examples share the Figma schedule sheet. In Expo, both cloud and simulator editors use `UI/components/ScheduleTimeField.tsx` with PanelUI's inline 24-hour wheel. New schedules start blank in Keyboard mode. Choosing Wheel on a blank field selects 08:00 in the draft. Existing schedules open at their stored time. Incomplete input stays editable. Switching modes does not submit a schedule or change its time zone.

All 50 UI tests and TypeScript passed. Both Expo Go development bundles returned HTTP 200 and Android and iOS exports passed. Isolated light, dark and narrow web previews used a test adapter for native initial scroll offsets and momentum completion. The adapter is outside the shipped app. Verify on a phone that downward wheel drags leave the sheet open, typed and scrolled times match, and Cancel discards edits. The preview cannot establish native touch, keyboard or screen-reader behaviour.

### Milestone 4 · Approved screen comparison · December 25, 2026

The [approved Cloud UI page](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=9-2) was read through Figma MCP. All 15 screens and the alternate keyboard editor were compared in light and dark. Figma was unchanged. The existing Home feeder status panel in `UI/components/FeederOverview.tsx` retains its original typography, layout, telemetry, colours, icons, battery meter and motion. On the 390 × 844 online cloud preview the panel starts 7 px higher after the header changes. After alignment, pixel differences inside the panel were confined to the two animated icon areas. Stale readings remain explicitly labelled.

| Screens | App changes and checks |
| --- | --- |
| 01, 02, 10 | Centred sign-in illustration, labelled fields, feeder choice with the latest available status time, retry and account actions. Account creation and resend remain available. |
| 03, 04, 09 | Compact feeder header and next meal, scan confidence and times, disabled empty-bowl action and an offline schedule warning. |
| 05, 12, keyboard | Time zone and upcoming bowl summary, inline PanelUI switches, tappable rows and a matching editor in both paths. Remote switches update only the enabled flag on the selected remote schedule. The simulator time zone remains read-only. |
| 06 | Date menu, four category tabs, Today and Yesterday groups, separate failure details. Schedule changes remain available in the cloud date menu. Local history defaults to all dates. |
| 07, 08, 13, 14 | Account and connection groups, scoped cloud connection test, About, notification descriptions, compact diagnostics and More diagnostics. The local setup screen tests the configured API with a status read. Only Continue locally changes mode. Local data and recovery controls remain in the simulator flow. |
| 11, 15 | Confirmation and pending summaries, visible Close action, existing busy guards, pending request recovery and outcome checks. |

Inter is loaded with Expo Font. Run `npm ci` in `UI/` after syncing the lockfile on another machine. The local [offline comparison gallery](UI/.expo/parity/PawPlate-review.html) contains 32 Figma renders, 44 baseline and 48 updated screenshots. It is under ignored `UI/.expo/parity/` on this workstation. Keep a copy before clearing Expo caches. The gallery uses Expo Router web renders of the app screens with simulated safe areas and controlled cloud, simulator and permission data. The preview supplies native wheel offset and momentum events on web. The baseline for 14 shows the former local Settings destination. Some simulator fixtures were populated further for the second pass.

All 52 UI tests passed, including scoped connection tests, switch writes, history filtering, duplicate feed prevention and schedule editing. TypeScript, Android and iOS Expo exports, both Metro development bundle requests and `git diff --check` passed. Narrow 320 × 640 previews also exercised theme switching, filters, navigation, diagnostics expansion, disabled feeding, sheet dismissal and keyboard/wheel synchronization. There is no lint script.

No phone was attached to Metro. Verify touch handling, native keyboard avoidance, screen readers and permissions on a device. The visual pass used fixtures and did not exercise live Supabase, the running simulator or the Pi. Confirm the chooser timestamp and connection test with an assigned account during the next device pass. No deployment, push or merge was performed.

### Other pending work

1. Confirm the actual Pi UART device and service configuration, the matching STM32 firmware, and sensor validity. Then compare a phone reading with the STM32 diagnostic value and verify board-disconnect behavior while the Pi and camera remain available. [Telemetry plan](docs/plans/temperature-telemetry.md)
2. Resolve production telemetry deployment and real schedule execution before integrating the physical feeder. [Technical task and acceptance criteria plan](docs/plans/pawplate-milestones.md)
