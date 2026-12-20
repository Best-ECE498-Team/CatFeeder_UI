# PawPlate Pi backend

The FastAPI entry point is `app:app` from this directory. The repository keeps the gateway and simulator from `main` and includes the Pi's camera, image-processing, and classifier modules. The production API retains `GET /`, `GET /status`, `GET /latest-detection`, and `POST /detect-food`. The simulator launcher enables its additional routes separately.

## Dependencies

Use Linux. The dependency versions in [requirements.txt](requirements.txt) match the Pi's Python 3.13.5 virtual environment. OpenCV and pyserial are outside this implementation. Image processing uses Pillow, and optional UART telemetry uses Linux's terminal APIs.

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
```

Camera capture requires Raspberry Pi OS camera support, a configured camera, and `rpicam-still` on the service user's PATH. Classification requires an OpenAI API key and network access. Supply the key through the service environment or the private `backend/.env` beside `analyze_food.py`. The startup checks below use neither.

| Setting | Purpose |
| --- | --- |
| `OPENAI_API_KEY` | Required when a production scan calls the classifier. |
| `OPENAI_MODEL` | Optional classifier model override. |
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

## Source backups

The Pi's pre-telemetry and post-telemetry source backups are named in [HANDOFF.md](../HANDOFF.md). Each `SHA256.json` maps source basenames to their hashes. Check that the backup contains exactly the listed files plus the manifest, and compare each file's SHA-256 before using it for restoration. The backups are source snapshots. Credentials, captured images, results, and service runtime state have separate lifecycles.
