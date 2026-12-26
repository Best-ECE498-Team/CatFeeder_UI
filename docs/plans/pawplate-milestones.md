# PawPlate milestones

This page retains the technical tasks and acceptance criteria. For authoritative milestone numbering, sequence, and current progress, use the [PawPlate milestone roadmap](PawPlate_Milestone_Roadmap.md).

The [AI backend acceptance gates](../../backend/AI_INTEGRATION.md#before-hardware-use) supplement scan verification. They leave this sequence unchanged. AI-facing UI stays in Phase 4.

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

## Phase 4 acceptance checks

Use the canonical roadmap's milestone numbering. Exercise each row in order on the merged Phase 3 baseline. Keep fixtures isolated from the live feeder. For each cloud read or write, exercise the owner, a second assigned feeder where applicable, and a non-owner.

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
