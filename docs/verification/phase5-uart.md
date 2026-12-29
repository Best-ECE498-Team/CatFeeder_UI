# 5.0 · STM32 compatibility audit

T17 / AC-13. Desktop source inspection on Windows, no board exchange. UI and backend at `3ba216bacb74ed938d83590cace5fb693e8aa24c` with the two supplied plan edits. Firmware at [58b3ac8](https://github.com/Best-ECE498-Team/CatFeeder_Firmware/tree/58b3ac82a850742031d0b3787bc0b88070acc627/CatFeeder), clean local checkout. The flashed revision is unknown.

**Physical integration is blocked.** The UART settings agree. The firmware does not implement a Pi protocol in this revision. The design and the gateway also disagree on framing. No simulator success resolves either issue.

## Source trace

Paths below are relative to firmware `CatFeeder/` and UI `backend/`. Recheck both revisions with `git rev-parse HEAD` and inspect the named files. From the firmware directory run `rg -n 'StartPiCommTask|huart4|TEMP\?|SIM_FEED' Core App Platform`. From the backend run `rg -n 'exchange\(|SIM_|TEMP\?' -g '*.py' -g '!test*'`.

* Firmware `Core/Src/main.c:108` calls UART4 initialization. `Core/Src/usart.c:92–103,264–309` configures full duplex, PC10 TX, PC11 RX and DMA. `Core/Src/app_freertos.c:167,213–221` creates the thread and supplies a weak delay loop. The application definition in `App/Communication_Module/Src/comm_pi_task.c:52–61` only calls `osDelay(1000)` in a loop. This is no response deadline. The sibling `comm_module.c` and `Inc/comm_pi_protocol.h` contain no command definitions or handlers. The generic DMA receive function in `Platform/Src/uart_dma_port.c:239` does not establish a UART4 application binding.
* [Design §3.1.6](../DESIGN_SPEC.md#316-serial-communication-interface) specifies two sync headers, length counting remaining bytes, command, optional payload and CRC-16, with rejection and resynchronization. Table 3.1.3 places Header16 low then high at offsets 0 and 1, one-byte length N+3 at 2, instruction at 3, N payload bytes starting at 4 and CRC16 low then high at N+4 and N+5. Header value, payload byte order, CRC parameters/coverage, opcode map and timeout values require agreement. No line terminator is specified. Debug VCP is separate.
* [ADR 0001](../adr/0001-pawplate-subsystem-communication.md) proposes ASCII v1. `temperature_telemetry.py:13–58,106–120,193–259` implements comma-separated ASCII, decimal numbers, star, four uppercase hex CRC digits and LF, maximum 96 bytes including LF. CRC over body only, polynomial 0x1021, seed 0xFFFF, no reflection or final XOR. Text has no multi-byte integer endianness. One serialized exchange per worker, uint32 poll ID wrapping to zero, 200 ms exchange deadline, nominal one-second polling. Invalid or late frames cannot refresh the cache. Subsequent polls use new IDs.

## Capability matrix

Every action below the transport row lacks an STM32 Pi-facing implementation at this pin. The last column assigns decisions and later bench checks. No action or bench test is authorized by this audit.

| Capability | Gateway or isolated PTY behavior and source | Firmware evidence and required decision |
|---|---|---|
| Transport | Linux raw 1,000,000 baud 8N1, no flow control. `app.py:19,65–71` uses the configured port or no telemetry. | UART4 configuration matches in source. Electrical and Pi owners must verify device, pin routing, voltage levels, common ground, console conflicts, DMA and sustained error rate. |
| Snapshot | `TEMP?,id` expects `TEMP,id,age_ms,heater,cooler1,cooler2` after version 1. Unsigned 32-bit age, signed 16-bit integer °C or NA per channel. NA age requires all NA. `temperature_telemetry.py:203–214,269–301` ages from send time. Over 5 s is stale. Without replies the link moves from unknown to unreachable. Open failure is immediately unreachable. HTTP connection alone proves no board health. | `App/Thermal_Module/Internal/thermal_adc_driver.h:52–57` declares NTC getters. No wire snapshot. Thermal and firmware owners must confirm sensor order, atomic sampling, validity, startup and rollover against diagnostics and disconnection. |
| Extended diagnostics | `SIM_THERM? → SIM_THERM` adds two heatsinks, three IR and modeled surface °C, heater, cooling and fault. `SIM_POWER? → SIM_POWER` carries source, percent or NA and charge state. `SIM_FAULT? → SIM_FAULT` reports ready/jammed. See `temperature_telemetry.py:15–17,61–103,217–224`. | Simulator only. Thermal, power and firmware owners must define actual sensors, cutoffs, stale/missing behavior, fault latching and brownout handling. |
| Homing and positioning | `bowl_positioning.py:15–49` restricts positioning to Linux PTYs. `SIM_MOVE,id,bowl` requires matching `SIM_POSITION` for 1–3 or fails on jam, wrong bowl or timeout. No homing command. | Mechanical and firmware owners must define home reference, position sensing, settling, motion deadline, safe stop and recovery after reset. The legacy camera label cannot confirm position. |
| Serving | `manual_feeding.py:21–51,66–89` sends one SIM_FEED with exchange ID, feed ID and bowl. It polls SIM_FEED? by feed ID after 100 ms waits within a nominal 7 s loop. SIM_FEED_STATE must match exchange, feed and bowl. Only complete means success. Lost outcome or power loss stays unconfirmed. `feeding_simulator.py:9–48` models index, heat, open, lift, dwell, lower, close. | No board ACK, progress, completion or durable lookup. Firmware and Pi owners must agree separate acceptance and terminal results, persistent deduplication across reboot, collision handling and reconciliation before retries. Manual API memory ends at restart. Schedule claims per local date ([ADR 0004](../adr/0004-simulated-feeding-schedules.md)) cannot guarantee board execution. |
| Interlocks and recovery | `fault_status.py:39–41`, `feeding_simulator.py:26–48`. SIM_RECOVER expects SIM_RECOVERY with busy, cooling, clear or recovered. Simulated rehome clears raised/open flags when permitted. No automatic refeed. | Firmware and safety owners must validate [§3.3.5](../DESIGN_SPEC.md#335-integration) down and closed before indexing, heating while closed and down, open before lift, down before close, sensor loss, jam, independent thermal shutdown, reset inhibition and verified safe rehome. |

**Adapter proposal for group review.** Resolve binary versus ASCII with the design owner first. Preserve the PTY codec and HTTP cache. Once approved, implement only a read-only board snapshot codec at the serial boundary with shared golden frames and bounded recovery. Reject unknown versions. Do not autodetect by sending probes or translate SIM commands into motion. Require separately reviewed firmware and bench evidence before exposing any physical operation.

## Parser vectors

Windows Python 3.13.17, from repo root. Eight assertions passed, zero failed or skipped. The empty termios module permits import only. These are Python checks with no serial I/O. Reproduce with `python -B` using this input.

```python
import sys, types
sys.modules['termios'] = types.ModuleType('termios')
sys.path.insert(0, 'backend')
from temperature_telemetry import parse, frame
assert frame('1,TEMP?,42') == b'1,TEMP?,42*B4C8\n'
assert parse(b'1,TEMP,42,120,31,5,6*F8D3\n', 42) == (120, (31, 5, 6))
assert parse(b'1,TEMP,43,80,31,NA,6*974C\n', 43) == (80, (31, None, 6))
assert parse(b'1,TEMP,42,120,31,5,6*F8D2\n', 42) is None
for body in ['1,TEMP,43,80,31,NA,6', '1,TEMP,42,NA,31,5,6',
             '1,TEMP,42,0,32768,5,6', '1,TEMP,42,' + '0'*80 + ',1,2,3']:
    assert parse(frame(body), 42) is None
```

The negative cases cover bad CRC, mismatched ID, inconsistent age, overflow and oversize. After protocol approval, firmware and Pi owners must add paired binary or approved ASCII fixtures, truncated frame followed by good frame, late duplicate after ID change, reboot during motion and lost terminal reply. Require bounded resync, no stale success and zero repeat motion. Firmware-owner review and physical validation remain pending.

Independent specification and standards review of report blob `dee66ef` identified two issues. Corrected the ID description and checked the framing offsets and byte order against Table 3.1.3. Reran the eight assertions after correction.
