# ADR 0001 · PawPlate subsystem communication

- Date 2026-12-15
- Status Proposed
- Related work [PawPlate milestones](../plans/pawplate-milestones.md)

## Context

The Expo app already calls the Raspberry Pi over HTTP. `GET /status` feeds the Home and Settings connection UI. Detection requests and local history have their own paths. The STM32 configures a dedicated Pi UART, and its thermal module has integer Celsius getters for three NTC channels. The Pi communication task and protocol header are still scaffolds. Thermal diagnostic output uses the separate ST-LINK virtual COM port. [App API](../../UI/services/pawplateApi.ts) · [Firmware UART](../../../CatFeeder_Firmware/CatFeeder/Core/Src/usart.c) · [Pi task](../../../CatFeeder_Firmware/CatFeeder/App/Communication_Module/Src/comm_pi_task.c) · [Thermal ADC interface](../../../CatFeeder_Firmware/CatFeeder/App/Thermal_Module/Internal/thermal_adc_driver.h)

The first slice is read-only temperature telemetry for one Pi and its attached board on the demo network. The Pi backend source and deployment are still unidentified. Before implementation, the firmware and Pi owners need to confirm the UART settings and sensor validity behavior. The product owner needs to confirm the Home labels describe what each NTC measures. The app and Pi owners need to confirm that extending `/status` is compatible with deployed callers.

## Options considered

| Option | Trade-off |
| --- | --- |
| Pi polls UART4 and adds a snapshot to `/status` | Reuses the app’s HTTP path and the dedicated STM32 port. The Pi owns a small in-memory cache and freshness tracking. |
| STM32 pushes readings and the Pi streams them to the app | Fits higher-rate measurements or multiple asynchronous event types. It requires stream lifecycle and reconnect handling on both links for a screen that currently needs only the latest value. |
| Pi reads the ST-LINK diagnostic console | Useful for a bench comparison. The console’s human-readable output and debug-port dependency couple the app path to diagnostic tooling. |

## Decision

**Propose the Pi as the gateway.** The STM32 owns sensor sampling and validity, the Pi owns UART communication and the last verified snapshot, and the app owns presentation and when it refreshes. Supabase can be considered separately for durable history. The first slice works on the local network with the Pi’s in-memory snapshot.

```mermaid
flowchart LR
  UI[Expo app] -->|GET /status| PI[Raspberry Pi gateway]
  PI -->|Cached temperature snapshot| UI
  PI -->|UART4 temperature request| STM[STM32 thermal and communication tasks]
  STM -->|Validated sensor snapshot| PI
```

### STM32 · sample and reply

The thermal task publishes the latest completed snapshot with a monotonic sampling tick and per-channel validity. The communication task copies it atomically and replies from that copy. Serial requests do not trigger sensor conversions. A channel with no completed conversion or a known fault reports `NA`. The current NTC getters leave open- and short-circuit handling as a TODO. Establish validity with the firmware owner before treating these measurements as reliable. Values are signed integer degrees Celsius, matching the current getters. Source names identify the NTC channels, without assuming the NTC measures food temperature. [NTC implementation](../../../CatFeeder_Firmware/CatFeeder/App/Thermal_Module/Src/thermal_adc_driver.c)

Use the existing UART4 configuration as the starting point, 1,000,000 baud, 8 data bits, no parity, one stop bit, and no hardware flow control. Reuse the platform UART DMA interface where it fits the Pi port. Confirm sustained, clean communication with the actual Pi adapter on the bench before accepting the setting. [UART DMA interface](../../../CatFeeder_Firmware/CatFeeder/Platform/Inc/uart_dma_port.h)

### Pi ↔ STM32 · version 1 temperature request

Use bounded ASCII lines. Each line is a comma-separated body, `*`, four uppercase hexadecimal checksum characters, and LF. Maximum length is 96 bytes including LF. CRC-16 applies to the ASCII body before `*`, with polynomial `0x1021`, initial value `0xFFFF`, no bit reflection, and no final XOR. Include the same golden vectors in both implementations.

```text
1,TEMP?,42*B4C8
1,TEMP,42,120,31,5,6*F8D3
1,TEMP,43,80,31,NA,6*974C
```

The request contains the version, operation, and unsigned 32-bit request ID. The reply echoes the ID, then returns the unsigned sample age in milliseconds and values for heater NTC, cooler 1 NTC, and cooler 2 NTC in that order. Before the first completed snapshot, reply with age `NA` and all three channels `NA`. Keep one outstanding request. Discard overlong frames through the next LF, reject bad checksums, unsupported versions, malformed fields, and unmatched IDs, and leave the last verified snapshot unchanged. Drain old serial input when opening the port and use a new request ID for each poll. Size and time limits apply even when the board sends no valid reply.

