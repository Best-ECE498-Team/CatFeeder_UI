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
.venv-ai/bin/python -B -m unittest -bv test_bowl_analysis test_ai_history test_feeder_assistant test_ai_settings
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

### Read-only classification indicators

In 4.8, `GET /status` reports `food_detection` as one of the four modes above, `simulator` or `unavailable`. For a missing legacy key or failed provider startup, `requested_food_detection` identifies the known configuration that could not run. A ready mode indicates local configuration only. It makes no promise of connectivity, cloud permission or provider health. Older gateways can omit both fields. Scan requests accept only `bowl_id`.

Every new scan records `detection_source` alongside `analysis.model_used`, when available. Sources are `legacy`, `simulator`, `shadow`, `local` and `cloud`. Hybrid reports cloud only for a returned fallback answer. A later mode change never relabels a saved scan. Confidence bands are categories. Score margins are uncalibrated and stay off the wire.

## Optional routine fallback

The trusted service binds one authorized `PAWPLATE_AI_FEEDER_ID` to a private `PAWPLATE_AI_API_KEY` and a server-only JSON object in `PAWPLATE_AI_FALLBACK`. Never accept policy from the client. All fields are required. Leave these unset for staging. Renew only after an operator verifies connectivity, current consent, account settings, applicable prices and spending authority.

