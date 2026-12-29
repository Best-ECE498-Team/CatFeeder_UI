# iPhone design and functional checks

December 29, 2026. Additional native evidence for T23 / AC-19 only. The owner limited this session to the iPhone, accepted VoiceOver as an optional deferral and left teammate sign-off pending. [Earlier local simulator evidence](phase5-faults.md#native-simulator) covers the separate Linux PTY and jam walkthrough. [Prior visual results](phase4-app-completion.md#iphone-visual-walkthrough) cover eight signed-in states in both themes. Use the [15-frame inventory](phase4-app-completion.md#figma-reference-inventory) to distinguish earlier web comparison from owner observations on this phone.

## Test setup

Expo Go, SDK 58.0.0, app 1.0.0 at 3ba216b in a disposable copy. Only the copy's CloudAccountCard and tests/qa/session.js were adapted. Prefill and lock the two sign-in fields to dummy data. Use the in-memory session with no account initially, an empty first assignment list, then QA Kitchen online and QA Office one day stale. The initial preview inherited the offline board fixture. Refresh with the online Kitchen variant before feed tests. The final session and card Git blob identifiers were `fbe5587b4720fc50c4ee7b67d529f01d35b09abf` and `3b0c3e015c799a8d3bdb71f8b18263b51e56bd4b`. These are temporary fixture fingerprints, not committed revisions.

In an isolated copy of UI, install with `npm ci --offline --ignore-scripts --no-audit --no-fund` from a populated cache. With the existing signed-in Expo CLI and telemetry off, run `node tests/qa/start.cjs --lan --port 8413 --clear --max-workers 2`. The normal QA launcher alone starts with an assigned session and rejects writes. To reproduce the additional states, use the fixture behavior above and intercept the [command client](../../UI/services/cloudCommands.ts) in memory. Limit commands to Kitchen, record schedule edits as fixture history, retain just one request ID and return HTTP 503 after accepting it. Return pending on its first explicit lookup and unconfirmed on the second. Do not run a scheduler. Use the existing isolated storage, direct API and AI adapters. Reject real identities. Do not connect the app to a Pi, real account or provider.

The desktop preflight loaded the iOS bundle and checked for fixture origins, test identity, Kitchen, online and unreachable branches, and absence of the hosted development reference and default Pi URL. A local assertion run using the real command client and temporary transport exercised synthetic assignment, schedule create/edit/toggle/delete, one lost reply, same-ID pending then unconfirmed, isolation from Office and sign-out. These assertions do not establish iPhone results. AI summaries use a fixed scan fixture independent of schedule and request history.

## Phone observations

Independent reviewers checked the fixture hashes, routing and screen inventory. Prior Add Schedule coverage is distinct from frame 12 Edit schedule. Results below are owner observations in Expo Go, without a pixel comparison to native screenshots.

| Reference | Owner observation |
|---|---|
| 01 Sign in, 14 Local development | Passed. Prefilled sign-in and local development screens readable without clipping. The fixture connection test passed and return to cloud sign-in worked. |
| 10 No assigned feeder, 02 Choose feeder | Passed. Empty assignment, Check again and selection were readable without clipping. QA Kitchen opened. |
| 11 Feed confirmation, 15 Feed request pending | Passed. Empty Bowl 3 was disabled. Cancelled Bowl 2, reopened and confirmed once. The simulated response loss showed an inability to confirm. Two result checks showed Waiting for simulator then Unconfirmed without another feed action. Both sheets fit. |
| 12 Edit schedule | Passed. Saved a disabled Bowl 2 schedule at 09:30 UTC, edited with the wheel, reopened at 09:45 UTC, then deleted. Editor fit. History showed one created, one updated and one deleted record. |
| 04 Bowls, 06 History, 07 Settings extensions | Passed with simulated grants and responses. After saving Cloud AI, Detailed bowl analysis and History highlights, the owner confirmed a readable uncertain visual estimate and one-scan highlight. Cloud AI was switched back off for the feeder switch check. No provider, charge or upload. |
| 09 Offline dashboard | Passed for stale telemetry. QA Office showed the warning, cat, last report and Retry in light and dark. Feeding was disabled, Kitchen history was absent and Kitchen returned online after switching back. No actual cloud outage was injected. |

The owner also created another test slot, switched it on and back off, deleted it, then signed out. Sign-in returned with feeder data gone. No scheduler ran.

**Design result.** The owner confirmed light and dark coverage for all eight additional states, including the unassigned, chooser, confirmation, pending and edit screens. Together with the seven matching prior screens, all 15 reference states have now been seen on iPhone in both themes. No layout issue was reported. The [web comparison](phase4-app-completion.md#figma-reference-inventory) remains the direct Figma comparison. Native evidence is a visual walkthrough. Exact iPhone model and iOS version were not recorded.

**Limits.** The sign-in card cannot verify credential entry, authentication or cold restore. The mock cannot establish real delivery, duplicate prevention across restart, hardware behavior, paid analysis, notification registration or Stage C eligibility.

**Cleanup.** The preview was stopped and port 8413 verified closed. Temporary fixture overrides, generated Expo metadata, QR and disposable dependencies were removed. The tracked UI tree stayed at 3ba216b.
