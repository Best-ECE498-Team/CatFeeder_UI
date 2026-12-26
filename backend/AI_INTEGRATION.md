# Hybrid bowl detection · isolated research

The source is [PawPlate_AI at 2525171](https://github.com/Best-ECE498-Team/PawPlate_AI/tree/252517101bf2be2d630c8934b89347b8bc547b48). Follow its [integration handoff](https://github.com/Best-ECE498-Team/PawPlate_AI/blob/252517101bf2be2d630c8934b89347b8bc547b48/AI_INTEGRATION_HANDOFF.md) and [ADR 0015](../docs/adr/0015-local-first-classification.md). No live service changes are authorized by these instructions.

## Provenance and license

The private `pawplate-m3-s0.zip` has SHA-256 `3ea90455d9b59aa5a81003113a0166aca1bc1bf87160c659f6133dcdbc3c2c7e`. [verify_ai_release.py](verify_ai_release.py) pins the ZIP and each bundle member and compares the module, dependency pins and smoke tests with the archive. The source and tests carry the [team MIT license](pawplate_inference/LICENSE). Keep the ZIP, extracted bundle, reference data, calibration evidence and secrets private and outside Git.

Apple's [model agreement](https://github.com/apple-aiml-research/ml-mobileclip/blob/48faa0fea4b08d74188b3841771aca6ff2c92852/LICENSE_MODELS) limits the model and derivatives to research and excludes commercial use and product development. Keep the supplied `LICENSE_MODELS` with the artifacts. Confirm usage rights for both the references and derived cache before broader use. Product use requires separate rights or a licensed replacement and revalidation.

> Apple Machine Learning Research Model is licensed under the Apple Machine Learning Research Model License Agreement.

The FP32 ONNX graph and cache are derivatives. PawPlate_AI fused the MobileCLIP-S0 image tower branches and exported opset 17 from Apple revision `71aa3e13dda93115871afbd017336535ba29886c`. The archive includes descriptive embeddings, native scale, five references per class, Tip weights with alpha 0.2 and beta 5, and an unused prototype comparator. Include the agreement, attribution and modification history with any permitted redistribution.

## Verify without hardware

Use a clean source copy, temporary home, CPython 3.13 and a pre-extracted private read-only release. Start in `backend/`. Prepare trusted wheels for the host first, then disable egress. The following variables point to local paths. Never use the interactive camera smoke script for this test.

```sh
set -eu
export HOME="$(mktemp -d)" PYTHON_DOTENV_DISABLED=1
export PAWPLATE_AI_MODE=shadow
export PAWPLATE_S0_TEST_BUNDLE="$PRIVATE_RELEASE/pawplate-m3-s0/bundle"
export PAWPLATE_AI_BUNDLE="$PAWPLATE_S0_TEST_BUNDLE"
python3 -B verify_ai_release.py "$PRIVATE_RELEASE/pawplate-m3-s0.zip" "$PAWPLATE_AI_BUNDLE"
python3 -m venv .venv-ai
.venv-ai/bin/python -m pip install --no-index --find-links "$PAWPLATE_WHEELHOUSE" \
  -r requirements-test.txt -r pawplate_inference/requirements.txt
.venv-ai/bin/python -m pip check
.venv-ai/bin/python -B -m unittest -bv test_pawplate_inference test_ai_detection test_ai_fallback \
  test_simulator_cloud test_simulator_commands test_push_notifications
```

Expect all four upstream tests to run, including real CPU inference. Treat skips as incomplete verification. Windows uses `.venv-ai/Scripts/python.exe`. Route tests replace the camera, use temporary files and patch the Linux terminal import on Windows. Cloud tests intercept the HTTP request. Never supply real credentials. The pinned runtime uses ONNX Runtime 1.23.2 CPU, NumPy 2.5.5 and Pillow 13.0.0.

## Provider settings

Set the mode explicitly in the gateway process. Run a single worker. Use an absolute versioned read-only `PAWPLATE_AI_BUNDLE` for all new modes. The independent graph, head archive, manifest and license checks must pass. Check `GET /status` for `food_detection` in the new modes. An unavailable provider returns 503 on detection and leaves saved results readable.

| `PAWPLATE_AI_MODE` | Effect |
| --- | --- |
| unset or `legacy` | Preserves the previous cloud classifier, including its existing key and model settings. It can transmit images. Never use this mode for offline staging. |
| `shadow` | Local CPU inference at 0.02 and 0.04. Logs reason and margin locally. Returns and saves only a neutral `unclear` result, which blocks serving. No AI network calls. |
| `local_only` | After sign-off, returns accepted local classes or `unclear`. No AI network calls. |
| `hybrid` | Same commissioned local path. Only a usable low-margin crop may enter the separately authorized fallback. Missing policy means zero cloud budget. |

`PAWPLATE_SIM_MANUAL_FEEDING=1` retains existing deterministic detection and never loads the AI provider. The production routes remain `POST /detect-food` and `GET /latest-detection`. A busy scan returns 409. An abstention completes successfully with low confidence, uncertainty and no confirmed food. Failed operations preserve the last completed scan. The current production gateway does not enable the simulator's feed executor.

The provisional `center-v1` gate checks the central square of the processed RGB image. It rejects short sides below 256, long sides above 1280, mean luminance outside 15–240 and standard deviation below 8. These coarse checks cannot verify bowl location or exclude every obstruction. Validate framing, focus, lighting and privacy on the installed camera. Only after sign-off set `PAWPLATE_AI_CALIBRATION=pawplate-m3-s0:center-v1` and the frozen `PAWPLATE_AI_MEDIUM` and `PAWPLATE_AI_HIGH` margins, with 0 < medium < high. This operator declaration requires documented evidence. No commissioned thresholds ship here.

## Optional routine fallback

The trusted service binds one authorized `PAWPLATE_AI_FEEDER_ID` to a private `PAWPLATE_AI_API_KEY` and a server-only JSON object in `PAWPLATE_AI_FALLBACK`. Never accept policy from the client. All fields are required. Leave these unset for staging. Renew only after an operator verifies connectivity, current consent, account settings, applicable prices and spending authority.

| Policy fields | Required value |
| --- | --- |
| `enabled`, `opt_in_for`, `image_consent_for` | Boolean true and two strings matching the configured feeder ID after separate opt-in and image permission |
| `healthy_until`, `prices_until` | Future Unix expiry times in whole seconds for verified health and pricing |
| `input_nano`, `output_nano` | Positive integer USD billionths per token, including any uplifts. Minimum 750 and 4500 respectively at the [reviewed snapshot rates](https://developers.openai.com/api/docs/models/gpt-5.4-mini). Recheck before enabling. |
| `global_limit_nano`, `fallback_limit_nano` | Approved cumulative spend limits in USD billionths for this gateway ledger |
| `global_rpm`, `fallback_rpm` | Positive integer request caps over a rolling 60 seconds |

The backend reserves 400,000 uncached input tokens and 256 output tokens in `results/ai-spend.sqlite3`. This intentionally conservative reservation costs $0.301152 at the minimum rates. It reconciles reported tokens without a cache discount. Missing usage retains the reservation. Unexpected models or usage over the bound halt dispatch pending operator review. Keep the ledger across restarts and rollback. Never delete it to clear a limit.

The fixed `gpt-5.4-mini-2026-03-17` request uses a re-encoded 512 × 512 center crop, a fixed prompt, no tools, no retries and `store=false`. The deadline is at most three seconds within the 90-second scan. [Abuse monitoring retention may still apply](https://developers.openai.com/api/docs/guides/your-data). Logs contain IDs, purpose, timing, model, outcome, token counts and costs. No missed request is queued. No on-demand analysis, history or assistant routes are exposed. Those need separate authenticated request scopes and approvals.

## Before hardware use

1. Obtain explicit approval before any Pi staging, file change, service restart or live deployment. Confirm research rights, camera permissions and the approved deployment scope. Obtain authorized read-only evidence of the actual revision, service command, environment, callers, schema, saved records and interlocks. Preserve the previous release, environment and records.
2. Repeat the isolated checks and the Linux regression suite from [AGENTS.md](../AGENTS.md), including pseudo-terminal outage and restart tests. Verify no AI egress in shadow and local-only modes. Verify all four labels, ambiguity, faults, latest records, contention and skipped feeds.
3. After separate hardware staging approval, evaluate only in shadow first. Freeze margins on a distinct labelled feeder-camera calibration set. Record graph and head hashes, crop version and thresholds. Validate on an independent holdout including ambiguous captures. Measure per-class accuracy, coverage, rejection, fallback rate, three-bowl p95, sustained thermals, RAM, swap and coexistence under load. Obtain team acceptance before local activation.
4. Keep cloud disabled until separately authorized. On cloud regression switch back to commissioned local-only operation. On local regression stop candidate use and restore the prior approved release and environment, then recheck status, saved records and interlocks. Re-enable legacy cloud only with current permission and spending authority.

AI-facing UI work is deferred to Phase 4. No roadmap milestone has been renumbered.
