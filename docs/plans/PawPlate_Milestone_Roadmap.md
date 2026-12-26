# PawPlate — canonical milestone roadmap

Last updated December 25, 2026.

This record preserves the original capstone roadmap recovered from the earlier conversation (December 20, 2026, 02:19 UTC), with later additions and progress recorded separately. It is authoritative for milestone numbering, sequence, and progress. Use the [group-approved design spec](../DESIGN_SPEC.md) for requirements and the [technical task and acceptance criteria plan](pawplate-milestones.md) for implementation and verification.

## Current checkpoint

The [hybrid AI backend](../../backend/AI_INTEGRATION.md) is an unnumbered research integration. PawPlate_AI release numbers belong to the model repository. No feeder milestone advances through staging alone. AI-facing UI remains Phase 4 work.

- Phase 1 foundation is established.
- Phase 2 simulator development (2.0–2.7) is implemented; automated verification passed. The 2.8 phone checklist has been exercised in part, not fully verified. The additional 2.9 Figma redesign was implemented, manually demonstrated with the simulator, polished, and merged; the final phone checklist (including native time selection) remains open.
- Two backend preparation tasks were completed before the original Milestone 3: source reconciliation and controlled Pi deployment. They were previously called 3.0 and 3.1 in the CLI, but are **unnumbered preparation A and B**, and do not count as completion of the original database/telemetry milestones. Preserve existing commit history.
- The live API was deployed on port 8000. Route schema, status fields, saved detection, invalid-scan rejection and rollback backup were verified. Simulator port 8001 remained reachable. Credentials, virtual environment, saved results and firmware were preserved.
- **Live Expo Go testing against the production API on port 8000 is complete for connectivity and saved-result reads.** Android and iOS bundles were verified against the live API, and the separate simulator session was preserved. Physical camera capture, UART, cloud classification, and restart after reboot remain unverified. [Deployment and verification](../../HANDOFF.md#backend-preparation-b--live-pi-backend-deployment)
- **Milestones 3.0–3.3 are implemented.** Group 53’s database passed live simulator telemetry, remote feeding, scheduling, and authorization checks through 3.2. The isolated simulator passed the 3.3 offline restart and duplicate prevention tests with a local Data API stand-in. Phone verification remains open. Milestone 3.4 verified remote ownership, credential boundaries, and patched dependencies. The live Pi dependency upgrade and Pro-only password protection remain open. [Supabase handoff](../../HANDOFF.md#phase-3--supabase-integration)

## Phase 1 — Software foundation

| Scope | Objective | Status |
|---|---|---|
| Foundation | Authentication, backend and communication | Established; production integration still requires verification |

## Phase 2 — Simulated feeder operations

| Milestone | Objective | Status |
|---|---|---|
| 2.0 | Hardware simulator | Implemented |
| 2.1 | Bowl positioning and identification | Simulator implemented |
| 2.2 | Manual feeding | Simulator implemented |
| 2.3 | Automated feeding schedules | Simulator implemented |
| 2.4 | Integrated food detection | Simulator implemented |
| 2.5 | Thermal monitoring | Simulator implemented |
| 2.6 | Power monitoring | Simulator implemented |
| 2.7 | Fault handling | Simulator implemented |
| 2.8 | Expo Go hands-on testing | Partially exercised; full phone checklist pending |
| 2.9 | Figma UI redesign (later addition) | Implemented and merged; final phone checks pending |

## Backend preparation before Phase 3

| Task | Objective | Status |
|---|---|---|
| Preparation A | Reconcile Pi backend sources, import missing modules, document dependencies, verify backups and test isolated production startup | Complete |
| Preparation B | Safely deploy reconciled backend, preserve runtime configuration/data, verify live API and rollback backup | Complete |
| Live Expo Go verification | Verify redesigned app connectivity and saved-result reads against live Pi API, port 8000 | Complete |

## Phase 3 — Remote server integration (original numbering)

| Milestone | Objective | Status |
|---|---|---|
| 3.0 — Database integration | Extend existing Supabase foundation to support feeder status, bowl information, schedules and history | Auth and owner-scoped reads implemented. Live authorization passed. Phone smoke test pending. |
| 3.1 — Telemetry synchronization | Synchronize Raspberry Pi status and food detection results with the database | Simulator verified against Group 53’s database. Phone and physical feeder verification pending. |
| 3.2 — Remote commands | Allow feeding requests and schedule updates through the remote backend | Simulator verified against Group 53’s database. Phone and physical feeder verification pending. |
| 3.3 — Offline synchronization | Handle internet outages, retain pending records and retransmit them when connectivity returns | Verified with the isolated simulator and a local Data API stand-in. |
| 3.4 — Security and authorization | Ensure users can access and control only their authorized feeders; design access controls from the start | Repository and remote simulator verified. Live Pi dependency upgrade and Pro-only password protection remain open. |
| 3.5 — Remote end-to-end testing | Verify communication among the app, remote backend, Raspberry Pi and simulator | Simulator, live Supabase, and iPhone 16 flows verified, including outage recovery. Android phone testing remains pending. [Expo Go checklist](../verification/expo-go-milestone-3-5.md). |

## Phase 4 — App completion

Milestone 2.9 established the existing visual design. Phase 3 implemented Supabase authentication, telemetry, remote commands and offline synchronization, but the cloud controls were added alongside the local UI. Phase 4 completes the app as one cohesive experience without reimplementing working backend functionality. Retain the original milestone numbers and design-spec requirements.

**Design reference:** [Milestone 4 · Cloud UI (School Figma file)](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=9-2). The eight [core screens](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=9-3) and seven [supporting states](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=10-2) are editable designs, not implemented or tested app features. Preserve the PawPlate branding, existing assets, five-tab navigation and compact Home dashboard.

| Milestone | Objective | Acceptance criteria |
|---|---|---|
| 4.0 — Authentication, feeder selection and dashboard completion | Provide dedicated sign-in, secure session restoration, sign-out and authorized feeder selection. Unify the Home dashboard using the selected feeder's actual data. | Cloud access requires authentication; unassigned accounts show an empty state. Home displays upcoming feeding, bowl contents, temperatures, position, battery and operating status in a compact layout. Feeder selection applies consistently across tabs. Unsupported or missing readings are marked unavailable, not fabricated. |
| 4.1 — Bowl management | Integrate individual bowl results, confidence, scan timestamps, unclear classifications and manual feeding controls into the existing bowl cards. | Show available actions for the active connection and feeder. Require feeding confirmation; distinguish pending, completed, failed and unconfirmed requests. Preserve safety interlocks and duplicate-request prevention. Do not present local-only scans as remotely supported. |
| 4.2 — Scheduling UI | Unify local and remote schedule creation, editing, enable/disable, deletion and upcoming feeding events. | Use one consistent schedule interface with bowl selection, native time selection where supported, feeder timezone and validation. Show saved, pending or failed changes truthfully; preserve scheduling and duplicate-dispatch safeguards. |
| 4.3 — History tracking | Present a unified, selected-feeder activity timeline for feeding, scans, schedule changes and faults over the previous 30 days. | Provide date and activity filters, timestamps and outcomes. Avoid duplicate synchronized events, distinguish unavailable data and preserve account/feeder isolation. |
| 4.4 — Push notifications | Deliver feeding outcomes and abnormal-condition notifications with user-configurable preferences. | Handle notification permission, registration, preferences and relevant event delivery. Test on supported builds; use an Expo development build when Expo Go cannot support the required push functionality. Record any unverified device behavior. |
| 4.5 — Accessibility | Maintain readable fonts, scalable text, accessible controls and adequate contrast; communicate status through text/icons as well as color. | Verify screen-reader labels, touch targets, text scaling, responsive layout and warnings that do not depend on color alone. |
| 4.6 — Connection experience | Provide explicit cloud, local development and offline states; unify loading, stale-data indicators, connection testing and reconnection. | Keep cloud and local/test data separate; show last-sync timestamps and last-known data without claiming live status. Retain secure access and offline synchronization safeguards. Preserve isolated simulator operation and explicit local development connection settings. |
| 4.7 — UI refinement | Apply the updated Figma designs across navigation, layouts, Settings and detailed Hardware Diagnostics; complete regression verification. | Verify all 15 design references, responsive layouts, original diagnostics and guarded recovery controls, session behavior, feeder-scoped data, feed and schedule workflows, outage states and accessibility. Record automated results and a comprehensive manual phone checklist in HANDOFF.md. |

### Phase 4 implementation and verification

- Work through 4.0–4.7 sequentially on one Phase 4 branch from the merged Phase 3 baseline; retain original milestone numbering. One Codex request may cover the entire phase, with tests and checkpoints after each milestone.
- Refer to the group-approved design spec, corresponding technical task and acceptance criteria plan, existing code, and Figma references. Reconcile the technical plan to this canonical roadmap before implementation.
- Reuse the working Supabase authentication, owner-scoped authorization, command idempotency, synchronization and local API contracts. Make only necessary backend/data-contract changes for genuine UI requirements; do not invent telemetry, expose server credentials, or weaken access controls and safety behavior.
- Verify the candidate app with automated tests, type checking, supported mobile builds and isolated simulator/cloud integration as applicable. Preserve physical feeder operation and the live Pi service; defer live deployment and manual phone verification until the user approves. Keep unresolved requirements visible in HANDOFF.md rather than marking them complete without evidence.

## Phase 5 — Pre-integration verification

| Milestone | Objective |
|---|---|
| 5.0 — Firmware compatibility audit | Compare backend UART interface with firmware; document unsupported commands |
| 5.1 — Automated testing | Verify critical frontend, backend and simulator paths |
| 5.2 — Failure scenario testing | Exercise outages, invalid packets, interrupted feeding and failed classifications |
| 5.3 — Performance testing | Measure response time, polling efficiency and classification processing |
| 5.4 — Integration configuration | Prepare appropriate configuration and separate simulated and physical modes |
| 5.5 — Documentation and handoff | Document setup, interfaces, tests and remaining limitations |
| 5.6 — Demo readiness | Rehearse and prepare the simulator demonstration |

## Phase 6 — Physical integration (when the group meets)

- Verify physical UART communication and the firmware command/acknowledgment contract.
- Confirm sensor readings and physical bowl identification/positioning.
- Calibrate camera, lighting and image crop.
- Test motor, lift and serving door operation.
- Verify the documented cooling and heating targets under supervised conditions.
- Validate physical safety interlocks, faults and recovery.
- Verify battery backup.
- Complete physical feeding cycles and final design specification compliance tests.

Phases 3–5 can be developed and tested using the isolated simulator before in-person group testing. Do not represent simulated behavior as hardware verification.

## Continuity instructions

Use this numbering when discussing next milestones. Consult the latest `HANDOFF.md` for progress and `docs/DESIGN_SPEC.md` for design requirements. Update progress as tests are performed; do not silently change milestone numbers. Record deployment preparation under its own heading and retain existing Git history. Keep physical operations subject to supervised group integration.
