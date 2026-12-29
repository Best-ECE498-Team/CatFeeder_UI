# PawPlate handoff

## Phase 5 open for teammate review

**December 29, 2026.** Review branch `20261228-Phase5-Verification` against `main`. Start with the [5.5 handoff and owner register](docs/verification/phase5-handoff.md) and [pre-PR results](docs/verification/phase5-handoff.md#pre-pr-verification-on-december-29). No merge, deployment or Phase 6 authorization. The blocking safety decisions are the STM32 contract, durable feed reconciliation and sustained Pi cooling.

**Last known Pi state.** The December 29 restore supersedes the December 28 shutdown. Offline units on 8000 and 8014 were left active with physical devices and outbound connections blocked. No boot service was added. Require fresh approval before reconnecting. Preserve runtime data, private ledgers, backups and `supabase/.temp/`. Keep push SQL pending and paid access off.

The [5.0 audit](docs/verification/phase5-uart.md) compares the merged PR #12 baseline `3ba216b` with firmware `58b3ac8`. The Pi task only sleeps. The design specifies binary framing and the gateway uses ASCII. Keep all actuator and commissioning gates closed.

[5.1](docs/verification/phase5-regression.md) passed 66 UI, TypeScript, Android and iOS exports, 51 Windows, 43 Linux, one Linux restart, four local SQL and one authorized hosted rollback check. The owner accepted the two-login gap for isolated work only. The Linux results predate the gateway changes. A new Linux run needs a runner.

[5.2](docs/verification/phase5-faults.md) automated fault matrix passed on the same baseline. The focused 12-test repeat, four UART assertions and zero-budget control passed. iPhone Expo Go passed local simulator scans, jam recovery, a fresh feed, History and schedule changes. Final schedules and runs were zero. Temporary servers and WSL distribution removed.

[5.3 performance](docs/verification/phase5-performance.md) passed the desktop and six stationary camera checks. With passive cooling at room temperature, the Pi reached 78.393 °C after 185.13 s overall. The guard stopped continuous replay after 156.152 s of the planned 300 s. No sustainable rate established. Temporary files removed.

The [5.4 gateway candidate](docs/verification/phase5-configuration.md) passed 54 backend tests and two local TLS cycles with mocked ownership. Three development versions matched. Persistent hosting, real ownership and the IPv4 dry run remain open.

[Additional iPhone checks](docs/verification/phase5-iphone.md) passed on isolated fixtures. All eight remaining design states were seen in light and dark, bringing cumulative coverage to 15. Lost response, schedule changes, simulated AI results, stale feeder isolation and sign-out passed. No real Auth or native push acceptance. VoiceOver is an accepted optional deferral. The 5.5 handoff awaits teammate reproduction. For 5.6 use the [walkthrough checklist](docs/verification/phase5-handoff.md#reproduce-the-review) and record actual results and explicit deferrals. Android, TalkBack and live account isolation remain open.

**Historical shutdown.** The Pi accepted power-off on December 28 at 23:32:25 EST after both offline servers stopped and filesystems synced. It was powered on again on December 29.

## December 28 · Milestone 4.13 owner acceptance

**Milestone 4.13 and Phase 4 closed on December 28, 2026 with accepted deferrals.** The owner accepted the [remaining deferrals](docs/verification/phase4-app-completion.md#accepted-deferrals). [Final results by suite](docs/verification/phase4-app-completion.md#final-results-by-suite) supersede earlier counts and partial checklists. Phase 5 had not started at that checkpoint.

**[Pre-PR review and retest](docs/verification/phase4-app-completion.md#pre-pr-review-and-retest)** fixed capture-time policy binding, conflicting token prices and remote schedule edits. All 66 UI tests, 51 Windows backend tests and four isolated SQL scripts passed with no failures or skips. TypeScript and both native exports passed. The counts below describe the earlier acceptance run.

- Passed 66 UI tests, 48 Windows backend tests, 43 Linux simulator tests and one Linux restart test. All 92 Python methods were accounted for. TypeScript, Android and iOS exports and the private bundle verification passed.
- Passed four isolated SQL scripts and one hosted rollback-only isolation script. Two synthetic users and three development feeders exercised owner, non-owner and unassigned roles, disabled schedule protection and repeated fault deduplication. The post-check found zero leftover fixtures or requests. No real owner data was changed in this run.
- Compared all 15 Figma screens. Both sizes passed 48 web cases each, plus 12 AI cases and four offline and recovery checks. No failures or skips in those executed suites. One separate two-login script was skipped because no second login was available.
- Real two-login sessions and remaining native simulator workflows need authorized fixtures. Android and TalkBack require a device. VoiceOver remains optional. Native push requires a development build and separate authorization. Live Stage C still requires commissioning. The CLI could not use direct IPv6. An authenticated IPv4 pooler check remains pending. The temporary WSL distribution was removed.

**Stage B passed on desktop.** [History highlight evidence](docs/verification/phase4-app-completion.md#stage-b-history-highlight) covers the existing hosted development feeder. Both separately approved schedules stayed disabled and were deleted without feed requests. Only the post-migration pair of events was recorded. One separately approved counts-only highlight returned the two schedule changes in 2.238 seconds. US$0.000117 reconciled with zero held. All three acceptance ledgers passed integrity checks with permissions off. Preserve the new ledger and attempt marker under `%LOCALAPPDATA%\PawPlate\acceptance\history413`. No paid authorization remains. The desktop passed 48 backend tests, 66 UI tests and TypeScript.

**Migration status.** The [three active local migrations](docs/verification/phase4-activity-migration.md#local-reconciliation) now match the unchanged hosted ledger, including the restored foundation and guarded activity version `20261229000841`. The push file is unchanged under `supabase/pending/`. Leave it there. The CLI exited before planning because direct IPv6 was unavailable. Verify an empty plan through an authenticated IPv4 pooler before future deployment. No replays or manual history edits.

**Stage C stays gated.** The [camera readiness assessment](docs/verification/phase4-app-completion.md#stage-c-camera-readiness) found no commissioned installed-camera thresholds, independent holdout acceptance or eligible hybrid capture. Keep the research model in its approved scope. No Pi work, image upload or physical test was performed. Phase 5 and Phase 6 gates remain in place.

**iPhone follow-up.** The iPhone reconnected after restarting the main project from `UI/` with `npm start -- --go --lan --port 8413` and the local API disabled for this session. The owner reported two [Larger Text issues](docs/verification/phase4-app-completion.md#december-28--native-accessibility-retest) in History and Diagnostics. The fixes passed 66 UI tests, TypeScript and both native exports. The owner confirmed both fixes, Reduce Motion and the [navigation and schedule draft checks](docs/verification/phase4-app-completion.md#iphone-navigation-and-schedule-drafts) on iPhone. The [eight-screen visual walkthrough](docs/verification/phase4-app-completion.md#iphone-visual-walkthrough) passed in both themes. The owner confirmed [History filters](docs/verification/phase4-app-completion.md#iphone-history-filters) for all three date ranges. The iPhone VoiceOver walkthrough is optional for 4.13 and was not run.

**Resume here.** Branch `20261227-AI_Extension` covers 4.8–4.13 from base `3665ffd`. Keep local Supabase CLI state under the ignored `supabase/.temp/` directory. See the [acceptance record](docs/verification/phase4-app-completion.md#hosted-owner-and-desktop-gateway) and [technical matrix](docs/plans/pawplate-milestones.md#phase-4-ai-extension-acceptance-checks). Earlier snapshots below reflect their own test environments.

**Earlier iPhone evidence.** The [private HTTPS iPhone test](docs/verification/phase4-app-completion.md#private-https-gateway-on-iphone) passed owner authentication, settings, summaries for all three periods, recovery from a controlled 503 and one live question. The stale Bowl 2 answer matched the independent lookup in 2.688 seconds. The iPhone test ledger reconciled US$0.00013125 with no hold. The owner verified usage and revoked all grants. Both temporary listeners are closed. The test key and certificate files were removed, the owner confirmed removal of iPhone trust and the main Expo bundle no longer points to the test gateway. Preserve `%LOCALAPPDATA%\PawPlate\acceptance\ios413\ai-spend.sqlite3` and its attempt marker. Both single-question approvals are exhausted. No retries.

**Earlier desktop-only test.** The existing owner signed in to hosted Supabase through a private desktop prompt. The real FastAPI routes ran in process with no public listener. One approved OpenAI question about Bowl 2 returned the same stale result as the independent owner lookup in 2.06 seconds. The gateway reconciled US$0.00013125 against a US$0.31 ceiling. Retain the private ledger at `%LOCALAPPDATA%\PawPlate\acceptance\ai-spend.sqlite3`. It has one settled entry, no hold and all grants off. Temporary policy removed and desktop sessions signed out. Obtain fresh approval before any further paid request, production change or Pi staging.

**Earlier desktop evidence.** The gateway returned the correct 1, 7 and 30 day totals. At that point no recent activity qualified for a highlight. Missing capture and refused consent prevented image analysis. Permission save, revision conflict, refresh and revocation passed in isolated storage. Home exposes the schedule and offline warning to assistive technology. History accepts updated counts without a highlight. All five tab captions fit at 320 pixels with 135% browser text in both Grass themes. UI fingerprint `2d6a08f71c54` passed 64 UI tests, TypeScript and both native exports. The desktop backend passed 46 tests with the verified private bundle and no skips.

**What remains.** The main Expo Go project runs from `UI/` on port 8413. The private test established iPhone connectivity to a temporary desktop gateway. No permanent gateway was deployed. Never send an owner token to a local HTTP endpoint. The [manual matrix](docs/verification/phase4-app-completion.md#manual-matrix) describes the device checks. Use the accepted deferrals above for current scope. The live highlight ran on desktop. No account or test schedule authorization remains. Keep actuators disabled, leave the Pi and production configuration untouched, and defer independent physical validation to Phase 6.

## December 28 · AI screens and shared QA

**Home is the signed-in dashboard.** The single Expo Go server on port 8413 was returned to the main app after testing. The iPhone owner confirmed Home, Bowls, History and Settings. A report older than 20 seconds is stale even when cloud sign-in works. Home shows its date and time, the cat, Retry and the unconfirmed feeding warning together. The owner confirmed the cat fix.

**Use one project.** From `UI/`, use `npm start -- --go --port 8413` for normal development or, after stopping it, `npm run qa -- --port 8413` for fictional QA Kitchen and QA Office. Never copy the app or CSS into another directory. Reopen the project when switching. QA starts at the feeder chooser without credentials and uses in-memory storage. Only test a local scan when the QA address reads `https://local.qa.invalid`. Stop QA and restart the normal configuration afterward. Keep any physical endpoint blocked unless separately authorized.

**Retest.** On iPhone all five switches, saving, refresh, dark mode, capture decline, insights, assistant keyboard, changing feeders, local Shadow → Unclear and returning to cloud passed with fixtures. Desktop passed 64 UI tests, TypeScript and Android/iOS exports. See the [verification record](docs/verification/phase4-app-completion.md) for the final code comparison, review fixes, pending accessibility and live checks. No paid requests, production changes, Pi access or actuation in this pass.

The [PawPlate milestone roadmap](docs/plans/PawPlate_Milestone_Roadmap.md) is authoritative for milestone numbering, sequence, and progress. The [technical task and acceptance criteria plan](docs/plans/pawplate-milestones.md) retains the implementation tasks and verification criteria.

## Phase 4 signed-in follow-up · December 27, 2026

**Read the [device results and remaining acceptance matrix](docs/verification/phase4-app-completion.md) before resuming.** On iPhone, the existing owner opened the hosted feeder, confirmed the connection, restored the session after a cold restart, saw saved history, lost and regained cloud connectivity with saved readings retained, and signed out to a clean Welcome back screen on relaunch. The last hosted status was Dec 26 at 15:22:31 EST. Stale was correct while the Pi remained isolated. Expo Go displayed the development-build notice and disabled notification switches.

**Use the main app on port 8413.** Expo Go may call it Cat Feeder. Home is the real dashboard. The separate QA server on 8414 was stopped. The hosted app on 8413 used its existing Supabase public settings. AI was correctly unavailable without a trusted HTTPS origin. The user selected fixtures for expanded testing. The separate QA Kitchen and QA Office project on 8414 used synthetic sessions and memory-only AI responses. The iPhone walkthrough confirmed the bowl metadata and decline path, History summary and assistant response. No real provider, paid call, uploaded image, production change, hosted permission write or Pi operation in this follow-up.

**Fixes.** Sign-out now proceeds if push cleanup fails or times out. Resume and token refresh recheck feeder assignments. Active iOS screens request announcements for auth and AI outcomes. Bowls uses distinct keys for feeding and analysis. The desktop rerun passed 62 UI tests, TypeScript, both offline native exports and 46 portable backend tests including the private model, with no skips. Earlier 90-test Pi results are recorded below.

**Native UI finding.** The user reported invisible switches and no obvious save confirmation. The nested test copy had omitted PanelUI switch sizing. Correcting its source path restored the same compiled stylesheet as the main app. AI settings now show On/Off text and a checkmarked confirmation at the save position. All five switches, save and refresh passed desktop interaction checks in light and dark themes. The final iPhone switch and save flow, VoiceOver, Dynamic Type, second-feeder switch and full visual comparison remain open. The 320-pixel enlarged web stress test still ellipsizes two tab captions.

**Outstanding.** Hosted multi-account testing needs additional approved fixtures. Push registration and delivery need a configured development build and authorized database support. Android hardware was unavailable. Real AI requires a trusted gateway, privacy and budget checks and separate approval before spending. Independent physical food accuracy and hardware acceptance remain in Phase 6.

## Milestone 4.13 · December 27, 2026

**Current state.** The Pi is powered on. After the approved [offline restore](#repeat-the-offline-restore-after-a-future-reboot), the installed gateway on 8000 and loopback simulator on 8014 are active with private devices and outbound connects blocked. The pinned manifest, 28 checksums and runtime database checks passed. Both APIs returned status and their saved latest detections after cleanup. Two simulator results matched the backup, with no schedules or runs. Do not repeat the restore while active. No installed code changes, production deployment, paid requests, physical feeds or shutdown.

**[T16 / AC-12 evidence and remaining checks](docs/verification/phase4-ai-integration.md).** Figma/PanelUI refinement, 58 UI tests, TypeScript, Android and iOS exports, 46 portable Python tests and 90 isolated Pi tests passed with zero skips. An iPhone opened the local app in Expo Go, read the shadow result and resumed polling after an outage. Status took 37 ms median and 52 ms p95 on the phone. The CLI needed its existing Expo login visible. Keep PawPlate dotenv and hosted credentials out of this preview.

**Physical and replay checks.** Six dark captures failed quality screening. After lighting was restored, six captures ran inference. A separate six-capture count on the same stationary empty bowl ranked empty first on all six, with a 3.051 s median and 3.161 s p95 including capture and persistence. All public results stayed unclear. Replayed 80 verified private images. Peak observed temperature was 62.322 °C with no throttling. Both approved temporary directories, copied private artifacts and preview services were removed. Only the original offline services remain running.

**Original run.** Signed-in AI screens initially used desktop fixtures. See the signed-in follow-up above for subsequent iPhone evidence. Keep provider use, commissioning and deployment gated. Phase 5 retains sustained performance tests and Phase 6 independent physical food accuracy and hardware interlocks.

## Milestones 4.10–4.12 · December 27, 2026

Desktop implementation on `20261227-AI_Extension`. The [gateway contracts](backend/AI_INTEGRATION.md#history-assistant-and-owner-controls) and [ADR 0017](docs/adr/0017-feeder-insights-and-permissions.md) cover the single-feeder gateway, operator policies and the private ledger. No live changes. The December 26 shutdown was the last recorded state before 4.13.

| Checkpoint | Verified on Windows before proceeding | Behavior |
| --- | --- | --- |
| 4.10 · T13 / AC-09 | 56 UI and 36 Python tests, TypeScript and both Expo exports | Signed-in History uses the selected feeder and rolling 1, 7 or 30 day interval. Scan counts, schedule changes, requests and completions are calculated from records. Comparing halves requires sufficient completions. An optional paid highlight can select a reported count. No consumption inference. |
| 4.11 · T14 / AC-10 | 57 UI and 39 Python tests, TypeScript and both Expo exports | A read-only assistant handles a restricted set of English questions. Only the normalized question goes to the model. Answers use owner-scoped records for connectivity, bowl scans, remote schedules or activity, with timestamps and stale or missing data indicated. Tested refusals, stored instructions, invalid model output, missing context and disabled policy. |
| 4.12 · T15 / AC-11 | Final candidate passed 58 UI and 46 Python tests, TypeScript and both Expo exports, zero skips | Settings reads and saves versioned permissions and shows server limits, usage, held reservations and reconciled cost estimates. Tested owner changes, permission conflicts and revocation, policy expiry, cumulative and rate caps, concurrent duplicate requests, timeouts, restart and legacy ledger migration. |

**Review and retest.** Independent review reproduced duplicate scan events, a feed crossing the interval boundary and loss of ownership after reservation. Regression tests now verify one scan per source ID, separate request and completion counts by the respective timestamps, and zero provider dispatch with no charge when ownership is lost before sending. Rechecked all three milestones together after the fixes.

**Reproduce.** In `UI/` run `npm test`, `npx tsc --noEmit` and `npx expo export --platform android --platform ios`. The desktop exports used offline mode with dotenv disabled. In a clean temporary backend copy, use the [verified private bundle procedure](backend/AI_INTEGRATION.md#verify-without-hardware) with the existing CPython 3.13 AI environment and all ten listed unittest modules. This runs real CPU smoke and shadow inference on generated pixels. Supabase Auth, Data API and OpenAI network calls use synthetic fixtures and intercepted transports.

**Operational boundary.** The four managed purposes default off and require an owner grant and a separate operator policy. Old fallback policies without an owner ID fail closed. Automated fallback also needs an approved server-only ownership lookup. The legacy classifier remains independently configured and can transmit images. Keep cloud and physical actuators disabled. No Pi, hosted service, real provider, deployment or firmware operations were performed. See 4.13 above for subsequent integration checks.

## Milestones 4.8 and 4.9 · December 27, 2026

Desktop implementation on `20261227-AI_Extension` from merged PR #11 (`3665ffd`). The December 26 shutdown record below is preserved from `2a384e2`. No Pi connection, reboot, deployment, hosted data access, paid inference or physical operation took place.

**4.8 · T11 / AC-07.** Settings and Bowls show read-only classification status. Direct scans retain source and model separately from the current mode. Older responses and cloud telemetry can lack these fields. A shadow scan remains unclear. Attempts to set a provider through the scan body fail before capture. Before starting 4.9, 54 UI tests, TypeScript, Android and iOS exports and 20 portable Python checks passed. Three private-model cases were skipped.

**4.9 · T12 / AC-08 and relevant AC-11 controls.** Signed-in Bowls can check the latest eligible capture and decline or explicitly authorize one cropped upload. The [gateway contract](backend/AI_INTEGRATION.md#on-demand-bowl-analysis) and [ADR 0016](docs/adr/0016-bowl-analysis.md) describe the five-minute, current-worker, commissioned hybrid restriction. Analysis remains unavailable by default. Generated pixels and intercepted HTTP covered ownership, consent, replacement, stale and missing images, invalid responses, rate and spending limits, timeouts and duplicates. Review reproduced permission revocation after reservation and conflicting global limits. Regression checks now verify zero provider calls for both.

**Final desktop checks.** From `UI/`, `npm test` passed 55 tests, `npx tsc --noEmit` passed and offline Expo exports succeeded for Android and iOS. From `backend/`, the local AI virtual environment ran `python -B -m unittest -b test_ai_detection test_ai_fallback test_simulator_cloud test_simulator_commands test_push_notifications test_bowl_analysis`. 26 passed and three private-bundle tests skipped. No native phone, Linux PTY, real model, hosted auth, provider or physical acceptance is claimed. Keep cloud and actuators disabled. Next is 4.10.

**Resolved private-model checks · December 27.** The three gateway tests skipped because `PAWPLATE_S0_TEST_BUNDLE` was unset. Verified the private `pawplate-m3-s0.zip`, its extracted bundle under the sibling `PawPlate_AI/models/handoff/pawplate-m3-s0/bundle`, module, requirements and upstream test against `backend/verify_ai_release.py`. Dependency checks passed. With that variable scoped to the isolated desktop run, the six suites above plus `test_pawplate_inference` passed **33/33 in 5.812 s, zero skips**. This includes real CPU smoke and shadow inference, hybrid fallback eligibility and mapping, abstention, persistence, contention and failure handling. Tests used temporary storage, synthetic images and intercepted provider calls. No safeguards changed. No Pi access or physical accuracy claim.

## Pi shutdown after offline camera testing · December 26, 2026

**The Pi accepted the approved power-off request at 15:44:57 EST.** After fresh idle checks, systemd stopped the gateway and simulator. Both processes and the simulator child exited and ports 8000 and 8014 closed. The 28 backup checksums, encrypted log hash, database integrity and byte-for-byte state comparison passed again before filesystem sync. Cloud access and physical actuators stayed disabled.

SSH disconnected. At 15:45:08 and 15:45:15 EST the previous address no longer responded to SSH, gateway connections or ping. Physical power status cannot be confirmed remotely. After the next boot, use the [manual offline restore](#repeat-the-offline-restore-after-a-future-reboot) for both services.

### Pre-shutdown review after the camera test

**15:41–15:43 EST. No local blocker observed.** The 15:22 power-off below belongs to the earlier boot.

- Verified the ext4 snapshot, owner-only permissions, pinned manifest, all 28 checksums and separate encrypted log hash. The simulator credential decrypted in memory with all four values populated. No values were displayed or used for network access. All saved state files matched the working copy byte for byte. Only the expected simulator lock was extra. Both copies of both SQLite databases passed integrity and foreign key checks.
- Dry-ran the [offline restore](#repeat-the-offline-restore-after-a-future-reboot) on the Pi with startup intercepted. Both commands matched the running units' arguments, environment settings, directories, user and restrictions. A bad manifest pin, missing database and simulated pending outcome each prevented launch.
- Both APIs were idle on three checks. No active scan, feed, fault, scheduled run, pending local outcome or unsent scan was found. Both scans were acknowledged. No database write locks, journals, WAL files or partial simulator writes were present. The gateway, simulator and child process showed zero disk bytes written across the final sample. Cloud access remained blocked, so the current Supabase queue is unknown. Recheck it before any online restart.
- No tests, package updates, queued systemd jobs, failed units, shutdown inhibitors, user timers or user/root crontabs were observed. Only PipeWire and WirePlumber held media handles. Routine temporary-file cleanup completed successfully at 15:43:19 EST. The final check confirmed the persistent snapshot and working state still matched.

### Post-boot service checks

The Pi 4 Model B booted at 15:28:12 EST. Windows could not resolve `PawPlate.local`, so SSH used the known LAN address with the saved `pawplate.local` host key. Both ports were free. The snapshot manifest, 28 checksums and private permissions passed verification. A new writable `~/.local/state/pawplate-m4/runtime-state` copy matched the preserved `state` directory. Both SQLite integrity checks passed, with two acknowledged scans, no pending outcomes, no enabled schedules and no running feeds.

| Transient systemd service | Listener | Verified after the camera test |
| --- | --- | --- |
| `pawplate-gateway-offline` | `0.0.0.0:8000` | HTTP 200 on `/status`, existing `/latest-detection` readable, UART disabled |
| `pawplate-simulator-offline` | `127.0.0.1:8014` | HTTP 200 on `/status`, both saved scans and latest result matched, Toronto schedules empty, simulated actuator ready, no faults |

Both services remained active after SSH disconnected. They **will need a manual restart after reboot**. The installed gateway and saved simulator run unchanged. Private device views excluded camera, GPIO and serial hardware. Both units block outbound `connect`, have no cloud settings and cannot load the gateway dotenv file or simulator credential. Neither service decrypted the credential. No Supabase heartbeat is expected. The simulator databases still matched the snapshot after testing.

### Camera Module 3 Wide shadow verification

**Six of six real captures passed, 15:35:08–15:35:40 EST.** Before shutdown neither camera utility saw a sensor. After reboot, `rpicam-still --list-cameras` identified camera 0 as `imx708_wide` (4608 × 2592) on the host and inside the test environment. No driver or boot configuration change was needed.

- Reverified the 44 candidate inputs at `8f64f4f`, private research release `pawplate-m3-s0` and model hashes. Pi `pip check` and five focused inference and shadow tests passed. The candidate ran in a separate scratch home with loopback-only networking, `PAWPLATE_AI_MODE=shadow`, no credentials, no UART or feeding workers and guards against cloud fallback and actuator calls. Neither restored service performed the captures. No AI deployment, cloud requests or physical feeding occurred.
- Six in-process `POST /detect-food` requests used one fixed view, logical bowl 1 and a one-second pause between requests. Each produced a distinct image hash and detection ID. The 1280 × 720 RGB JPEGs passed re-encoding and the `center-v1` quality check. The central 720 × 720 crop had mean luminance 54.2–54.7 and standard deviation 35.0–35.2. MobileCLIP-S0 FP32 Tip on CPU returned four scores and a margin for every capture. All six passed the illustrative 0.02/0.04 thresholds internally.
- Every saved result remained `unclear` with low confidence, `uncertain=true` and `food_present=false`. No candidate label or scores were exposed. Checked all six timestamped records and the latest JSON, including `GET /latest-detection` after reopening the app and in a fresh process. No partial writes or AI spend database remained. Images stayed on the Pi. The temporary test directory, captures, results and staged model were removed after verification.

| Stage (ms) | Minimum | Median | Maximum |
| --- | ---: | ---: | ---: |
| Camera including 2 s warmup | 2369.82 | 2420.97 | 2921.32 |
| JPEG processing | 41.20 | 43.41 | 228.26 |
| Local classifier | 507.83 | 509.65 | 559.54 |
| Per JSON write (12 writes) | 0.15 | 0.29 | 0.42 |
| End-to-end request | 2949.66 | 3006.11 | 3738.62 |

Startup took 749.72 ms excluding imports. The first request took 3738.62 ms. Capture dominated latency. Peak test process RSS was 268.26 MiB. SoC temperature rose from 55.5 °C to a peak of 60.9 °C. All 63 samples reported `get_throttled=0x0`. This short, unlabeled run verifies the camera path and shadow safeguards. Accuracy, threshold calibration, physical three-bowl coverage and sustained thermal headroom remain open. The December 25 continuous replay reached 78.4 °C and stopped.

## Pi preservation and service restoration · December 26, 2026

**Approved shutdown issued at 15:22:57 EST.** The Pi accepted the normal power-off request. Two subsequent checks found no SSH, gateway or ping response at the prior address. This confirms loss of network reachability. The subsequent offline restore is recorded above.

At the initial 14:59–15:02 EST check both APIs were online. By 15:15 the host gateway on port 8000 was no longer listening, before any backup work. Its cause is unknown. Port 8014 continued serving from the original memory-backed directory until the approved graceful stop. No PawPlate boot unit was found.

### Verified snapshot

At 15:17 EST the simulator from `/tmp/pawplate-m4.E0OnPZ` was preserved in `~/.local/state/pawplate-m4` on the Pi's persistent ext4 filesystem. Directories are owner-only (0700) and files are 0600. This protects against loss of RAM-backed files across reboot. It is a same-device snapshot, so loss of the Pi storage or host key still requires separate recovery.

- `backend/` contains 16 Python modules matching [5e1d4a1](https://github.com/Best-ECE498-Team/CatFeeder_UI/tree/5e1d4a1/backend) after line-ending normalization. `state/` contains the saved scans, images, detection index and both SQLite databases. Process IDs and the live instance lock were deliberately excluded.
- SQLite online backups passed full integrity checks and matched the source schema and rows. All source hashes were unchanged across copying. `source.json` records the original file hashes. `launch.json` records the historical arguments. Never use its volatile state path on restart.
- `SHA256SUMS` verifies 28 files. The recovery command below pins its hash. `simulator.cred` contains the original Supabase URL, development feeder ID, server key and remote-command setting, encrypted with systemd credentials scoped to `pawplate`. Decryption matched the live settings. A fresh read-only request using the recovered credential returned HTTP 200 for the intended feeder and three bowls. The credential and decrypted configuration never left the Pi except for normal API authentication to that project.
- A separate encrypted diagnostic log snapshot, `diagnostic-log.cred`, was verified by decrypting and comparing bytes. It is excluded from the restore set. Its ciphertext SHA-256 is `112fab1c93a48e539c2ae628bb36ec1912d2dc8c10c7fecdef8b686137f62c8f`. Keep the root-only [systemd host key](https://www.freedesktop.org/software/systemd/man/latest/systemd-creds.html) intact. Never print the credentials, copy them to Expo or commit them.

### Safety checks

**15:20–15:21 EST recheck. No observed software blocker to a coordinated shutdown.** Both samples on 8014 returned HTTP 200 with no scan, actuator ready, no active faults, no schedules or runs, two acknowledged scans, zero unsent records and zero pending outcomes. The SQLite databases passed again, with no write journals or database write locks. The lifetime simulator instance lock was expected. All source and state hashes still matched the snapshot. The documented simulator wrapper also passed first-use and repeat-use checks on a disposable copy with the final launch intercepted.

Port 8000 remained offline. Production had no unfinished detection writes, SQLite databases, journals or WAL files. Neither hardware device use nor running tests, package updates, systemd jobs, failed units, nonzero writeback or a shutdown-specific inhibitor were observed. No user/root crontabs or user timers were present. The next system timer was routine package maintenance at 18:56 EST.

Two Supabase reads found two completed commands, zero pending or running commands, one disabled schedule, two detections and no other writer locks on the four monitored tables. The heartbeat advanced through 15:21:03 EST. Routine status writes were still active at that point.

**15:22 EST final checks after approval.** The simulator was idle with no faults, active tests, hardware device users or pending outcomes. Its parent received SIGTERM and both it and its pseudo-terminal child exited. The final source and state hashes, database integrity and contents matched the persistent snapshot. Both ports were closed. Supabase still showed zero pending or running feeds, no enabled schedules and no monitored writer locks. The backup checksums and hardware idleness were rechecked, then filesystems were synced before [OS shutdown](https://www.raspberrypi.com/documentation/computers/getting-started.html#shutdown-options). Use the persistent snapshot below for recovery.

### Repeat the offline restore after a future reboot

Reconnect as `pawplate` using the saved SSH host key. Check `systemctl is-active pawplate-gateway-offline pawplate-simulator-offline` and `ss -ltnp` before starting anything. Omit the launch line for each active unit and investigate unexpected listeners. Preserve `runtime-state` across restarts. If missing or damaged, stop and reconcile with the verified `state` snapshot before recovery. Never overwrite newer work or enable cloud access to recover local data.

The following checks the snapshot and working databases before starting the transient offline units. Investigate any failure before retrying. Keep the credentials encrypted.

```sh
(
set -eu
gateway="$HOME/PawPlate/backend"
base="$HOME/.local/state/pawplate-m4"
cd "$base"
echo '566d43945d5da2507bddb8b145750e4e4f53b448c473e226aef9db6095fc0340  SHA256SUMS' | sha256sum -c -
sha256sum --check --quiet SHA256SUMS
python3 -B - <<'PY'
import sqlite3
from contextlib import closing
from pathlib import Path

results = Path("runtime-state/PawPlate/backend/results-simulator").resolve(strict=True)
for name, query in [
    ("schedules.sqlite3", "SELECT 1 FROM schedules WHERE enabled UNION ALL SELECT 1 FROM runs WHERE status='running'"),
    ("cloud-sync.sqlite3", "SELECT 1 FROM pending_outcomes"),
]:
    with closing(sqlite3.connect((results / name).as_uri() + "?mode=ro", uri=True)) as db:
        if db.execute("PRAGMA integrity_check").fetchall() != [("ok",)] or db.execute(query).fetchone():
            raise SystemExit(f"Review database integrity or pending work in {name}")
PY
start_offline() {
  unit=$1
  workdir=$2
  shift 2
  sudo -n systemd-run --quiet --collect --unit="$unit" --uid=pawplate \
    --working-directory="$workdir" -p Type=exec -p PrivateDevices=yes \
    -p NoNewPrivileges=yes -p UMask=0077 -p 'SystemCallFilter=~connect' \
    -p SystemCallErrorNumber=EPERM \
    -p "InaccessiblePaths=-$gateway/.env $base/simulator.cred" \
    /usr/bin/env -i HOME="$HOME" PATH=/usr/bin:/bin LANG=C.UTF-8 \
    PYTHON_DOTENV_DISABLED=1 PYTHONDONTWRITEBYTECODE=1 \
    "$gateway/venv/bin/python" -B "$@"
}
start_offline pawplate-gateway-offline "$gateway" -m uvicorn app:app --host 0.0.0.0 --port 8000
start_offline pawplate-simulator-offline "$base/backend" serve_simulator.py \
  --host 127.0.0.1 --port 8014 --timezone America/Toronto --state-dir "$base/runtime-state"
)
```

Verify the listeners above and HTTP 200 on both local `/status` endpoints. Check `/latest-detection`, simulator `/simulator/detections` and `/simulator/schedules` against the saved state. Confirm `PrivateDevices=yes` and `SystemCallFilter=~connect` with `systemctl show` for both units. Do not send a feed or capture request to test startup.

<details>
<summary>Historical online recovery commands — require separate approval to enable cloud access and remote commands</summary>

Do not use these commands during offline testing. The original launch paths were checked before shutdown with disposable state and private loopback networking. Confirm the offline units are stopped before switching modes.

**Port 8000.** This was offline at preservation time. Start only if the gateway is wanted and the port is free. Use the installed production environment and existing private configuration. Leave simulator variables and UART overrides unset. The isolated test disabled dotenv and used a temporary home.

```sh
cd "$HOME/PawPlate/backend" &&
  ./venv/bin/python -m uvicorn app:app --host 0.0.0.0 --port 8000
```

**Port 8014.** Confirm the old simulator is stopped, no unexpected commands are queued and the correct development feeder is selected. Remote commands were enabled in the saved configuration. Start only once. This restores a separate writable copy on first launch and reuses it thereafter. If a check fails, leave the simulator stopped and investigate. Do not reset `runtime-state` to an earlier snapshot after new work has occurred.

```sh
python3 -B - <<'PY'
import hashlib, json, os, shutil, subprocess
from pathlib import Path

os.umask(0o077)
home = Path.home()
base = home / ".local/state/pawplate-m4"
os.chdir(base)
manifest = Path("SHA256SUMS")
if hashlib.sha256(manifest.read_bytes()).hexdigest() != "566d43945d5da2507bddb8b145750e4e4f53b448c473e226aef9db6095fc0340":
    raise SystemExit("Unexpected snapshot manifest")
subprocess.run(["sha256sum", "--check", "--quiet", str(manifest)], check=True)
config = json.loads(subprocess.check_output(
    ["sudo", "-n", "systemd-creds", "decrypt", "--name=pawplate-m4", "--uid=pawplate", "-", "-"],
    input=Path("simulator.cred").read_bytes()))
state = base / "runtime-state"
if not state.exists():
    pending = base / "runtime-state.new"
    shutil.copytree(base / "state", pending)
    pending.rename(state)
results = state / "PawPlate/backend/results-simulator"
for name in ("cloud-sync.sqlite3", "schedules.sqlite3"):
    if not (results / name).is_file():
        raise SystemExit("Incomplete simulator state")
env = dict(config, HOME=str(home), PATH="/usr/bin:/bin", LANG="C.UTF-8", PYTHON_DOTENV_DISABLED="1")
python = str(home / "PawPlate/backend/venv/bin/python")
os.chdir(base / "backend")
os.execve(python, [python, "-B", "serve_simulator.py", "--host", "127.0.0.1",
                   "--port", "8014", "--timezone", "America/Toronto", "--state-dir", str(state)], env)
PY
```

Check `/status` on each intended port, the production `/latest-detection` if running, and the simulator's `/simulator/schedules` and `/simulator/detections`. Confirm the simulator stays bound to loopback, the expected records are present, the cloud heartbeat advances and no deliveries or feeds were duplicated. No feeding or capture is needed.

</details>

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

Inter is loaded with Expo Font. Run `npm ci` in `UI/` after syncing the lockfile on another machine. The local offline comparison gallery at `UI/.expo/parity/PawPlate-review.html` contains 32 Figma renders, 44 baseline and 48 updated screenshots. It is under ignored `UI/.expo/parity/` on this workstation. Keep a copy before clearing Expo caches. The gallery uses Expo Router web renders of the app screens with simulated safe areas and controlled cloud, simulator and permission data. The preview supplies native wheel offset and momentum events on web. The baseline for 14 shows the former local Settings destination. Some simulator fixtures were populated further for the second pass.

All 52 UI tests passed, including scoped connection tests, switch writes, history filtering, duplicate feed prevention and schedule editing. TypeScript, Android and iOS Expo exports, both Metro development bundle requests and `git diff --check` passed. Narrow 320 × 640 previews also exercised theme switching, filters, navigation, diagnostics expansion, disabled feeding, sheet dismissal and keyboard/wheel synchronization. There is no lint script.

No phone was attached to Metro. Verify touch handling, native keyboard avoidance, screen readers and permissions on a device. The visual pass used fixtures and did not exercise live Supabase, the running simulator or the Pi. Confirm the chooser timestamp and connection test with an assigned account during the next device pass. No deployment, push or merge was performed.

### Other pending work

1. Confirm the actual Pi UART device and service configuration, the matching STM32 firmware, and sensor validity. Then compare a phone reading with the STM32 diagnostic value and verify board-disconnect behavior while the Pi and camera remain available. [Telemetry plan](docs/plans/temperature-telemetry.md)
2. Resolve production telemetry deployment and real schedule execution before integrating the physical feeder. [Technical task and acceptance criteria plan](docs/plans/pawplate-milestones.md)
