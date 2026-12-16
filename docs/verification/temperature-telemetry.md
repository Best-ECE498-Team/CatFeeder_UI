# Temperature telemetry verification

Verified on December 15, 2026, using the `20261215-Adding_Temperature_Telemetry` working tree based on `b0737a2`. The integration check connected the Expo app's status client and Home test harness to an isolated FastAPI listener on PawPlate. The listener used the production UART driver on a pseudo-terminal and was exposed only through an SSH tunnel. [Specification](../specs/temperature-telemetry.md) · [Implementation plan](../plans/temperature-telemetry.md)

| Check | Evidence | Result |
| --- | --- | --- |
| AC-01 · Status compatibility | `npm test` from `UI/` covered legacy and malformed payloads. The Pi tests preserved all seven existing `/status` fields when telemetry was disabled. | Passed |
| AC-02 · Home renders telemetry | A valid UART reply showed `31 °C` and `-2 °C` as fresh and one channel as unavailable. Bad checksums and mismatched IDs left the last valid readings intact. When valid replies stopped, Home showed stale readings and an unreachable STM32 while the Pi remained reachable. Resumed replies displayed the new readings. | Passed with simulated UART |
| AC-03 · Refresh lifecycle | The UI tests exercised focus, background and resume events, delayed and failed status responses, and overlapping manual and automatic refreshes. | Passed |
| AC-04 · Physical feeder | The simulated UART-to-HTTP path passed and the temporary listener shut down cleanly. Comparing against a physical STM32 reading and confirming camera behavior with the board unplugged require the matching firmware, a configured UART device, a feeder, and a phone. | Blocked on hardware |
| App regressions and bundles | From `UI/`, `npm test` passed all 14 tests, `npx tsc --noEmit` passed, and `npx expo export --platform android --platform ios` produced both bundles. | Passed |
| Pi backend regressions | From `~/PawPlate/backend`, `./venv/bin/python -B -m unittest -v test_temperature_telemetry` passed all six tests. They covered protocol validation, freshness, reconnect, and `/status` compatibility. | Passed |

To reproduce the integration scenario, start an isolated Pi backend instance bound to loopback with `PAWPLATE_UART_PORT` pointing to the slave end of a pseudo-terminal. Feed it ADR v1 replies from the master end, including valid replies, a bad checksum, a mismatched request ID, a period of silence, and recovery. Forward the test listener over SSH and point the app client at it with `EXPO_PUBLIC_PI_API_URL`. Camera calls were stubbed in the isolated instance. [UART and HTTP contract](../adr/0001-pawplate-subsystem-communication.md)

The updated Pi backup contains seven Python source files and a `SHA256.json` manifest. The three telemetry implementation files matched the hashes recorded during verification. The source backup is at `~/PawPlate-backups/backend-telemetry-20261216T034601Z-vfdczy0e` on the Pi. It excludes the virtual environment, credentials, and generated camera data.