| Policy fields | Required value |
| --- | --- |
| `owner_id` | Current feeder owner's UUID. Older policies without this field fail closed. |
| `enabled`, `opt_in_for`, `image_consent_for` | Boolean true and two strings matching the configured feeder ID after separate opt-in and image permission |
| `healthy_until`, `prices_until` | Future Unix expiry times in whole seconds for verified health and pricing |
| `input_nano`, `output_nano` | Positive integer USD billionths per token, including any uplifts. Minimum 750 and 4500 respectively at the [reviewed snapshot rates](https://developers.openai.com/api/docs/models/gpt-5.4-mini). Recheck before enabling. |
| `global_limit_nano`, `fallback_limit_nano` | Approved cumulative spend limits in USD billionths for this gateway ledger |
| `global_rpm`, `fallback_rpm` | Positive integer request caps over a rolling 60 seconds |

The backend reserves 400,000 uncached input tokens and 256 output tokens in `results/ai-spend.sqlite3`. This intentionally conservative reservation costs $0.301152 at the minimum rates. It reconciles reported tokens without a cache discount. Missing usage retains the reservation. Unexpected models or usage over the bound halt dispatch pending operator review. Keep the ledger across restarts and rollback. Never delete it to clear a limit.

The fixed `gpt-5.4-mini-2026-03-17` request uses a re-encoded 512 × 512 center crop, a fixed prompt, no tools, no retries and `store=false`. The deadline is at most three seconds within the 90-second scan. [Abuse monitoring retention may still apply](https://developers.openai.com/api/docs/guides/your-data). Logs contain IDs, purpose, timing, model, outcome, token counts and costs. No missed request is queued.

## On-demand bowl analysis

Milestone 4.9 adds an optional, read-only action in signed-in Bowls. Leave all settings below unset for normal offline staging. Test with `python -B -m unittest -bv test_bowl_analysis test_ai_fallback test_ai_detection` in the isolated test environment. The new analysis tests use generated images and intercept both Supabase and model HTTP calls.

- A separately approved deployment would require a trusted HTTPS origin in `EXPO_PUBLIC_ANALYSIS_URL` exposing only `/bowl-analysis` and the approved authenticated paths below. Never forward the session to the local HTTP API. Disable caching, redirects, authorization header logging and body logging. Keep the gateway private. Use the same hosted project as the app for server settings `PAWPLATE_SUPABASE_URL` and `PAWPLATE_SUPABASE_PUBLISHABLE_KEY`. The gateway verifies the bearer session with Auth and queries the feeder using that session and the current owner filter.
- Only commissioned hybrid mode can record eligibility. Set the private gateway feeder ID and provider key as above. `PAWPLATE_AI_ANALYSIS_POLICY` points to an operator-controlled JSON file outside Git. Use the policy fields above with `analysis_limit_nano` and `analysis_rpm` replacing the two fallback limits, plus `owner_id` for the consenting account UUID. Both consent fields must explicitly cover this purpose for this feeder. Use identical global limits for both purposes. Replace the file atomically to revoke or renew permission. No fallback opt-in authorizes this action.
- `GET /bowl-analysis?feeder_id=<uuid>` returns only the latest eligible capture's feeder ID, detection ID, bowl number and capture timestamp. The five-minute window starts at capture. Restart, replacement or a change of owner requires a new eligible scan. Checking metadata sends no image. Declining ends the flow locally.
- After explicit confirmation, `POST /bowl-analysis` takes only `feeder_id`, `detection_id` and boolean `image_consent: true`. It checks ownership and policy again, verifies the processed file against its capture fingerprint and uses the same crop, deadline and provider controls as fallback. The persistent ledger reserves once per detection for `bowl_analysis`. A timeout may still cost money. There is no queued upload.
- A valid reply contains only qualitative `appearance`, `texture`, `remaining` and boolean `uncertain`. Unavailable or malformed observations leave the scan and feeding state unchanged. See [ADR 0016](../docs/adr/0016-bowl-analysis.md).

## History, assistant and owner controls

Leave the gateway, keys, permissions and external network access disabled for desktop verification. Use the intercepted test cases above. [ADR 0017](../docs/adr/0017-feeder-insights-and-permissions.md) records the authorization and accounting decisions.

| Route | Owner-scoped behavior |
| --- | --- |
| `GET /feeding-insights?feeder_id=<uuid>&days=7` | Calculates a rolling 1, 7 or 30 day UTC interval from saved activity. No OpenAI request. Counts scans once per source detection, schedule changes and requests created in the interval. Completions use finish time independently, including requests started before the cutoff. No measurements of consumption. |
| `POST /feeding-insights` | With separate confirmation, the model may select a nonzero scan, completion or schedule-change count. Only the three counts are sent. Stale or missing activity skips dispatch. |
| `POST /feeder-question` | Adds a question of up to 160 characters. Only a restricted question goes to the provider. An allowlisted topic selects a gateway query for the latest report, bowl contents, configured remote schedules or activity counts. No model prose, tools or free-text notes. |
| `GET /ai-settings?feeder_id=<uuid>` | Reads the caller's saved grants, server availability, applicable limits and per-purpose held and reconciled USD estimates. One dollar equals a billion ledger units. |
| `POST /ai-settings` | Accepts only the feeder UUID, current revision, enabled flag and four boolean permissions. Refresh on conflict. It cannot change policy, caps, model, owner or ledger entries. |

History and question POSTs require `feeder_id`, `days`, a fresh UUID `request_id` for each explicit action and `consent: true`. A duplicate ID cannot cause another provider call for the same purpose. The default status freshness window is 20 seconds. Scans and activity older than 24 hours are labelled stale. No request is queued on reconnect.

**Operator configuration for separately approved use only.** The four purposes are `routine_fallback`, `bowl_analysis`, `insights` and `assistant`. Owner grants default off. Each needs both global opt-in and its own saved grant in addition to operator approval. These controls cover the four gateway purposes. Legacy classification has a separate configuration and can transmit images independently. Keep it off during offline work. Shadow mode never dispatches to the AI provider.

- Auto fallback additionally requires an owner check with a private `PAWPLATE_AI_SUPABASE_SECRET_KEY` for the configured hosted Supabase project. This server credential must never enter the app. Without it fallback cannot send an image.
- `PAWPLATE_AI_INSIGHTS_POLICY` and `PAWPLATE_AI_ASSISTANT_POLICY` each point to a separate private JSON file with the policy fields above. Replace `image_consent_for` with `data_consent_for` matching the feeder UUID, and use `limit_nano` and `rpm` for the purpose limits. Keep the same rates and global limits across enabled policies. Files must be operator-controlled, stored outside Git and replaced atomically.
- The ledger migrates in place. Pre-existing unscoped reservations reduce capacity but are excluded from user reports. A timeout or missing usage holds the full reservation. A model mismatch or usage overrun stops further dispatch. Confirm site-specific authorization, pricing, retention, credentials, firewall rules and backups before considering live use.

## Before hardware use

1. Obtain explicit approval before any Pi staging, file change, service restart or live deployment. Confirm research rights, camera permissions and the approved deployment scope. Obtain authorized read-only evidence of the actual revision, service command, environment, callers, schema, saved records and interlocks. Preserve the previous release, environment and records.
2. Repeat the isolated checks and the Linux regression suite from [AGENTS.md](../AGENTS.md), including pseudo-terminal outage and restart tests. Verify no AI egress in shadow and local-only modes. Verify all four labels, ambiguity, faults, latest records, contention and skipped feeds.
3. After separate hardware staging approval, evaluate only in shadow first. Freeze margins on a distinct labelled feeder-camera calibration set. Record graph and head hashes, crop version and thresholds. Validate on an independent holdout including ambiguous captures. Measure per-class accuracy, coverage, rejection, fallback rate, three-bowl p95, sustained thermals, RAM, swap and coexistence under load. Obtain team acceptance before local activation.
4. Keep cloud disabled until separately authorized. On cloud regression switch back to commissioned local-only operation. On local regression stop candidate use and restore the prior approved release and environment, then recheck status, saved records and interlocks. Re-enable legacy cloud only with current permission and spending authority.

Phase 4.8–4.13 adds the app controls and [isolated integration evidence](../docs/verification/phase4-ai-integration.md). Run the separate [Linux regression group](../AGENTS.md) in a fresh environment with `PAWPLATE_AI_MODE` unset. Its legacy positioning fixtures mock file paths and the legacy provider. A global shadow override incorrectly sends those paths through real image processing. Keep the private-bundle checks enabled. The 4.13 work does not commission a classifier or authorize cloud use.
