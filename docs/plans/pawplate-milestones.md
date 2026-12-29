# PawPlate milestones

This page retains the technical tasks and acceptance criteria. For authoritative milestone numbering, sequence, and current progress, use the [PawPlate milestone roadmap](PawPlate_Milestone_Roadmap.md).

The [AI backend acceptance gates](../../backend/AI_INTEGRATION.md#before-hardware-use) supplement scan verification. The hybrid classification research backend was merged in [PR #11](https://github.com/Best-ECE498-Team/CatFeeder_UI/pull/11); the agreed AI-facing work extends Phase 4 as 4.8–4.13. The original technical tasks T01–T10 and AC-01–AC-06 stay unchanged; T11–T16 and AC-07–AC-12 cover the extension. Deployment and physical commissioning gates remain separate.

The proposed goal is a capstone demo where a user connects to a feeder, scans all three bowls, sees feeder activity, and schedules a feed that the hardware actually executes. The app already supports local scans and history. Supabase was reachable through MCP. The app talks to the Raspberry Pi, and the Pi-to-Supabase and live phone-to-feeder workflows still need verification. [App overview](../../README.md) · [Verified scan and storage fixes](https://github.com/Best-ECE498-Team/CatFeeder_UI/pull/4)

| Milestone | Complete when | Tasks |
| --- | --- | --- |
| M1 · Verify the local app and feeder | A phone connects to the Pi, scans all three bowls, and recovers from a network interruption. App checks run on each PR. | T01–T03 |
| M2 · Connect and verify Supabase | An authorized user sees their feeder’s activity after reinstalling or signing in on another device. | T04–T06 |
| M3 · Make feeding schedules real | The app displays live hardware status and the feeder executes a scheduled run once, with a recorded outcome. | T07–T09 |
| M4 · Rehearse the demo | Another team member runs the complete flow using the setup guide and records the result. | T10 |

**Open dependencies.** Identify the Pi backend repository and deployment owner, get access to a feeder and test phones, and coordinate with the firmware owner on the Pi-to-STM32 interface. The previous verification machine could not resolve `PawPlate.local`. Agree on Supabase data ownership and which service runs the schedule before implementing synchronization. Use isolated test data and accounts for cloud checks. [STM32 firmware project](https://github.com/Best-ECE498-Team/CatFeeder_Firmware)

**Proposed acceptance criteria**

- **AC-01** A clean checkout passes regression tests and TypeScript checks, and Android and iOS bundles export.
- **AC-02** A physical phone connects to the Pi, scans bowls 1–3, restores the appropriate result, and shows useful feedback when the Pi is unreachable.
- **AC-03** An authorized user sees their feeder and activity from Supabase. A separate user cannot read or change that feeder’s records.
- **AC-04** The app displays supported STM32 status and indicates when data is stale or unavailable. A test feed run has an observable outcome.
- **AC-05** A scheduled feed executes once across retries or restarts, and the app shows whether the feeder accepted and executed it.
- **AC-06** A teammate independently completes the demo using the documented setup and verifies the expected results.

### Additional AI extension acceptance criteria (planned)

- **AC-07 — AI configuration:** Authoritative availability/mode and classification provenance, timestamp, confidence band and unclear/offline states are rendered accurately. No user control can activate restricted, uncommissioned or unavailable inference.
- **AC-08 — Detailed bowl analysis:** An explicit request for an authorized feeder/detection returns structured visual observations or a clear unavailable/error state. Ownership, capture permission, provider health, deadlines and spend are enforced before dispatch; image-only analysis cannot establish exact weight, consumption, nutrition, spoilage or safe-to-serve status.
- **AC-09 — Historical insights:** Summaries are grounded in selected-feeder, date-scoped records and distinguish observed feeding/scan events from actual food consumption. Sparse or stale data is clearly marked; no invented history or cross-feeder leakage.
- **AC-10 — Read-only assistant:** Answers are grounded in authorized feeder context, do not execute commands or change schedules/configuration, and handle untrusted prompts/records and insufficient information safely.
- **AC-11 — Cloud controls:** Explicit purpose-specific opt-in, applicable image/data consent, budget/usage reconciliation, rate limits, expiry, revocation, offline recovery and duplicate prevention are enforced server-side. The mobile app never receives provider secrets or overrides authorization.
- **AC-12 — AI integration evidence:** The Phase 4 candidate passes regression, UI/accessibility, desktop and Expo verification; separate approved isolated Pi camera/shadow checks establish hardware pipeline connectivity and resource measurements. Real paid-provider validation is recorded only when explicitly authorized and performed. Unverified checks and outstanding commissioning/licensing gates remain visible in HANDOFF.md.

## Phase 4 acceptance checks

Use the canonical roadmap's milestone numbering. Retain the 4.0–4.7 checks and verify outstanding items; implement the new 4.8–4.13 checks on the merged baseline including PR #11. Keep fixtures isolated from the live feeder. For each cloud read or write, exercise the owner, a second assigned feeder where applicable, and a non-owner.

| Milestone | Observable check |
| --- | --- |
| 4.0 | Sign in, cold-start with a restored session, switch between two assigned feeders, and sign out. The five tabs use the same selection. An unassigned account sees an empty state, and missing readings stay unavailable. |
| 4.1 | Inspect fresh, missing, and unclear bowl results. Cancel the feed confirmation, then confirm one simulator feed. An ambiguous retry uses the same request ID, and a remote bowl without scan support shows no scan action. |
| 4.2 | Create, edit, disable, and delete a schedule in each supported connection mode. Verify the next feeding in the feeder time zone and one dispatch after restart. |
| 4.3 | Filter feeding, scans, schedule changes, and faults within 30 days. Preserve feeder and account isolation when switching and show one entry for a retry of the same event. |
| 4.4 | Exercise denied and granted permission, token registration and removal, per-event preferences, and one notification per eligible event on supported builds. |
| 4.5 | Check screen-reader labels, focus and target sizes, large text, contrast, and text or icon cues for warnings. |
| 4.6 | Disconnect the phone and simulator separately, check the last-sync time and retained data, reconnect, and verify recovery. Direct local development data stays in its own connection mode. |
| 4.7 | Compare all 15 linked Figma screens, test narrow and large-text layouts, and rerun automated checks, both native exports, and the guarded diagnostics regression. Record phone and deployment work deferred by the current request. |

## Phase 4 AI extension acceptance checks

The [pre-PR retest](../verification/phase4-app-completion.md#pre-pr-review-and-retest) covers capture-time policy changes, consistent pricing across purposes and schedule updates under existing grants. All 66 UI, 51 Windows backend and four isolated SQL cases passed.

4.8 through 4.12 passed isolated desktop checks. The [4.13 results](../verification/phase4-ai-integration.md) separate verified desktop, iPhone and Pi behavior from the [signed-in follow-up, December 28 iPhone retest and remaining checks](../verification/phase4-app-completion.md). See [the handoff](../../HANDOFF.md) for evidence and pending live checks. The following test matrix maps canonical Phase 4 milestones to the additional technical tasks and acceptance criteria. See [AI_INTEGRATION.md](../../backend/AI_INTEGRATION.md) for classifier contracts, research and deployment gates. Use the existing Figma/PanelUI light and dark design system and preserve the five tabs.

| Milestone | Task / criteria | Observable check |
| --- | --- | --- |
| 4.8 | T11 / AC-07 | In Settings and Bowls, exercise legacy, shadow, unavailable, commissioned test-fixture local-only/hybrid and offline responses. Verify source/model/timestamp and confidence band only when returned; shadow remains unclear, unsupported controls are disabled, and switching feeders never leaks the previous state. Attempt forbidden client-side activation and ensure the server rejects it. |
| 4.9 | T12 / AC-08 | Ask for detailed analysis of an authorized existing capture using mock cloud transport; verify structured observations, uncertainty, request state, a declined upload and a safe unavailable/invalid response. Test a wrong feeder/detection, stale/missing image, revoked permission, insufficient budget, timeout and duplicate request; all disallowed attempts must make zero provider calls. Validate no classification or feeding state changes; do not display an exact amount, freshness or safety assertion. |
| 4.10 | T13 / AC-09 | Use seeded history for the selected feeder and date interval, compare summaries/counts with the source records, and exercise empty, stale, sparse and wrong-feeder data. Distinguish serving events from demonstrated consumption. Check the server-side authorization and provider policy for any cloud request. |
| 4.11 | T14 / AC-10 | Ask about the selected feeder's recorded bowls, schedules and history. Verify answers against records and dates; test missing data, a request for another account's feeder, requests to feed/change settings and prompt injection attempts in both prompts and stored text. No secret disclosure, unauthorized reads or command calls; show offline/cloud-disabled behavior. |
| 4.12 | T15 / AC-11 | Test opt-in/out and purpose-specific data permissions, revoked and expired policies, disabled cloud, provider failures, budget exhaustion, rate limits, reservation reconciliation and duplicate/restart behavior. Test a non-owner, feeder switching and server-side attempts to bypass displayed limits. Verify usage/cost display from authorized server data and no queued upload after reconnection without a new valid request. |
| 4.13 | T16 / AC-12 | Run UI/API regression, TypeScript and Android/iOS exports; compare AI screens and states against Figma in both themes, test actual Expo phone access, accessibility and offline/reconnect. With explicit approval, restore saved Pi services and stage an isolated shadow candidate; verify real camera capture, preprocessing, inference, persistence and phone-to-API timing, memory, temperature and no cloud egress or actuation. Exercise provider behavior through mocks, or one bounded real cloud test only when separately authorized. Record actual environment, evidence, pending 4.0–4.7 native checks and all remaining licensing/commissioning/thermal/physical gates. |

### Test execution and boundaries

**December 28, 2026 · Milestone 4.13 and Phase 4 closed with accepted deferrals (T16 / AC-12).** The [final suite record](../verification/phase4-app-completion.md#final-results-by-suite) accounts for 66 UI, 48 Windows backend, 43 Linux simulator and one Linux restart pass. Four local SQL scripts and one hosted rollback-only script passed. The two web sizes passed 48 scenarios each, plus 12 AI interaction and four offline/recovery cases. These suites ended with zero failures and zero skips. TypeScript and both native exports passed. All 15 design screenshots were compared.

**Isolation and release scope.** Two synthetic account rows and three test feeders exercised the actual hosted policies, with no fixtures remaining. The one real two-login script was skipped because a second login was unavailable. The [reconciled migration files](../verification/phase4-activity-migration.md#local-reconciliation) match all three existing hosted versions. No history changes or migrations were applied during reconciliation. Push remains pending. The direct CLI dry run could not reach the IPv6 endpoint.

**Earlier owner evidence.** The [hosted owner retest](../verification/phase4-app-completion.md#hosted-owner-and-desktop-gateway) exercised the real FastAPI routers on the authorized desktop. AC-07 returned saved scans without live mode telemetry. AC-08 rejected missing capture and declined consent. AC-09 matched hosted counts for all three periods and skipped stale highlighting. AC-10 returned the correct stale Bowl 2 answer in 2.06 seconds. AC-11 verified private grant changes, conflict handling, revocation and one reconciled US$0.00013125 request. The single-call approval is exhausted.

The [iPhone Larger Text retest](../verification/phase4-app-completion.md#december-28--native-accessibility-retest) passed. The owner made the iPhone VoiceOver walkthrough optional for 4.13. It remains untested. The [temporary private HTTPS gateway](../verification/phase4-app-completion.md#private-https-gateway-on-iphone) passed owner checks, all three summary windows, isolated permission changes and HTTP 503 recovery on iPhone. A separately approved phone question returned the correct stale Bowl 2 result in 2.688 seconds, with US$0.00013125 reconciled and no hold. The owner verified usage, revoked the grants and removed temporary trust. Both one-question approvals are exhausted.

**Stage B follow-up for AC-09 and AC-11.** The [approved hosted activity migration](../verification/phase4-activity-migration.md) enabled schedule logging. The [desktop History check](../verification/phase4-app-completion.md#stage-b-history-highlight) verified two audit events and no feed request for the disabled schedule. One separately approved live highlight selected the matching count in 2.238 seconds. US$0.000117 reconciled, zero held, all grants revoked. This approval is exhausted.

**Accepted deferrals.** The [camera assessment](../verification/phase4-app-completion.md#stage-c-camera-readiness) preserves AC-08 commissioning and image-permission gates. Phase 6 retains independent physical validation. The owner accepted the [outstanding device, Auth and CLI checks](../verification/phase4-app-completion.md#accepted-deferrals). Remaining native simulator actions require an isolated setup. Android and TalkBack need hardware, VoiceOver is optional, native push requires a configured development build and separate approval, and a no-op CLI plan needs an IPv4 pooler.

- 4.8–4.12 are developed on the desktop using temporary/isolated storage, the existing simulator, test accounts and mock provider transport. Use private model artifacts only in permitted isolated research, after integrity verification. Reuse existing APIs and keep the production service untouched. Complete authorization, consent, budgets and fail-closed behavior within each feature before any cloud request; 4.12 finishes the management interface, not the first implementation of security.
- Do not assume PR #11 supplies advanced analysis, insights or assistant routes; implement separately authorized backend contracts with read-only outputs. Explicit shadow staging saves only `unclear`; the raw score margins are not probabilities or commissioned thresholds. Never enable a production mode or real provider through a UI preference alone.
- 4.13 uses a physical phone (Expo Go or a development build where required) and the Pi only when the candidate is ready. Both offline services were restored on December 27. Check live state before any future operation and follow [HANDOFF.md](../../HANDOFF.md#repeat-the-offline-restore-after-a-future-reboot) after a reboot. Obtain approval for staging, changes or transfer of real captures. Isolate test data and credentials and clean up temporary Pi files.
- Label evidence by environment and keep unperformed checks open. Previous 70 isolated Pi tests and six successful real-camera shadow captures are baseline evidence, not proof these new features work on the Pi. Pilot accuracy and short thermal tests do not commission the classifier. Phase 5 covers sustained performance, failure scenarios, configuration and demo readiness; Phase 6 covers installed-camera calibration/independent holdout accuracy and physical firmware and feeding interlocks. Model rights, actual paid cloud activation and production rollout require their own approvals. No physical actuator or feeding operation is authorized by this plan.

## T01 Make app checks reproducible

- Depends on: none
- Covers: AC-01
- Verify: From `UI/`, run `npm ci`, `npm test`, `npx tsc --noEmit`, `npx expo install --check`, and `npx expo export --platform android --platform ios`. Confirm a PR runs tests and type checking.

Document the setup, add PR checks, and resolve the SDK compatibility drift reported by the online Expo validator. Likely files are `README.md`, `UI/package.json`, `UI/package-lock.json`, and a GitHub Actions workflow.

## T02 Establish a repeatable phone-to-Pi connection

- Depends on: none
- Covers: AC-02
- Verify: On the feeder network, call `GET /status` and use **Test Connection** on a physical phone. Repeat after a Pi restart and record the working address and setup.

Locate the deployed Pi service and confirm its routes and response shapes. Document whether `PawPlate.local` works on the test network and how to use `EXPO_PUBLIC_PI_API_URL` with a reachable address. Likely surfaces are `UI/.env.example`, Settings, and the Pi service.

## T03 Verify live scans and recovery

- Depends on: T02
- Covers: AC-02
- Verify: Scan bowls 1, 2, and 3 on a physical phone. Reopen the app to check local results and history. On a clean install, confirm the Pi’s latest result appears in the correct bowl. Disconnect and reconnect to verify error feedback and recovery.

Reconcile the deployed status and detection responses with Home and Bowls. Add a fixture to `UI/tests/pawplate.test.mjs` for any confirmed response shape the tests miss.

## T04 Agree on Supabase and schedule ownership

- Depends on: none
- Covers: AC-03, AC-05
- Verify: App and backend owners can use a documented read/write matrix to identify who owns feeder, bowl, scan, event, and schedule operations, including disconnected writes and restarts.

Review the existing Supabase schema against the mobile app and Pi flows. Decide feeder identity and user ownership, whether the app routes through the Pi or talks directly to Supabase, and which service owns schedule execution. Record the agreed decisions in `docs/adr/`.

## T05 Establish an authorized feeder session

- Depends on: T04
- Covers: AC-03, AC-05
- Verify: With two test accounts and a feeder fixture, sign in as the owner and load the feeder. Confirm the second account cannot see the feeder or change its schedules through the client-facing path. Sign out and verify account-scoped app data is cleared.

Implement sign-in, session restoration, and feeder selection or pairing per the ownership decision. Likely surfaces are the app layout, scoped app state, the selected API client, and authorization policies. Keep privileged credentials on the server.

## T06 Show synchronized feeder activity

- Depends on: T03, T05
- Covers: AC-03
- Verify: A live scan’s feeder, bowl, and detection ID match one Supabase record and the app’s History entry. See the entry after signing in on a second test device. Disconnect and retry to verify that cached data is identified and the event appears only once.

Implement the scan write path chosen in T04 and authorized reads for Home, Bowls, and History. Define how cached results and synchronized records appear during connectivity changes.

## T07 Expose real STM32 feeder status

- Depends on: T02
- Covers: AC-04
- Verify: Change one supported hardware state and match the Home value to the firmware report. Disconnect the board from the Pi and verify the app shows stale or unavailable status.

Agree on supported status fields with the firmware owner and expose them through the Pi API. The [temperature telemetry plan](temperature-telemetry.md) covers the first Home fields and the remaining bench verification.

## T08 Verify an acknowledged test feed run

- Depends on: T07
- Covers: AC-04, AC-05
- Verify: On a supervised test feeder, send an authorized test command and observe the expected bowl and outcome. Repeat the same command ID after a timeout and verify at most one run. Disconnect the board and verify the app shows an unconfirmed or failed run.

Coordinate the command, acknowledgement, execution result, and correlation ID across the app, Pi, and STM32. Reuse that execution contract for scheduled feeding.

## T09 Deliver an executable feeding schedule

- Depends on: T05, T08
- Covers: AC-05
- Verify: Create a schedule on the test feeder, confirm the device accepts it, and observe a single run at the scheduled time. Verify edit, disable, and delete. Retry a delivery or restart the scheduler and confirm it does not repeat the same run.

Replace the demo workflow in `UI/app/(tabs)/schedule.tsx` with the owner-scoped schedule service selected in T04. Define timezone behavior and show pending, accepted, and failed states alongside the execution outcome.

## T10 Rehearse and record the capstone demo

- Depends on: T01, T06, T09
- Covers: AC-06
- Verify: A teammate follows the setup guide to connect, sign in, scan all three bowls, check synchronized history, and observe a scheduled test feed. Repeat one network failure using the documented recovery steps.

Record the app commit, Pi and firmware versions, Android and iOS coverage, and the demo outcome. Keep the setup and smoke checklist in the project documentation.

## T11 Expose AI configuration and classification provenance

- Maps to: 4.8
- Depends on: T05 and merged hybrid AI backend (PR #11)
- Covers: AC-07
- Verify: Run capability/response contract tests and Expo fixtures for supported and unsupported modes, uncertainty, offline/stale state, feeder switching, and denied activation.

Extend backend capability reporting and app contracts only as needed. Distinguish requested preferences from the active backend mode and keep uncommissioned modes unavailable for real operation. Use existing Settings/Bowls surfaces; do not fabricate metadata or interpret raw score margins as percentages.

## T12 Add on-demand detailed bowl analysis

- Maps to: 4.9
- Depends on: T11
- Covers: AC-08, AC-11
- Verify: With isolated data and intercepted provider transport, exercise authorized and invalid detection IDs, explicit image consent, schema validation, denied requests, deadline, malformed response, budget, rate limits and duplicate prevention. Confirm saved classifications and feeding decisions remain unchanged.

Add a separate authenticated and feeder-scoped analysis route and UI action. Use GPT-5.4 mini only through the approved server-side provider adapter, with its own permission/purpose and bounded request. Use an existing capture with documented freshness/identity and minimized data; provide visible observations and qualitative amount only if supported, with explicit uncertainty. No automatic serving, food-safety assessment, medical/nutrition claim or exact weight from an image. Model errors must not prevent routine classification.

## T13 Provide historical feeding insights

- Maps to: 4.10
- Depends on: T05, T06 (authorized history contract), T11
- Covers: AC-09, AC-11
- Verify: Compare summaries with seeded event counts, times and date ranges, then test sparse history, stale records, account/feeder isolation, offline conditions and denied provider policy.

Use deterministic aggregation where possible and a separately authorized cloud summary when enabled. Ground all insights in the actual selected-feeder event records, distinguishing recorded serving/scan outcomes from measured consumption. Never invent an event or infer health status.

## T14 Build a read-only natural-language assistant

- Maps to: 4.11
- Depends on: T11, T13
- Covers: AC-10, AC-11
- Verify: With mock provider responses and adversarial requests, demonstrate authorized data retrieval, record-grounded answers, unavailable/stale context handling, non-owner isolation and refusal to perform actions. Verify no writes, actuator calls or credential exposure.

Expose a narrow read-only server context made from authorized feeder data. Treat prompts, history and model outputs as untrusted; restrict retrieval to the selected authorized feeder, use explicit allowlisted data access, and prohibit tool actions or commands. Apply consent, spend, deadlines, rate limits and output validation before exposing the feature.

## T15 Complete AI permissions, budgets and usage management

- Maps to: 4.12
- Depends on: T11–T14 (controls applied from T12 onward, before any provider call)
- Covers: AC-11
- Verify: Test consent changes, purpose authorization, reservations and reconciliation, stale/expired policy, zero-budget/disabled states, rate limits, retries, concurrent requests, outage and restart, unauthorized access and ledger persistence. Do not use a real provider key for automated tests.

Complete the Settings experience using server-reported availability, configured permissions, applicable limits, usage and estimated or reconciled spend. Keep provider keys private and policy server-authoritative. Reuse or extend the private fallback ledger with well-defined purpose scopes; do not expose internal secrets or erase accounting state to clear a limit. All new cloud features must have the same fail-closed guardrails before dispatch.

## T16 Verify the complete AI UI and Pi integration

- Maps to: 4.13
- Depends on: T11–T15 and existing Phase 4 acceptance checks
- Covers: AC-01, AC-07–AC-12
- Verify: Execute the Phase 4 and AI extension acceptance matrices, run regression suites, TypeScript and both native exports, then use a physical phone with isolated desktop services and approved isolated Pi services. Record device/platform, service/API versions, candidate commit, model hashes where used, authorization/fixture setup, pass/fail/pending outcomes, latency and thermal observations.

Refine Figma/PanelUI screens and test accessibility and failure states. After separate staging approval, restore the saved Pi services, confirm camera availability and actual ports, and run the camera-to-shadow pipeline on private test data with external AI egress and actuators disabled. Keep conservative thermal stops; check current service health, persistence and cleanup without altering production. Verify real cloud requests only with separate purpose-specific consent, current provider/retention settings, spending and operator approval, otherwise leave pending. Document the results and any deferred phone/device or cloud checks; do not silently mark them passed. Preserve the Pi shutdown/restore procedure. Phase 5 and Phase 6 retain their original scope and numbering.

**December 27 execution.** [Evidence by environment](../verification/phase4-ai-integration.md) includes 58 UI, 46 portable and 90 Pi tests, both exports, local iPhone recovery and timing, stationary empty-bowl captures and verified private replay. No physical food, live paid provider or production tests. Phase 6 retains independent physical food accuracy.

**Hosted iPhone follow-up.** The [acceptance matrix](../verification/phase4-app-completion.md) records owner sign-in, cold restoration, history, development-build restriction, offline retention, reconnect and sign-out. The hosted project has only one assigned feeder and no confirmed unassigned account. Multi-account hosted testing and production writes were excluded. No trusted AI origin was configured. The user selected isolated fixtures. On-device analysis metadata and decline, summary and assistant passed. After a reported failure the QA stylesheet and permissions feedback were corrected. Desktop switch, save and refresh checks passed. At that stage, native retesting, VoiceOver, system text scaling and second-feeder switching were pending. See the [later iPhone results](../verification/phase4-app-completion.md#december-28--native-accessibility-retest). The final 62 UI and 46 portable tests, TypeScript and both exports passed. Keep paid verification pending until a gateway, authorization, consent and spending limit are in place. Android hardware was unavailable. This follow-up made no Pi changes.
