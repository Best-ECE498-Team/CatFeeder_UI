# Temperature telemetry specification

The implementation request uses [ADR 0001](../adr/0001-pawplate-subsystem-communication.md) as the proposed integration contract. The mobile app is authorized for edits. The Pi repository and deployed service are external dependencies. The STM32 repository is read-only.

## Outcome

Home shows three named NTC readings and distinguishes a reachable Pi from a reachable STM32. Older Pi versions can continue to serve the existing status contract.

## Required behavior

- R-01 Decode optional `/status.hardware` at the HTTP boundary. Keep existing status fields and normalize invalid individual readings to unavailable. A reading requires a valid numeric sample age and a signed integer Celsius value.
- R-02 Show Pi reachability and STM32 link health separately. Display the heater, cooler 1, and cooler 2 NTC measurements as fresh, stale, or unavailable. Use the five-second threshold from the ADR. Account conservatively for elapsed HTTP time and age the view between responses. Preserve last valid values as stale after a failed status request.
- R-03 Refresh immediately on foreground Home focus, then every two seconds while active. Stop starting polls off Home or in the background. Share the single-request limit with manual refresh and keep manual status feedback.
- R-04 With the external components available, verify that the Pi translates the ADR’s UART snapshot to `/status` and preserves its camera service when the board drops off the link.

## Interfaces and constraints

The ADR defines the UART frame, hardware JSON fields, and Pi polling rules. The normal app entry points are Home and the shared `/status` client. Status failures affect the existing connection feedback and hardware freshness. Camera scans, cloud persistence, schedules, and hardware control remain outside the telemetry slice.

## Acceptance criteria

- AC-01 Given an old payload, malformed hardware, or one invalid sensor, the `/status` client preserves legacy fields and exposes only valid telemetry (R-01).
- AC-02 Given fresh, stale, unavailable, delayed, and failed responses, Home shows the corresponding labels and keeps Pi reachability separate from board health (R-02).
- AC-03 Given focus, background, resume, and overlapping refresh requests, the app polls only on foreground Home, refreshes on return, and sends at most one status request at a time (R-03).
- AC-04 On a test feeder, match a displayed temperature to the STM32 diagnostic reading. Disconnect the board and observe stale temperatures while the Pi continues serving `/status` and its camera service (R-04).

## Verification

Use mocked HTTP, clock, focus, and app-state events for the app checks. Run the existing UI tests, TypeScript check, and Android and iOS exports. AC-04 requires the Pi backend source or deployed access, the matching firmware, and a test phone and feeder.
