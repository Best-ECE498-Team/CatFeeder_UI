# 5.3 · Shadow inference performance

T20 / AC-16, December 29, 2026. Candidate `3ba216bacb74ed938d83590cace5fb693e8aa24c`, unchanged app and backend. The stopped desktop trial from the earlier pause contributes no results. Use the [research verification procedure](../../backend/AI_INTEGRATION.md#verify-without-hardware) and [PawPlate_AI handoff at 2525171](https://github.com/Best-ECE498-Team/PawPlate_AI/blob/252517101bf2be2d630c8934b89347b8bc547b48/AI_INTEGRATION_HANDOFF.md). The archive, four bundle members and matching source passed the pinned release verifier. [Apple model terms](https://github.com/apple-aiml-research/ml-mobileclip/blob/main/LICENSE_MODELS) restrict use to research. The private FP32 MobileCLIP-S0 graph and Tip cache remain subject to the reference and derivative restrictions. No product rights, commissioning or accuracy claims follow from these measurements.

## Windows desktop

Python 3.13.17 with the [5.1 environment](phase5-regression.md), two ONNX intra-op threads, one in-process TestClient, one serial scan worker and one status thread. No UART, physical camera, real cloud, UI rendering or network transit. Use `test_ai_detection.GatewayFixture.setUp()` with PAWPLATE_S0_TEST_BUNDLE set, switch the isolated environment to shadow, open TestClient, and call the fixture's scan method with its generated 640 × 480 noise JPEG. Time startup from client construction through lifespan entry, excluding imports. Measure one first request, then scan continuously for 60 seconds with GET /status on a two-second clock. Use perf_counter around the entire POST, process_food_image, LocalClassifier.classify and both write_detection calls combined. Nearest-rank percentiles in ms, including request parsing and response handling for HTTP. Validate all four scores internally, shadow source and unclear output on every scan, and latest detection equality at the end. The legacy mock must remain unused.

| Operation | First ms | Warm n | p50 ms | p95 ms |
|---|---:|---:|---:|---:|
| Image processing | 86.84 | 919 | 7.469 | 8.391 |
| Classifier including input transform | 43.06 | 919 | 41.520 | 47.993 |
| Two result writes | 3.70 | 919 | 3.867 | 4.904 |
| Scan API | 150.74 | 919 | 64.143 | 71.705 |
| Status API | — | 30 | 2.946 | 4.874 |

One startup took 294.05 ms. Warm wall time 60.001 s without pauses, 109.766 s process CPU, 15.32 scans/s. Zero failed or skipped requests. Peak observed working set among newly started Python processes was 182,890,496 bytes over 72 one-second host samples including setup and teardown. This is an approximate process measure. No desktop thermal, throttling or swap measurements. The test client emitted a Starlette HTTPX deprecation warning.

## Pi preflight and protocol

Read-only inspection found a Pi 4 Model B Rev 1.4, Debian 13 ARM64, Python 3.13.5, imx708_wide at 4608 × 2592, 53.5 °C and throttle flags 0x0. The sandbox could not enumerate devices, so host enumeration supplied camera and throttle evidence. About 3.3 GiB RAM available, 98 GiB disk free. Both offline units were inactive. Manifest pin and 28 checksums passed. Both runtime databases passed integrity checks with zero enabled schedules, running rows or pending outcomes.

The test target is uninterrupted shadow inference with correct persisted results, no active throttle flags, no unsafe resource pressure and no service failures. Compare distributions only for equivalent workloads. Earlier pilot references are 516 ms model median, 584 ms replay API median, 2.255 s three-request p95, 3.05 s stationary median and 62.3 °C short peak. The earlier continuous run stopped at 78.4 °C. Its separate paced peak of 74.5 °C is no proof of continuous headroom.

Use only approved temporary staging and a clean home. One client, serial scans, no synthetic delay in continuous replay. Sample temperature, throttle flags, available memory and swap every second and check approved offline services every two seconds. Abort at 78 °C, nonzero throttle flags, under 512 MiB available RAM, swap growth over 64 MiB, under 200 MiB free scratch space or unhealthy services. Require a start below 68 °C. Stop on invalid images or unexpected public classification. Record aborted workloads as such. No actuator, live upload, deployment or thresholds change.

## Pre-load review

Independent specification and standards reviews matched the desktop counts and timings. The draft monitor could have exited independently of the workload. Use a host-local systemd guard with the measurement unit bound to it by BindsTo and After. Require a successful idle guard-loss rehearsal before launching. Reject a missing or unhealthy simulator board even if the HTTP server responds. Synchronize the measurement buffer so concurrent status samples are preserved. A desktop check of the resource predicate passed six cases covering a nominal sample and stops for high temperature, throttling, low RAM, swap growth and low scratch space.

Proposed Pi workload, subject to approval and ambient/airflow confirmation, is six stationary captures with a one-second wait after each, followed by one initial replay and 300 seconds of continuous replay of the last usable image. Synthetic-only mode substitutes a generated image and omits all physical capture. Check the candidate every two seconds alongside any approved offline services on 8000 and 8014. Preflight alone does not authorize startup, staging, image capture or load.

**Before load.** Desktop passed. Owner approved temporary research staging, six local captures of a fixed non-private view and 300 seconds of continuous replay. Room temperature, passive cooling per owner. Exact ambient temperature and case details unknown. Both offline services on 8000 and 8014 restored and approved to remain running. At the renewed preflight both units were inactive, temperature was 54.0 C and throttle flags were zero. No sustained Pi safety conclusion.

## Pi result on December 29

**Failed sustained target.** The first sample above the 78 °C limit stopped the run at 78.393 °C after 185.13 s overall. No retry. The workload completed six scans, one initial replay and 275 continuous replays in the measured interval before termination. Observed continuous window 156.152 s of the planned 300 s, 294.673 process CPU seconds (about 1.89 cores), 1.76 scans/s. This interval starts at the initial replay's completion and ends at the final recorded replay. Overall time includes setup, the six one-second pauses and termination. Six camera completions spanned 19.928 s from first to last. Peak reported process RSS was 214,888 KiB. Over 187 guard samples including preflight, SoC temperature rose from 58.913 °C, minimum available RAM was 2,814,800 KiB, swap use stayed zero and all throttle flags were 0x0.

| Component | First camera ms | Camera n=6 p50 / p95 ms | Initial replay ms | Continuous n=275 p50 / p95 ms |
|---|---:|---:|---:|---:|
| Camera and latest copy | 2770.966 | 2421.319 / 2770.966 | bypassed | bypassed |
| Image processing | 66.095 | 38.346 / 66.095 | 89.884 | 38.570 / 38.940 |
| Classify | 506.452 | 504.167 / 530.214 | 502.993 | 505.719 / 507.212 |
| Two result writes | 0.625 | 0.595 / 0.636 | 0.572 | 0.603 / 0.664 |
| POST /detect-food | 3384.092 | 2992.796 / 3384.092 | 621.759 | 567.985 / 570.097 |

Single lifespan startup excluding imports 877.974 ms. Nearest-rank camera p95 is the maximum. The first camera observation is included in the six. The replay median was close to the earlier 584 ms and classifier median close to 516 ms. Differences in inputs and isolation preclude a speedup claim. The earlier continuous stop recurred. No sustained passive operating rate is established. Require cooling changes or an explicitly bounded duty cycle with independent thermal protection, then remeasure under separately approved conditions. Keep continuous use blocked.

| Concurrent GET /status | Count | p50 ms | p95 ms |
|---|---:|---:|---:|
| Candidate during continuous replay | 79 | 10.682 | 15.114 |
| Existing offline gateway 8000 | 94 | 5.842 | 7.760 |
| Existing offline PTY simulator 8014 | 94 | 6.365 | 9.186 |

Each existing service count includes one preflight probe. Independent reviewers checked the workload, totals and thermal stop against the harness. No observed HTTP failure or invalid completed scan. Thermal termination interrupted the workload before its final assertions. The systemd log was root-only, so the unprivileged summary failed after the stop. Aggregated stage records locally from that log with read access, then independently checked all 282 saved JSON records for shadow, unclear, uncertain and no food-present claim. Latest matched the final record. Six distinct capture names and six processed names, plus the camera's latest copy. No temporary result files or spend database. No photo left the Pi.

### Reproduction boundary

Only after fresh approval, repeat the [offline restore checks](../../HANDOFF.md#repeat-the-offline-restore-after-a-future-reboot). Both databases and 28 snapshot hashes passed here. Start only absent units. Verify guard loss by binding an idle measurement to the guard service, stopping the guard and requiring measurement inactivity. This passed. In a fresh owner-only /tmp/pawplate53-* directory stage tracked backend Python and requirements from 3ba216b, the verified bundle, ARM64 wheels and the instrumentation described here. The 93-file staging manifest SHA-256 was `7dca533fcf3e62d669bd01bb1313a9939196aafff03690e3baa578146b15fe5b`. The temporary harness and manifest were removed. This identifies one run and is not a distributable benchmark package.

Use `python3 -m venv env`, then `env/bin/python -m pip install --no-index --no-cache-dir --find-links wheels -r backend/requirements.txt -r backend/pawplate_inference/requirements.txt` and `env/bin/python -m pip check` (passed). Run the guard separately under systemd with a 405 s maximum and the measurement as an unprivileged unit with 380 s maximum, 750 MiB memory limit, clean temporary HOME, protected host home, no new privileges, private network, UNIX/netlink only and closed devices except camera dependencies. Keep all pre-load checks and stops above. Record timings with the desktop method against the real app in shadow, dotenv disabled, no UART, simulator flags or provider, reject legacy classification and pre-feed calls. Request bowl 1 via TestClient six times using [camera defaults](../../backend/camera_capture.py), then replace only capture with the sixth path for replay. Require four internal scores and usable input. Sample process_time and ru_maxrss per request. For future runs provision a private readable timing sink for the summarizer.

Both transient test units stopped. Manifest rechecked and temporary staging including model, captures and results removed. Temperature had fallen to 65.2 °C and flags were zero. Both restored offline units remained active with PrivateDevices, NoNewPrivileges and connect blocked. Status and latest returned HTTP 200 on both. Simulator board online, no active faults, two saved detections matched the snapshot, no schedules or runs. No change to boot configuration.