### Raspberry Pi · own link state and serve HTTP

Poll the board in the background, starting at one request per second with a 200 ms reply deadline. Measure time using the Pi’s monotonic clock. Compute a conservative sample age from the board-reported age, request round-trip time, and elapsed time on the Pi since receipt. For HTTP, derive freshness from that age on every response. A link is `online` while a valid reply was received within five seconds, `unreachable` after that period or when opening the port fails, and `unknown` during initial startup within that window. A valid reply with no sample can establish that the board is online. A bad frame cannot extend either link or sample freshness. These timing values are initial bench targets.

Extend `GET /status` with the optional `hardware` object. Serve it from the cache so a slow or unplugged board cannot block the HTTP response. Preserve existing top-level fields and their current meaning for older clients. A deployed Pi without the new firmware or gateway fields can continue to serve the existing `/status` contract.

```json
{
  "hardware": {
    "board_link": "online",
    "sample_age_ms": 140,
    "temperatures": {
      "heater_ntc": { "celsius": 31, "state": "fresh" },
      "cooler_1_ntc": { "celsius": null, "state": "unavailable" },
      "cooler_2_ntc": { "celsius": 6, "state": "fresh" }
    }
  }
}
```

Use `sample_age_ms: null` before any snapshot. A valid channel is `fresh` through five seconds and `stale` afterward or when the board link is unreachable. Retain the last verified reading in memory on a transport failure. If a valid reply marks a channel unavailable, report `celsius: null` for that channel immediately. Pi restarts begin with an empty cache. Keep existing camera endpoints independent of board availability.

### Expo app · display freshness and availability

Extend the existing `PawPlateStatus` model and validate the optional hardware fields at the API boundary. Missing or malformed hardware data renders as unavailable while existing connection and detection fields continue to work. Home reads valid temperatures from `PawPlateContext` and displays the board link separately from Pi reachability. Foreground Home refreshes use the existing status API with one request in flight, starting at two-second intervals. Keep manual refresh and stop polling when Home loses focus or the app backgrounds.

While a refresh is queued or failing, age the last response locally. When the Pi request fails, show Pi unreachable and label any last-known temperature stale. On resume, update its age immediately and request fresh status. A successful scan only updates the camera/Pi connection.

### Walkthrough and future commands

- **A valid sample.** The STM32 replies to request `42` with a heater NTC reading of 31 °C and a 120 ms sample age. With a 20 ms round trip, the Pi can return a 140 ms age on an immediate HTTP read. The app shows 31 °C as fresh.
- **The board loses its link.** The Pi continues to serve `/status`. After the freshness window, the API marks the board unreachable and its last-known values stale. The app can still show the Pi as reachable. If the board reconnects and reports cooler 1 `NA`, the app replaces that channel’s stale value with unavailable.
- **A later feeding command.** Keep the phone on the same Pi API boundary. Define caller authorization, command identity, accepted versus completed outcomes, and retry behavior for the execution owner before exposing a mutation. The STM32 remains responsible for reporting the physical outcome. A camera result, UART reply, or successful HTTP response alone does not confirm a feed. Schedule execution ownership and durable command deduplication remain separate decisions.

## Consequences and verification

The app can release its optional status fields independently of the firmware. Freshness needs explicit tests because a live Pi can retain old board data. The Pi holds only the latest snapshot, so a restart discards cached temperatures. Revisit streaming if the product later needs higher-rate readings or asynchronous notifications.

| Public surface | Completion check |
| --- | --- |
| STM32 UART4 | With the Pi port attached to a test board, check a stable NTC value against the diagnostic reading. Verify the two reply examples, bad CRC, overlong frames, an old request ID, and a channel marked `NA`. |
| Pi `/status` | With a fake serial device and clock, verify fresh, stale, unavailable, reconnect, and empty-cache states. Verify slow or invalid replies leave HTTP responsive and existing status fields intact. |
| App Home | Use mocked status responses for an older Pi, a good snapshot, one invalid channel, stale data, and total Pi failure. Then verify on a phone that unplugging the STM32 leaves Pi status reachable and changes temperature status. |

The sample checksums were verified locally. Pi source, deployed response shapes, UART behavior, and sensor validity still require the Pi repository and a test board. No firmware protocol or application code is changed by this proposal.
