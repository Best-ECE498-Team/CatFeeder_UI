# PawPlate Pi backend

The FastAPI entry point is `app:app` from this directory. The repository keeps the gateway and simulator from `main` and includes the Pi's camera, image-processing, and classifier modules. The production API retains `GET /`, `GET /status`, `GET /latest-detection`, and `POST /detect-food`. The simulator launcher enables its additional routes separately.

## Dependencies

Use Linux. [requirements.txt](requirements.txt) pins the dependencies for a fresh installation. The live Pi virtual environment is maintained separately. Image processing uses Pillow, and optional UART telemetry uses Linux's terminal APIs.

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
```

Camera capture requires Raspberry Pi OS camera support, a configured camera, and `rpicam-still` on the service user's PATH. The existing legacy classifier requires an OpenAI API key and network access. Supply the key through the service environment or the private `backend/.env` beside `analyze_food.py`. The startup checks below use neither.

For isolated AI research, follow the [hybrid detection guide](AI_INTEGRATION.md). Select `PAWPLATE_AI_MODE=shadow` explicitly in staging. Leaving it unset retains the legacy cloud path. The simulator continues to use its deterministic images. Live Pi staging and deployment require separate approval.

| Setting | Purpose |
| --- | --- |
| `OPENAI_API_KEY` | Required for legacy cloud scans only. |
| `OPENAI_MODEL` | Optional legacy model override. |
| `PAWPLATE_UART_PORT` | Optional production telemetry device. Supply it in the process environment only after the device and firmware are verified. |
| `PAWPLATE_PI_IP` | Optional display address for the existing `raspberry_pi_ip` status field. It defaults to an empty string. This setting does not control the bind address. |

Production files are written under `$HOME/PawPlate/backend/{images,processed_images,results}`. Keep credentials, generated images, classification results, databases, and virtual environments outside source control. `test_capture_analyze.py` is the original interactive camera and cloud smoke script. Run it only in a supervised physical test.

## Verify an isolated production startup

Run this from a **source-only copy** of `backend/` on a Linux host, with a separate scratch home and an unused loopback port. Set `python_bin` to the **absolute path** of a virtual environment with the dependencies installed. The copy must contain no `.env`. The cleared environment keeps UART and simulator settings unset and removes camera commands from the test service's PATH.

```bash
scratch_home=$(mktemp -d)
env -i HOME="$scratch_home" PATH="" PYTHON_DOTENV_DISABLED=1 \
  "$python_bin" -B -m uvicorn app:app --host 127.0.0.1 --port 8002
```

From a second shell, request `/`, `/status`, and `/openapi.json` on port 8002. Expect the four production routes listed above, with simulator routes and hardware telemetry absent. `GET /latest-detection` returns 404 in a fresh scratch home. Stop the isolated server with Ctrl+C. Camera capture, cloud classification, and UART are outside this startup check.

Install [requirements-test.txt](requirements-test.txt) for the automated Linux simulator suite. Run the explicit module list from [AGENTS.md](../AGENTS.md) with a disposable `HOME`. The integration tests need Linux pseudo-terminals.

## Simulator cloud telemetry

The isolated simulator can publish status and saved scans to Group 53’s existing Supabase project. Export `PAWPLATE_SIM_SUPABASE_URL`, `PAWPLATE_SIM_SUPABASE_FEEDER_ID`, and `PAWPLATE_SIM_SUPABASE_SECRET_KEY` in the server process environment, then run `python -B serve_simulator.py`. Use a dedicated Supabase development feeder with bowls at positions 1, 2, and 3. Keep the `sb_secret_` key in the server environment. The Expo app only needs the existing publishable key.

Omit all three variables for local-only operation. Run `python -B -m unittest -v test_simulator_cloud` for local sync regression checks. [Setup and acceptance walkthrough](../docs/adr/0010-simulator-cloud-telemetry.md)

## Simulator remote commands

Set `PAWPLATE_SIM_REMOTE_COMMANDS=1` alongside the simulator cloud variables to accept remote feed requests and execute explicitly enabled cloud schedules. Sign in as the development feeder owner and use the remote sections in **Bowls** and **Schedule**. The simulator reports each request’s acceptance and outcome in Supabase. [Remote command setup and verification](../docs/adr/0011-simulator-remote-commands.md)

The cloud-backed simulator launcher accepts loopback HTTP binds only. Remote users access the development feeder through the authenticated Supabase path. Local-only simulators can still use a LAN bind.

## Persistent simulator state

For outage recovery across restarts, start the simulator with `--state-dir` and reuse the same directory on every launch. Use a dedicated directory for each cloud feeder.

```bash
python -B serve_simulator.py --state-dir "$HOME/.local/state/pawplate-sim-dev"
```

The state directory retains saved scans, the default simulator schedule database, and the SQLite cloud delivery records. A second simulator cannot open the same state directory concurrently. The default launch still uses disposable state. Run `python -B -m unittest -v test_simulator_offline` on Linux for the outage walkthrough against a local Data API stand-in. [Offline recovery design and verification](../docs/adr/0012-simulator-offline-sync.md)

## Source backups

The Pi's pre-telemetry and post-telemetry source backups are named in [HANDOFF.md](../HANDOFF.md). Each `SHA256.json` maps source basenames to their hashes. Check that the backup contains exactly the listed files plus the manifest, and compare each file's SHA-256 before using it for restoration. The backups are source snapshots. Credentials, captured images, results, and service runtime state have separate lifecycles.
