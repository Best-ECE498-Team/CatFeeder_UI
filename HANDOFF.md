# PawPlate handoff

State checked December 19, 2026.

## Repositories and deployment

| Component | Location | Current state |
| --- | --- | --- |
| Expo mobile app and Pi simulator candidate | `E:\git\CatFeeder_UI`, app in `UI/` | `20261215-Adding_Hardware_Simulator` is based on `15cb65b`. The local `backend/` candidate contains the Pi scan and telemetry sources plus the simulated positioning adapter and tests. The cached `origin/main` is `15cb65b` and local `main` is `b0737a2`. |
| STM32 firmware | `E:\git\CatFeeder_Firmware` (`../CatFeeder_Firmware`) | `main` at `58b3ac8`, clean. Treat this repository as a read-only hardware dependency. |
| Raspberry Pi backend | `pawplate@PawPlate.local`, project in `~/PawPlate`, FastAPI sources in `~/PawPlate/backend` | SSH, live `GET /status`, and OpenAPI were verified on port 8000. Live status omitted hardware telemetry. The Pi project has no working Git checkout. The simulator candidate was tested in a disposable directory without changing the live backend. |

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

## Verification and limitations

The UI verification passed 14 tests, TypeScript, and Android and iOS bundle exports. All 17 backend tests passed on the Pi in a disposable directory. The milestone tests exercised the FastAPI scan route against a private Linux pseudo-terminal using stubbed camera and classifier calls. An earlier isolated Pi API and SSH tunnel exercised the app’s status client and Home harness with simulated UART. Fresh readings, unavailable channels, stale readings after lost replies, and recovery were observed. [Telemetry verification report](docs/verification/temperature-telemetry.md)

```powershell
cd UI
npm test
npx tsc --noEmit
npx expo export --platform android --platform ios
```

```bash
cd backend
python -B -m unittest -v test_bowl_positioning test_simulate_telemetry test_temperature_telemetry
python -B simulate_telemetry.py --positioning faults
```

For manual testing, use the printed `PAWPLATE_UART_PORT` and set `PAWPLATE_SIM_BOWL_POSITIONING=1` in a single backend worker with a dedicated pseudo-terminal and disposable `HOME`. The simulator saves results in `results-simulator/`. Manual scans still call the configured camera and classifier. The automated suite stubs both and needs Linux pseudo-terminal support plus FastAPI and HTTPX. Physical positioning, physical UART, sensor calibration, live camera behavior, and on-device iOS and Android behavior remain unverified.

## Pending work

### Milestone 2.1 · Bowl positioning and identification

Agree with the firmware group on movement acceptance, independently confirmed bowl identity, homing, fault handling, and timeout and retry behavior. Then implement the hardware adapter and verify physical positioning for all three bowls. Pi deployment requires separate approval for the affected paths. [Firmware discussion checklist](docs/adr/0002-simulated-bowl-positioning.md#firmware-discussion)

### Other pending work

1. Review the local simulator branch and its Pi-side source copies before publishing it.
2. Confirm the actual Pi UART device and service configuration, the matching STM32 firmware, and sensor validity. Then compare a phone reading with the STM32 diagnostic value and verify board-disconnect behavior while the Pi and camera remain available. [Telemetry plan](docs/plans/temperature-telemetry.md)
3. Resolve responsibility for Supabase synchronization and real scheduled feeding before implementing those flows. [PawPlate milestones](docs/plans/pawplate-milestones.md)
