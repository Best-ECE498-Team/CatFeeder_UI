# Phase 4 verification checklist

## Pre-PR review and retest

After owner acceptance, review of the AI extension found three issues. The following checks cover the fixes on the branch. The [acceptance counts](#final-results-by-suite) below remain the record of the earlier run.

| Finding | Fix and verification |
| --- | --- |
| Image eligibility could follow a policy enabled or reassigned after capture. | Hybrid scans now snapshot both image policies before capture and recheck them before retention or fallback. Synthetic scans reproduced a successful preview and an intercepted fallback request under changed policies. The corrected paths denied access and upload. |
| Equal global caps could conceal different input or output prices. | Enabled policies must agree on both rates and global limits. Each rate mismatch previously allowed a mocked highlight. Both now block dispatch and suppress a conflicting reservation estimate. Restoring matching terms restores availability. |
| Remote schedule edits sent `bowl_id` without a column grant. | New schedules still select a bowl. Edits display the existing bowl, filter by its ID and send only time, time zone and enabled state. In a disposable database the old update failed with `42501`. The revised update succeeded for three disabled schedules across two owners and left no feed requests. The test rolled back. No grants changed. |

**Branch retest** ran 66 UI tests, 51 Windows backend tests and four in-memory SQL scripts. All 121 passed with zero failures and zero skips. The UI schedule test now checks the edit payload. The backend added two bowl analysis tests and one settings test, bringing those modules to nine and six respectively. The separate schedule permission probe is excluded from the count. TypeScript, both native exports, the private bundle verifier and dependency checks passed. Both Hermes bundles included the four gateway endpoints and excluded QA markers.

Linux, browser, hosted and device evidence below comes from the acceptance run. The retest used intercepted services and synthetic images. It involved no hosted writes, live provider requests, Pi access or physical capture. The [accepted deferrals](#accepted-deferrals) still apply.

## Milestone 4.13 final acceptance

**Milestone 4.13 and Phase 4 closed December 28, 2026 (Toronto).** The owner accepted the [deferrals](#accepted-deferrals) after reviewing the results. Phase 4 acceptance covers the app and the tested integrations. It does not authorize Phase 5 work, production deployment, hardware use or more paid requests. Earlier entries below describe the state at the time of each test.

Candidate `20261227-AI_Extension` at `3665ffd` plus the working tree. The 167 non-Markdown files under UI, backend and Supabase migrations, pending SQL and tests had fingerprint `6a0e609c848aa0d7fe6ac88fd8a6b168b7222e881e27658ea3211ebe3e87c2c2`. For each sorted Git-listed path (tracked or untracked, existing, non-ignored), hash the UTF-8 path with forward slashes, a NUL and the binary SHA-256 of its bytes into a single SHA-256 digest.

### Final results by suite

Counts below are final outcomes for this candidate. A SQL case is one script in one environment. Web cases count screen or interaction scenarios, including the same screen at different sizes. Retests and previous milestone runs are excluded.

| Suite | Passed | Failed | Skipped | Coverage |
| --- | ---: | ---: | ---: | --- |
| UI · `npm test` | 66 | 0 | 0 | Node reported zero cancelled and zero todo |
| Windows backend | 48 | 0 | 0 | Private model and intercepted provider, Auth and cloud transport |
| Linux simulator | 43 | 0 | 0 | All nine modules listed in AGENTS.md, including real pseudo-terminals |
| Linux outage and restart | 1 | 0 | 0 | Local cloud fixture, lost replies and persisted outcomes |
| Local PostgreSQL in PGlite | 4 | 0 | 0 | Authorization, remote commands, owner isolation and activity/notification scripts |
| Hosted PostgreSQL | 1 | 0 | 0 | Only the approved rollback-only [owner isolation script](../../supabase/tests/phase4_owner_isolation.sql) |
| Live two-login script | 0 | 0 | 1 | `UI/tests/cloud-authorization.mjs` needs two real logins and writes beyond rollback-only approval |
| Web at 390 × 844 | 48 | 0 | 0 | 15 references plus keyboard mode in both themes and 16 local variants |
| Web at 320 × 640 | 48 | 0 | 0 | Same matrix with compact interactions |
| AI web interactions | 12 | 0 | 0 | Bowls, History and Settings at two widths in both themes |
| Offline and recovery web checks | 4 | 0 | 0 | Disconnected cloud, healthy simulator, stale fault and eligible recovery |

**Python inventory.** All 92 distinct test methods in 20 modules matched the verbose unittest results. Both the module list and the runner summaries were checked. The following are subdivisions of the three Python rows above. All have zero failures, errors and skips.

| Platform | Modules and passing method counts |
| --- | --- |
| Windows | `test_pawplate_inference` 4, `test_ai_detection` 6, `test_ai_fallback` 8, `test_simulator_cloud` 6, `test_simulator_commands` 2, `test_push_notifications` 2 |
| Windows | `test_bowl_analysis` 7, `test_ai_history` 5, `test_feeder_assistant` 3, `test_ai_settings` 5 |
| Linux | `test_fault_recovery` 6, `test_power_monitoring` 4, `test_thermal_monitoring` 4, `test_integrated_detection` 4, `test_feeding_schedules` 4 |
| Linux | `test_manual_feeding` 4, `test_bowl_positioning` 6, `test_simulate_telemetry` 5, `test_temperature_telemetry` 6, `test_simulator_offline` 1 |

The private S0 release verifier, TypeScript, iOS export, Android export and Git whitespace checks passed. Both Hermes bundles contained the AI controls without QA markers. The Supabase client's literal key prefix was verified in the disassembly. No live key was needed. The hosted CLI dry run was **blocked** before planning SQL. These are build and operational checks, separate from test counts. The standalone physical capture utility `test_capture_analyze.py` has no unittest cases and was deliberately not invoked.

**Reproduction.** Use the [project commands](../../AGENTS.md) and [AI verification guide](../../backend/AI_INTEGRATION.md). Windows used Python 3.13.17 and the verified private bundle. The approved temporary WSL 2 environment used a checksum-verified Alpine 3.23.8 root image, Python 3.12.16, FastAPI 0.121.2, Uvicorn 0.51.0 and HTTPX 0.28.1. It ran the nine Linux modules and then `test_simulator_offline` with dotenv disabled, no AI mode override, an empty test home and a loopback simulator. The distribution and image were removed after both suites exited zero.

### Hosted boundaries and migration parity

The connector ran one approved transaction under the hosted schema. Two synthetic users had three development feeders split two to one. The test set the authenticated role and transaction-local claims. It checked exact assigned feeder sets, selected bowls, observations and disabled schedules, one created event per schedule and one fault for repeated observations. It checked both directions of cross-account denial for reads, edits and deletions. Reassigning the third fixture left its former owner with no accessible data. No feed requests were issued.

Independent queries before and after rollback found zero fixture users, feeders, bowls, schedules, observations, events and requests. No real account was changed. The gateway and UI regressions additionally exercised owner rechecks, transfer, denied scopes, signed-out states and clearing prior feeder data. A real second Auth session was unavailable.

The [migration reconciliation](phase4-activity-migration.md#local-reconciliation) matched all three active filenames and SQL bodies to the unchanged remote ledger. Push remains outside the deployment directory. The four SQL tests used an in-memory PGlite 0.6.4 database with modeled Auth roles. Only the notification test required loading the pending SQL, locally. On the first run the notification fixture failed with 42501 because it supplied a schedule ID without an INSERT grant for that column. The fixture now uses the returned ID. No privilege was widened. All four scripts passed together afterward.

### Visual and interaction evidence

All [15 design screenshots](#figma-reference-inventory) were retrieved and compared with the browser preview. The isolated preview used current screen components, synthetic workspace and telemetry, intercepted requests, and a browser time-picker adapter. Sign-in, selection, empty state, schedule list/editor, diagnostics, account, feed confirmation and pending sheets retained the reference hierarchy. Bowls, History and Settings include the approved AI extension. Stale and disconnected data are distinguished. Unsupported notification options stayed disabled. Recovery was absent for healthy and stale data. Eligible recovery issued exactly one intercepted simulator request and did not restart feeding.

An initial preview build missed the stylesheet transformation. Rebuilding the harness with a separate cache version and one Metro worker restored it. The pending-state fixture also needed the selected feeder's actual test UUID, and the compact notification check needed to expect an unsupported web device. The corrected cases passed at both sizes. The 12 AI scenarios exercised unavailable, loading and restored states. No horizontal text overflow was reported. Browser checks do not establish native behavior.

### Accepted deferrals

| Item | Reason and next evidence |
| --- | --- |
| Two real Auth sessions and remaining phone actions | No second login was available. Repeat sign-in, cold restore, feeder switching and unassigned state on a phone with authorized accounts. Use an isolated simulator for native feed interruption, schedule mutations in both modes, time zone differences and guarded recovery. |
| Android and assistive technology | Android hardware and TalkBack were unavailable. The owner made iPhone VoiceOver optional. Larger Text fixes and Reduce Motion passed on iPhone. |
| Native push | Expo Go cannot validate delivery. A configured development build, approved push deployment, device permission and delivery checks are still required. No notification was sent. |
| CLI connectivity | IPv6 prevented a direct database plan. Use an authenticated IPv4 pooler for a no-op dry run before any future deployment. No ledger edits or migration replays. |
| Stage C and hardware | No commissioned hybrid capture. Preserve the [camera gates](#stage-c-camera-readiness), research rights and separate data and spending approvals. Sustained testing belongs to Phase 5 and independent installed-camera and physical safety validation to Phase 6. |

## Stage B history highlight

**December 28, 2026 · Milestone 4.13.** The existing owner signed in through masked Windows prompts. The desktop mounted the real History and Settings routers in process. It verified the feeder and owner against both previous read-only test ledgers and confirmed the hosted feeder was a development feeder. Reads and schedule changes used the owner's bearer session, normal Supabase Data API and publishable key. No service key, simulator command, Pi connection or new account was used.

The first check found no eligible activity. A 7- or 30-day summary can contain counts and still be stale when the newest qualifying activity is over 24 hours old. Fresh requests alone are insufficient when all three highlight counts are zero. The first conditionally approved schedule remained disabled, was deleted and produced no tied feeding request. It left no audit events. A follow-up query without a time filter returned zero schedule events for the owner and the server clock agreed within two seconds.

The [migration review, deployment and rollback rehearsal](phase4-activity-migration.md) explains the missing trigger. After reviewing the impact, the owner separately approved only the activity migration and one additional disabled schedule. Immediately before the second insert, all three windows were still stale. The owner path created and deleted the same disabled row, matching its generated ID and field values. The original schedule list was restored and there were zero requests associated with that schedule. The new trigger recorded two distinct server-timestamped events, created then deleted, both referencing that row. The latest gateway timestamp matched the deletion. Both schedule approvals are used. No events were manually inserted or retimed.

| Range | Before either test · scans / requests / completions / schedule changes | After installation and second test | Fresh after test |
| --- | --- | --- | --- |
| Past 24 hours | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 2 | Yes |
| Past 7 days | 2 / 2 / 2 / 0 | 2 / 2 / 2 / 2 | Yes |
| Past 30 days | 2 / 2 / 2 / 0 | 2 / 2 / 2 / 2 | Yes |

The two audit records describe one disabled schedule's lifecycle. They establish neither feeding nor consumption. The 24-hour window has just one nonzero eligible count. The desktop sign-ins for the initial check, audit follow-up and second schedule ended with local-scope HTTP 204 sign-outs. These steps used no provider key or paid call.

### Single approved desktop highlight

The owner separately approved one model availability check and one 24-hour desktop highlight at standard rates up to US$0.31 with no retries. One desktop sign-in failed with HTTP 400 before reaching the key prompt or creating any reservation. The next sign-in succeeded. The independent owner read confirmed the two matching schedule audit records. The normal gateway rechecked eligibility before dispatch. The desktop used an in-process FastAPI worker with no camera provider, command routes or public listener. The earlier iPhone test covered summaries and the assistant. This paid highlight was desktop-only.

The model lookup returned HTTP 200. Only global Cloud AI and insights were enabled in the isolated ledger. The gateway reserved US$0.301152 and sent the fixed prompt and three counts (0 scans, 0 completions, 2 changes) once to `gpt-5.4-mini-2026-03-17` with `store=false`. No event text, identifiers, timestamps or images went to the provider. [Provider retention rules](https://developers.openai.com/api/docs/guides/your-data) still apply.

The provider and `POST /feeding-insights` both returned HTTP 200. Gateway handling took **2.238 seconds**. The selected `changes` highlight matched both source events and the summary's latest timestamp was unchanged. At [standard rates](https://developers.openai.com/api/docs/models/gpt-5.4-mini), 78 input and 13 output tokens reconciled to **117,000 nanodollars (US$0.000117)**, zero held. This is a gateway estimate from provider usage. There was one request and no retry.

The policy was removed, all grants were revoked and refresh showed revision 2 with all permissions off. Desktop sign-out returned 204. Independent read-only integrity checks passed for all three desktop and phone acceptance ledgers. Each has one settled entry, no hold and no halt. Preserve the history ledger and one-use marker in `%LOCALAPPDATA%\PawPlate\acceptance\history413`. All single-call approvals are exhausted.

### Desktop verification

The private model bundle passed verification. All 48 Windows backend tests passed, including explicit stale and zero-count POST suppression and denial of image analysis outside hybrid mode. All 66 UI tests and TypeScript passed. A separate intercepted provider test verified the expected count selection, one-use guard, reconciliation and revocation. No new mobile build or Linux run was performed for this follow-up.

## Stage C camera readiness

**December 28, 2026. Live camera analysis cannot safely pass under the current 4.13 evidence.** The [isolated Pi work](phase4-ai-integration.md#shadow-pipeline) exercised capture and shadow inference. Six dark frames failed the quality gate and the lit camera runs used one stationary empty bowl. Replayed files and provisional score margins cannot establish accuracy or privacy on an installed feeder.

1. Follow the [commissioning requirements](../../backend/AI_INTEGRATION.md#before-hardware-use). Confirm model and reference rights for the intended use, camera permission and separate staging approval. Validate installed framing, privacy, lighting and focus. Freeze the crop and ordered margins on a labelled calibration set. Obtain team acceptance against an independent holdout covering all four classes, ambiguity and the three bowl positions. Check latency, sustained thermals, memory and coexistence. Phase 5 covers sustained load and Phase 6 retains independent physical validation.
2. Only commissioned hybrid operation with a working local provider can supply the [capture](../../backend/bowl_analysis.py). The gateway must remember it under a valid owner/feeder analysis policy at capture time. It must still be the latest capture in that process, less than 300 seconds old, unchanged and acceptable to the image quality check. Restarting the worker, substituting a saved file or reusing a shadow result cannot qualify it.
3. A future live test needs a trusted private HTTPS gateway, current owner verification, Cloud AI and separate bowl-analysis permission, explicit confirmation for that image, approved data handling, a healthy provider, verified rates, limits and fresh spending authorization. Text permissions and the previous temporary certificate provide none of those approvals.

The desktop tests used generated images and intercepted provider calls. Preview and submission both returned 503 outside hybrid mode even with a remembered fixture. No new Pi access, real camera capture, image upload, actuator operation or commissioning change occurred. The positive live check stays open.

## Private HTTPS gateway on iPhone

**December 28, 2026 · interim phone acceptance.** The owner approved a temporary desktop gateway and isolated settings storage for the existing account and feeder. The earlier desktop request did not authorize another paid call.

### Setup and offline checks

- Branch `20261227-AI_Extension` at `3665ffd` plus the working changes, UI fingerprint `70134543b4c5`. Windows used Python 3.13.17, FastAPI 0.139.0, Uvicorn 0.51.0 and HTTPX 0.28.1. The temporary worker mounted the real application routes without starting the Pi application or hardware workers.

- The main project ran from `UI/` in Expo Go LAN mode on port 8413. The iOS bundle returned HTTP 200 with the private HTTPS origin, the hosted public configuration, no QA identities and a disabled direct Pi address.
- A single Windows FastAPI worker on a private LAN address accepted only the test phone and desktop. Its two-hour certificate covered the desktop IP. The signing key was never written to disk. The owner confirmed the SHA-256 fingerprint and enabled temporary trust. The public certificate download was closed before connecting the app.
- The initial gateway allowed only `GET /ai-settings`, `POST /ai-settings` and `GET /feeding-insights`. It checked the bearer session, the original owner and the assigned feeder. The prior ledger supplied the binding read-only. A separate user-only directory held the test ledger. Provider credentials, policies, access logs, redirects, response caching, camera and command routes were disabled.
- Desktop probes verified certificate and IP matching, rejection without CA trust, missing credentials, wrong host and feeder, blocked routes and no caching. With synthetic identities and intercepted transport, the test also covered conflicting revisions, owner mismatch, three date windows, outage and recovery, revocation and zero upstream POSTs.
- The private bundle passed verification. All 46 backend tests, 66 UI tests, TypeScript and offline Android and iOS exports passed. Neither release bundle contained the temporary origin or QA markers. No changes to shipped UI or production services were required for this setup.

### Authenticated phone reads

The owner confirmed that all five settings were initially off and that all three summaries loaded. The desktop recorded successful HTTPS requests from the approved phone. Times below measure gateway handling, including hosted ownership checks, and exclude phone rendering.

| App action | Gateway result | Time |
| --- | --- | --- |
| Load AI settings | GET /ai-settings returned 200 | 494 ms |
| Show insights for 24 hours | GET /feeding-insights with days=1 returned 200 | 469 ms |
| Show insights for 7 days | GET /feeding-insights with days=7 returned 200 | 659 ms |
| Show insights for 30 days | GET /feeding-insights with days=30 returned 200 | 803 ms |

These reads used the hosted owner session and no model calls. The grant and spend database was initially empty. The previous desktop ledger retained its one reconciled entry with no hold.

### Permissions and recovery

The owner enabled Cloud AI and Feeder assistant only. Save returned 200 in 369 ms. Refresh returned 200 in 336 ms and the phone matched the isolated ledger at revision 1. All paid routes were still blocked. A controlled HTTP 503 on the test gateway made the settings unavailable and removed the editable switches. After service restoration, Load AI settings returned 200 in 330 ms with the saved choices intact. No permissions or spend changed during the interruption.

The owner then separately authorized a model availability check and one iPhone question, “What is in bowl 2?”, with a US$0.31 ceiling at standard rates and no retries. The temporary test limited the action to the approved phone, account, feeder, question and 30-day interval. Synthetic checks exercised the one-attempt restriction, consent, independent comparison and settlement before activation.

### Single approved iPhone question

The model availability check returned 200. The owner entered the key through a masked desktop prompt. The gateway used `gpt-5.4-mini-2026-03-17` at [standard rates](https://developers.openai.com/api/docs/models/gpt-5.4-mini), reserved US$0.301152 and sent only the normalized question and topic instructions with `store=false`. [Provider retention rules](https://developers.openai.com/api/docs/guides/your-data) still apply. No feeder records, owner identifiers or images went to the provider.

The iPhone sent one `POST /feeder-question` over HTTPS. Gateway handling took 2.688 s including the independent owner-scoped lookup and returned HTTP 200. The response and stale flag matched the latest saved Bowl 2 scan from the separate Bowls query. The owner saw the answer with a stale-record warning. This confirms retrieval of a saved observation, not the bowl's current physical contents.

The isolated ledger recorded one settled assistant request at 131,250 nanodollars (US$0.00013125), zero held and no halt. This is an estimate from reported usage, not an invoice. The one-use policy was removed and the attempt marker retained. This approval is exhausted. No retry, image analysis or paid highlight was authorized.

### Revocation and cleanup

The owner confirmed the usage display matched the ledger, turned off both permissions and verified all five switches were off after refresh. Revocation returned 200 in 264 ms and refresh returned 200 in 263 ms. The isolated ledger reached revision 2 with all grants off. After shutdown both ledgers passed integrity checks with one settled entry each and no holds.

The temporary HTTPS and certificate download listeners stopped. The desktop certificate, server private key, QR file and temporary test scripts were removed. The owner removed the iPhone certificate profile and confirmed it no longer appeared in the trust list. Expo Go returned to the main LAN project on 8413. A fresh iOS bundle returned 200 with hosted Supabase and without the private gateway or QA configuration. AI availability requires another authorized gateway session. Production services, Pi, actuators and hosted feeder records were untouched.

**Scope at the end of the iPhone run.** The temporary iPhone HTTPS integration passed for the existing owner. See the later [Stage B history check](#stage-b-history-highlight) and [Stage C assessment](#stage-c-camera-readiness). Hosted account and feeder isolation, Android and TalkBack, push delivery and the outstanding [manual matrix](#manual-matrix) checks remain open. The owner made VoiceOver optional. No permanent gateway was deployed and Phase 5 has not started.

## Hosted owner and desktop gateway

This earlier run was separate from the [private iPhone HTTPS test](#private-https-gateway-on-iphone). The two authorizations and their ledgers are distinct.

**December 28, 2026 · interim desktop acceptance.** The existing owner authorized one desktop backend and one live question. Supabase Auth, the owner check and record reads used the hosted project and the owner's bearer session with its publishable key. FastAPI mounted the four application routers in process on Windows. No public listener, Pi worker, camera, actuator or deployment was involved. Both temporary desktop sessions signed out with local scope (HTTP 204). The first run used no provider credentials.

| Milestone | Observed with the hosted owner |
| --- | --- |
| 4.8 | The same scoped query as Bowls returned three positions and two latest scan records. Hosted telemetry does not report the classifier mode. Mode and commissioning tests remain in the isolated evidence. |
| 4.9 | The gateway returned 503 for missing eligible capture and 403 for a declined submission. No image was read or sent. A successful live analysis needs a commissioned hybrid capture under five minutes old and separate approval. |
| 4.10 | Authenticated summaries matched independent read-only aggregate queries. Past 24 hours had no activity. Both 7 and 30 days had two scans, two requests, two completions and zero schedule changes. All three windows were stale. The six GETs took 0.37–0.70 seconds. A 30-day POST returned counts with no highlight or provider call. |
| 4.11 | Owner-scoped fact lookups returned activity, Bowl 2, connectivity and schedules. The first three were stale. The gateway blocked an action request (422), missing consent (403) and absent provider policy (403). The single live question and accounting are detailed below. |
| 4.12 | The private test ledger started with grants off. Save, refresh, stale revision rejection (409), revoke and usage reporting passed. The three GET routes rejected a missing session (401) and an unconfigured feeder ID (403). Only one real account and feeder were authorized. These denials do not cover a signed-in non-owner. |

### One approved provider request

The user replaced the initial US$0.05 ceiling with **one question up to US$0.31** at standard rates. The gateway requires the full US$0.301152 reservation. The operator confirmed pricing and supplied the key through a masked desktop field. A model metadata check returned HTTP 200. The fixed `gpt-5.4-mini-2026-03-17` snapshot received the normalized question “What is in bowl 2?” and topic selection instructions with `store=false`. No owner identifiers, images or records were included. The gateway used the selected topic to retrieve the answer itself.

The single question returned HTTP 200 in 2.06 seconds. Its complete answer and stale flag matched the independent Bowl 2 query made before dispatch. The usage route showed one reconciled request at **131,250 nanodollars (US$0.00013125)** with zero held. This is the gateway's usage calculation, not a provider invoice. Reopening the persistent ledger confirmed one settled entry, no halt, all permissions off and no remaining policy file. The temporary sign-in helper was removed. No retries or further requests are authorized.

### Candidate and remaining checks

- Branch `20261227-AI_Extension`, HEAD `3665ffd`, UI fingerprint `2d6a08f71c54` using the method below. Python 3.13.17, FastAPI 0.139.0, HTTPX 0.28.1 and ONNX Runtime 1.23.2. The private S0 archive and extracted bundle passed integrity verification. All 46 desktop backend tests passed without skips. The Linux pseudo-terminal suite was unavailable on this desktop. Earlier Pi evidence is [recorded separately](phase4-ai-integration.md).
- The History regression reproduced an old summary surviving a valid POST with a null highlight. The fix displays updated counts, rejects zero-count highlights and keeps stale summaries ineligible. Home uses a hint for schedule navigation so the visible schedule and unconfirmed warning form the accessible name.
- Figma History, Settings and offline Home informed the layout checks. At 320 × 680 with 135% browser text, all five tab labels fit in both Grass themes. Compact Home stacks readings and reduces the heading size. The web accessibility tree included the saved schedule and offline warning in the button name. Switching to Bowls removed that button from the accessible screen. Isolated web checks also covered the five switches, saving and refreshing, consent, results, highlights, questions and changing feeders. Browser scaling does not establish native Dynamic Type behavior.
- All 64 UI tests, TypeScript and Android/iOS exports passed. Both release bundles contained the AI controls without QA markers. The Expo SDK 58 iOS development bundle served from `UI/` on port 8413 included the hosted configuration and latest changes without QA identities. That bundle had no trusted HTTPS AI origin. The [later iPhone test](#private-https-gateway-on-iphone) used a temporary endpoint.
- Native accessibility, Android hardware, native push, real multi-account and multi-feeder isolation, and the successful live photo and counts paths were pending at the end of this earlier run. Independent physical food validation stays in Phase 6.

### December 28 · Native accessibility retest

Port 8413 was idle on resume. Restarted the main Expo Go project from `UI/` with hosted Supabase, a disabled local API address and no AI origin. The desktop fetched the LAN iOS bundle (HTTP 200) and verified hosted public configuration and absence of QA feeder names and gateway markers. The UI fingerprint remained `2d6a08f71c54`. All 64 UI tests and TypeScript passed again.

**Larger Text passed on the owner's iPhone.** The phone connected after restarting Expo with `--lan` in place of `--offline`. The owner reported that the other pages looked good and confirmed both fixes below with Larger Text enabled. The exact slider position was not recorded.

| Screen | Initial observation | Confirmed on retest |
| --- | --- | --- |
| History | Event times wrapped. | Timestamps stay together. The time can grow past 60 points and the details can move below it as a group. |
| Hardware diagnostics | Labels and values stayed side by side. | Readings stack below their labels at the same compact layout threshold as Home. |

Both regression checks failed on the original styles. UI fingerprint `70134543b4c5` passed all 66 UI tests, TypeScript and offline Android and iOS exports. The LAN iOS bundle contained both changes.

**Reduce Motion passed on iPhone in Expo Go.** The owner reported that the app behaved as expected with Reduce Motion enabled. This walkthrough did not measure release-build performance.

**VoiceOver is optional for 4.13.** The owner could not run it on this iPhone and chose to proceed without it. Native focus and announcements remain unverified.
If tested later, check that Home reads the schedule and offline warning together. Switch to Bowls and check that the selected tab is announced and Home content leaves the focus order.

### iPhone navigation and schedule drafts

The owner confirmed all three checks in the main Expo Go app on December 28.

| Check | Observed result |
| --- | --- |
| Back navigation | Hardware diagnostics returned to Home or Settings according to the entry point. Notification preferences returned to Settings. |
| Time entry | Typing `14:30` in Keyboard mode selected the same time on the wheel. Scrolling in both directions kept the sheet open. Selecting `16:45` on the wheel carried back to Keyboard mode. |
| Dismissal | Cancel left the schedule list unchanged. Reopening Add schedule showed a blank time. Swiping down from the top dismissed the sheet. |

This was a draft-only walkthrough. Saving, toggling, deleting and executing hosted schedules remain outside this result.

### iPhone visual walkthrough

**Passed on December 28.** The owner reviewed Home, Bowls, Schedule, History, Settings, Hardware Diagnostics, Notification Preferences and Add Schedule in both light and dark mode in Expo Go. The owner reported no issues with spacing, readability, icons, clipping, bottom navigation or theme switching. This covers the eight signed-in screens and states viewed on the phone. A full comparison against all 15 Figma references remains open.

### iPhone History filters

**Passed on December 28.** The owner confirmed that Feeding, Scans and Alerts showed the expected records or empty results for Past 24 hours, Past 7 days and Past 30 days. The walkthrough used existing hosted records. Testing schedule changes and repeated faults on a disposable feeder remains open.

## December 28 · AI redesign and Expo Go retest

This retest supersedes the December 27 switch and feeder-change gaps. The [light](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=9-3) and [dark](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=47-4362) Figma frames supplied the surrounding layouts for Bowls, History and Settings. The AI controls extend them using Grass, Inter, PawPlate icons, 18-point gutters, grouped rows and 44-point actions. The [offline dashboard](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=10-4) now keeps a compact cat and shows the last report date. The Figma source is unchanged.

| Surface | iPhone evidence |
| --- | --- |
| Main app with hosted owner | The owner confirmed all four screens, saved history and expected AI unavailability without a trusted gateway. Home distinguishes stale telemetry from an unavailable cloud connection. The owner confirmed the cat and warning together after the fix. |
| 4.8 · classification | The isolated local address produced Shadow and Unclear for Bowl 1. Returning to cloud worked. |
| 4.9 · bowl analysis | In dark mode the user checked capture metadata and declined. Simulated submission and uncertain results were exercised on desktop. |
| 4.10–4.11 · History | The user opened and closed insights, selected a topic without sending, edited the draft and received the simulated reply. Switching to QA Office cleared the Kitchen answer and showed no records. |
| 4.12 · Settings | All five switches were visible. Cloud AI and Feeder assistant saved with a checkmark and survived refresh. No hosted grants changed. |

### Reproduce the isolated walkthrough

Run one server from `UI/`. Stop normal development before using `npm run qa -- --port 8413`. Reopen Expo Go and choose QA Kitchen. No credentials are needed. Save Cloud AI plus the relevant purpose in Settings before requesting a simulated answer, image analysis or highlight. QA Office has stale telemetry and empty activity. The isolated local address must read `https://local.qa.invalid`. Stop QA and restore the normal configuration afterward. The single LAN preview was returned to the main app.

The launcher strips public configuration and swaps the session, storage and network transports in development. Review identified a possible POSIX dotenv override in Metro. The final QA resolver excludes dotenv and binds the local API directly to a fixture with no network fallback. Tests exercise conflicting origins, Windows and POSIX path forms, grant revocation, feeder isolation and release substitution rejection. The phone run used the verified Windows configuration. A full POSIX run remains unverified.

### Verification evidence

- Final UI fingerprint `261608a5e5e3` is the first 12 SHA-256 hex digits of concatenated bytes of sorted modified and untracked non-Markdown UI files against `3665ffd`. From `UI/`, `npm test` passed 64/64 with no skips, `npx tsc --noEmit` passed and both offline Expo exports passed. Android and iOS release bundles contained the AI features and no QA names, identities or fixture origins.
- Compared iOS development modules after removing Metro module numbers and dependency lists. All five AI components, shared design module, cloud dashboard and history, four tab routes and compiled stylesheet matched. The stylesheet contained both switch dimensions. The main LAN bundle had the public Supabase configuration and no QA fixtures. The QA LAN bundle omitted both hosted values.
- Expo web touch checks passed at 390 × 844 and 320 × 680 in Grass light and dark. Checked permission persistence, decline, consent, results, highlights, questions, local mode, switching feeders and all four cat assets on stale Home. A forced 135% browser text pass at 320 pixels found no horizontal overflow in the AI content. Schedule and Settings tab captions still truncate under that artificial stress.
- Desktop regressions covered review changes after the initial phone walkthrough. Reverting all choices disables Save. Summaries lose highlight eligibility as records age beyond a day. Stale reported camera modes require a manual refresh before a new scan. These edge cases and the final transport isolation change were verified on desktop.
- VoiceOver, native larger text, TalkBack, physical Android, release motion measurements, hosted multi-owner testing, native push and a live trusted AI gateway remain unverified. No paid requests, Pi access, production changes or actuation. Keep independent physical validation in Phase 6.

## December 27 follow-up · hosted account and Expo Go

The earlier [isolated integration report](phase4-ai-integration.md) covers the camera, desktop mock gateway, Pi and first local iPhone run. This follow-up covers the signed-in app. The working tree is based on `3665ffd` on `20261227-AI_Extension`. Android hardware was unavailable. Phase 6 physical validation is deferred.

| Check | Result on the iPhone or hosted project |
| --- | --- |
| 4.0 · account and restoration | Passed for the existing owner. The assigned dashboard opened, Test connection succeeded, force-closing Expo Go restored the same feeder without another login, and sign-out followed by a cold reopen showed Welcome back with no feeder data. |
| 4.0 · other owners and feeders | Blocked on hosted fixtures. Read-only aggregate checks found one assigned feeder and no confirmed unassigned account. All six feeder data tables had RLS enabled, authenticated SELECT and no anonymous SELECT. No new accounts, assignments, records or policies were provisioned. Synthetic scope tests remain separate. |
| 4.1–4.3 · commands and history | The owner saw records under Scans and Feeding in Past 30 days. Read-only counts showed two scan events and two completed requests. No real feed or schedule was submitted. Automated confirmation, retry, picker and schedule checks ran locally. |
| 4.4 · notifications | Passed Expo Go restriction. The development build notice and disabled switches were visible on the device. Push delivery and registration are blocked. The hosted notification device table was absent. A separately authorized migration and configured development build are required before delivery tests. |
| 4.6 · stale and offline | Passed. The last hosted heartbeat was Dec 26 at 15:22:31 EST, older than the 20-second freshness limit. Home distinguished stale status from loss of cloud connectivity. The owner reported saved readings through network loss and recovery to the stale state after Retry. Offline Pi services were left alone. |
| 4.8–4.12 · hosted availability | Settings correctly reported AI unavailable without a gateway. Hosted sign-in and AI availability are separate. No trusted HTTPS origin was available. The user selected isolated fixtures. No paid calls, credential forwarding, uploads, permission writes or provider activation. |
| 4.9–4.11 · isolated iPhone | Passed the scripted QA Kitchen check of the capture metadata and Decline flow, Show insights, and an assistant question using the keyboard. No images or questions left the fixture. |
| 4.12 · permission controls | Failed on the first iPhone QA run. The user could not see switches or confirm a save. Corrected and checked on desktop and in compiled iOS styles. Final native interaction and switching to QA Office remain unconfirmed. |
| 4.5 / 4.7 · accessibility and layout | Partial. The user could not run VoiceOver or larger text. Automated announcements and desktop layouts passed except for tab ellipses in the forced 135% text check at 320 pixels. TalkBack and Android hardware were unavailable. Native sign-off is open. |

The signed-in server ran from `UI/` on port 8413 with only the app's public Supabase settings, the development CLI identity and no analysis URL. Secrets and account identifiers are excluded from the report. The second, separate Expo Go project on port 8414 used QA Kitchen and QA Office, a synthetic session, mocked telemetry and a memory-only transport. Its bundle was checked for absence of the hosted configuration. No fixture code belongs in a release.

### Fixes and verification

The follow-up candidate fingerprint is `4613f94ff7f1` using the [same method](phase4-ai-integration.md). From `UI/` the final `npm test` run passed 62/62, TypeScript passed and both native exports passed in offline mode. The clean desktop backend rerun with the [private bundle](../../backend/AI_INTEGRATION.md#verify-without-hardware) passed 46/46 with intercepted transports and no skips. The 90 Pi tests belong to the preceding integration run. This UI follow-up did not access the Pi.

- A failed push registration cleanup previously prevented both sign-out buttons from calling local sign-out. The app now bounds cleanup to five seconds including storage lookup, aborts an outstanding DELETE and warns if removal is unconfirmed. Tests cover thrown and stalled lookups, late resolution and both entry points. The local Supabase session scope is preserved.
- Foreground resume and token refresh now recheck the owner's feeder list. A successful read removing the selected feeder clears its selection. A failed read retains the previous list with failure state. The regression simulates outage, revocation and reassignment.
- Auth and AI panels now announce asynchronous outcomes on iOS when active and focused. The assistant announces availability without speaking private answer content automatically. The settings panel distinguishes unsaved edits from a fresh load. Automated tests verify focused and background-screen behavior, avoid duplicate completion announcements and cover pending controls. Android keeps live-region behavior.
- The initial hosted walkthrough preceded the final fixes. The follow-up iPhone fixture used updated AI panels, an in-memory owner and intercepted gateway responses. The exact five-second failure path, token refresh and assignment revocation were exercised in the test harness.

### UI issues found during the walkthrough

The project on port 8413 is the main app. Expo Go can list it as **Cat Feeder**. Home is the main signed-in page. Only the main server remained available after testing. The QA copy was temporary and its synthetic controls cannot enable real AI.

- The nested QA copy had a broken PanelUI source path. Its compiled stylesheet lacked the track and thumb classes. After pointing the QA copy to the installed package, the iOS stylesheet included the 48 × 28 track, 20 × 20 thumb and padding. The compiled theme hash matched the main project. The main stylesheet already had the correct source path.
- The Bowls screen gave sibling feeding and analysis controls the same owner and feeder key. A regression reproduced that collision with both panels loaded. The analysis key now has its own prefix.
- The original success text was far above Save permissions. Switch rows now show On or Off and use contrasting tracks and thumbs. A checkmark and confirmation replace the save action after a validated response. Editing again restores the action. The server availability line is separate from the owner's permission.
- Local intercepted-browser checks reran all 12 Bowls, History and Settings combinations at 390 × 844 and 320 × 640 in both themes. Checked loading, failed requests, recovery and expanded states. All five Settings switches rendered. Both changed permissions persisted across a fixture refresh. Confirmation remained within the viewport. Screenshots captured in the ignored desktop verification directory are fixture evidence only.

## Manual matrix

See the [December 27 AI integration results](phase4-ai-integration.md) for the iPhone Expo Go outage and recovery, desktop layouts, regressions, physical empty-bowl checks and remaining work. Keep the checks below open unless the named environment and behavior were exercised.

Perform phone testing on iOS and Android after the candidate is approved. Use two test accounts and at least two authorized development feeders, plus a local-only simulator on a separate test endpoint. Record the app revision, simulator scenario, platform, accessibility settings, and actual results.

To test self-registration, tap **Create an account** on the sign-in screen and use an email address you can receive mail at. If the app asks for email confirmation, open the link and then return to PawPlate to sign in. If the email is missing, try **Resend confirmation email** after registration or after sign-in reports that the email is unconfirmed. Verify the new account initially shows **No feeders assigned to this account**. Assign only the approved development fixture before testing cloud controls.

| Milestone | Check on the device | Expected result |
| --- | --- | --- |
| 4.0 | Sign in, choose a feeder, switch to the other feeder and reopen all five tabs. Cold-relaunch, sign out, then sign in as the unassigned account. | The session and permitted selection restore. Other feeders disappear immediately on switch and sign-out. The unassigned account has no controls. Missing sensor and position data are marked unavailable. |
| 4.1 | Inspect fresh, missing, empty, and unclear bowl results. Cancel one confirmation, then confirm a feed. Interrupt the response and check the existing request. | Only the confirmed request starts a feed. Retry uses the original ID. Status distinguishes a pending or unconfirmed feed from completion. Cloud mode offers no direct scan action. |
| 4.2 | In cloud and local simulator modes, create, edit, disable, and remove a schedule using the native picker. Test with the device and feeder in different time zones. | The editor preserves the selected wall-clock time and feeder zone. Next feeding updates after a save, and a daily slot dispatches only once. |
| 4.3 | Filter the past 24 hours, 7 days, and 30 days by activity. Trigger one schedule change and a repeated fault snapshot using a disposable feeder. | The appropriate records appear once. Account and feeder switching never shows a previous feeder's rows. |
| 4.4 | In an Expo development build, deny and then allow phone permissions. Enable each preference independently, generate a feed and a fault, then sign out. | Denial keeps device registration off. Opted-in event types deliver once and use generic text. Signing out removes this installation's registrations for the account. |
| 4.5 | Test TalkBack, large text, a narrow viewport and the keyboard. The [iPhone VoiceOver walkthrough](#december-28--native-accessibility-retest) is optional for 4.13. | Labels, status, focus, and selected states are understandable without color. Buttons and controls remain reachable. |
| 4.6 | Separately interrupt phone and simulator connectivity. Confirm stale timestamps, retry, and verify that local development data appears only in local mode. | Saved cloud readings remain labeled last reported. Retry or polling restores fresh status. Expired or ambiguous feeding requests are never started again automatically. |
| 4.7 | Visit every reference below and check direct diagnostics recovery on the isolated simulator. | The compact layout, navigation and data states match the design. Guarded recovery works only when the simulator reports it can recover. |

## Figma reference inventory

[December 29 iPhone follow-up](phase5-iphone.md#phone-observations) covered the remaining eight reference states in both themes using isolated fixtures. The original web and native results below retain their original scope.

The final review retrieved and compared screenshots of all 15 listed frames with the isolated web app. The table records the strongest available design evidence for each frame. The School account returned metadata for all 15 frames. Six returned full design context and screenshots in the original review. The 4.13 review obtained Bowls, History and Settings context and screenshots. The [iPhone visual walkthrough](#iphone-visual-walkthrough) covers eight signed-in screens and states in both themes.

| Screen | Evidence retrieved |
| --- | --- |
| [01. Sign in](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=9-5) | Layer metadata and final screenshot compared |
| [02. Choose feeder](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=9-64) | Design context and screenshot retrieved |
| [03. Home](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=9-94) | Design context and screenshot retrieved |
| [04. Bowls](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=9-325) | Design context and screenshot retrieved in 4.13 |
| [05. Schedule](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=9-452) | Layer metadata and final screenshot compared |
| [06. History](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=9-581) | Design context and screenshot retrieved |
| [07. Settings](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=9-714) | Design context and screenshot retrieved |
| [08. Hardware diagnostics](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=9-874) | Layer metadata and final screenshot compared |
| [09. Offline dashboard](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=10-4) | Layer metadata and final screenshot compared |
| [10. No assigned feeder](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=10-191) | Layer metadata and final screenshot compared |
| [11. Feed confirmation](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=10-213) | Design context and screenshot retrieved |
| [12. Edit schedule](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=10-311) | Layer metadata and final screenshot compared |
| [13. Notification preferences](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=10-412) | Layer metadata and final screenshot compared |
| [14. Local development mode](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=10-514) | Layer metadata and final screenshot compared |
| [15. Feed request pending](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=11-13) | Design context and screenshot retrieved |
