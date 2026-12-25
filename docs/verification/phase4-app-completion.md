# Phase 4 verification checklist

Perform phone testing on iOS and Android after the candidate is approved. Use two test accounts and at least two authorized development feeders, plus a local-only simulator on a separate test endpoint. Record the app revision, simulator scenario, platform, accessibility settings, and actual results.

To test self-registration, tap **Create an account** on the sign-in screen and use an email address you can receive mail at. If the app asks for email confirmation, open the link and then return to PawPlate to sign in. If the email is missing, try **Resend confirmation email** after registration or after sign-in reports that the email is unconfirmed. Verify the new account initially shows **No feeders assigned to this account**. Assign only the approved development fixture before testing cloud controls.

| Milestone | Check on the device | Expected result |
| --- | --- | --- |
| 4.0 | Sign in, choose a feeder, switch to the other feeder and reopen all five tabs. Cold-relaunch, sign out, then sign in as the unassigned account. | The session and permitted selection restore. Other feeders disappear immediately on switch and sign-out. The unassigned account has no controls. Missing sensor and position data are marked unavailable. |
| 4.1 | Inspect fresh, missing, empty, and unclear bowl results. Cancel one confirmation, then confirm a feed. Interrupt the response and check the existing request. | Only the confirmed request starts a feed. Retry uses the original ID. Status distinguishes a pending or unconfirmed feed from completion. Cloud mode offers no direct scan action. |
| 4.2 | In cloud and local simulator modes, create, edit, disable, and remove a schedule using the native picker. Test with the device and feeder in different time zones. | The editor preserves the selected wall-clock time and feeder zone. Next feeding updates after a save, and a daily slot dispatches only once. |
| 4.3 | Filter the past 24 hours, 7 days, and 30 days by activity. Trigger one schedule change and a repeated fault snapshot using a disposable feeder. | The appropriate records appear once. Account and feeder switching never shows a previous feeder's rows. |
| 4.4 | In an Expo development build, deny and then allow phone permissions. Enable each preference independently, generate a feed and a fault, then sign out. | Denial keeps device registration off. Opted-in event types deliver once and use generic text. Signing out removes this installation's registrations for the account. |
| 4.5 | Use VoiceOver and TalkBack, large text, a narrow viewport, and the keyboard. | Labels, status, focus, and selected states are understandable without color. Buttons and controls remain reachable. |
| 4.6 | Separately interrupt phone and simulator connectivity. Confirm stale timestamps, retry, and verify that local development data appears only in local mode. | Saved cloud readings remain labeled last reported. Retry or polling restores fresh status. Expired or ambiguous feeding requests are never started again automatically. |
| 4.7 | Visit every reference below and check direct diagnostics recovery on the isolated simulator. | The compact layout, navigation and data states match the design. Guarded recovery works only when the simulator reports it can recover. |

## Figma reference inventory

The School account returned metadata for all 15 frames. Six returned full design context and screenshots before the Starter read limit. Native visual comparison of the finished UI remains pending.

| Screen | Evidence retrieved |
| --- | --- |
| [01. Sign in](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=9-5) | Layer metadata retrieved |
| [02. Choose feeder](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=9-64) | Design context and screenshot retrieved |
| [03. Home](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=9-94) | Design context and screenshot retrieved |
| [04. Bowls](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=9-325) | Layer metadata retrieved |
| [05. Schedule](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=9-452) | Layer metadata retrieved |
| [06. History](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=9-581) | Design context and screenshot retrieved |
| [07. Settings](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=9-714) | Design context and screenshot retrieved |
| [08. Hardware diagnostics](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=9-874) | Layer metadata retrieved |
| [09. Offline dashboard](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=10-4) | Layer metadata retrieved |
| [10. No assigned feeder](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=10-191) | Layer metadata retrieved |
| [11. Feed confirmation](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=10-213) | Design context and screenshot retrieved |
| [12. Edit schedule](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=10-311) | Layer metadata retrieved |
| [13. Notification preferences](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=10-412) | Layer metadata retrieved |
| [14. Local development mode](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=10-514) | Layer metadata retrieved |
| [15. Feed request pending](https://www.figma.com/design/mKTtRvWkxZHsRzkDt6LvRs?node-id=11-13) | Design context and screenshot retrieved |
