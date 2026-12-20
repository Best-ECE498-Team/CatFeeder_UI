# ADR 0002 · Simulated bowl positioning before scans

- Date 2026-12-19
- Status Accepted for the simulator. The production firmware protocol is open.
- Related work [ADR 0001](0001-pawplate-subsystem-communication.md)

## Context

`POST /detect-food` accepts a bowl ID from the app. The Pi previously used that ID to label the image and result without confirming which bowl was under the camera. Firmware `58b3ac8` provides the UART task scaffold. The group has yet to agree on bowl commands or a position sensor contract.

## Decision

The scan holds its existing detection lock from positioning through camera capture and result persistence. Its positioning adapter takes a requested bowl ID and returns the confirmed ID or raises a positioning error. The simulator adapter checks the reply's framing, checksum, request ID, and bowl ID. Only a matching confirmation allows capture. A positioning failure returns HTTP 503 and preserves the previous successful detection. The successful result uses the confirmed ID and records `bowl_position_source: "simulator"`.

The positioning adapter and temperature poller share one UART connection with one outstanding exchange per backend process. Use a single backend worker and a dedicated pseudo-terminal. Opt in with `PAWPLATE_SIM_BOWL_POSITIONING=1` and the `/dev/pts/N` path printed by `python -B simulate_telemetry.py --positioning healthy`. Startup rejects other device paths in this mode. The pseudo-terminal uses the existing v1 framing with test-only `SIM_MOVE` and `SIM_POSITION` tokens. These tokens are reserved for the simulator. The 200 ms UART timeout is suitable for this simulated exchange. An installation without the opt-in keeps its existing camera behavior and response shape.

## Firmware discussion

| Capability | Agreement needed |
| --- | --- |
| Request movement | Define the bowl ID mapping, the camera position, a request identity, and how the board acknowledges acceptance or reports busy, unhomed, interlocked, or invalid requests. |
| Read or report position | Define how the board independently identifies the bowl at the camera and reports settled, moving, unknown, or faulted state. Decide whether completion is obtained through a read command, an asynchronous report, or both. A request echo or acceptance has insufficient evidence for capture. |
| Recover and retry | Define homing and recalibration after power loss or loss of position, motion and settling deadlines, duplicate-request behavior, and how to handle a timeout when motion could still be in progress. |
| Integrate on the bench | Agree on production operation names and IDs, frame examples, and how status queries coexist with motion. Confirm all three IDs on hardware and verify that jams, disconnects, or ambiguous positions prevent capture. |

## Verification

On Linux, use a Python environment with the Pi backend's FastAPI and HTTPX dependencies. From `backend/`, run the following command. The tests start a private pseudo-terminal, pass requests through the FastAPI scan route, and stub camera, image processing, and classification.

```sh
python -B -m unittest -v test_bowl_positioning test_simulate_telemetry test_temperature_telemetry
```

`--positioning faults` makes consecutive positioning requests return a healthy confirmation, a different bowl, a bad checksum, an incorrect request ID, and silence, then resumes healthy replies. Temperature polls have their own counter.

The candidate stores simulated runs in `results-simulator/`, separate from the live `results/` directory. For manual API runs, also use a disposable `HOME` to isolate other files. Manual scans still invoke the configured camera and classifier. The automated suite supplies stubs for both.
