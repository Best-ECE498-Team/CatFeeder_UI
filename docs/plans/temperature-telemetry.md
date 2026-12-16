# Temperature telemetry plan

See the [specification](../specs/temperature-telemetry.md) and [ADR](../adr/0001-pawplate-subsystem-communication.md). The app slice uses the specified HTTP responses as test fixtures. SSH inspection located the Pi backend under `~/PawPlate/backend`.

## T01 Decode hardware status

- Depends on: none
- Covers: AC-01
- Verify: Mock `GET /status` with legacy data, valid readings, and malformed fields. Assert the decoded status and preservation of legacy fields.

Extend `UI/services/pawplateApi.ts` and cover the optional contract through its public status call.

## T02 Show the temperatures and manage refreshes

- Depends on: T01
- Covers: AC-02, AC-03
- Verify: Exercise Home with an injected clock, responses, focus, and lifecycle events. Verify stale transitions, resume, and overlap protection. Run the UI regressions, type check, and mobile bundle exports.

Update `PawPlateContext` and Home. Keep the Settings button on the shared manual refresh path.

## T03 Implement the Pi telemetry response

- Depends on: T02
- Covers: AC-04
- Verify: Run the Pi backend tests with simulated serial input and a fake clock. Confirm valid replies populate `/status.hardware`, malformed replies do not refresh the cache, and thermistor values remain available as stale when the board stops responding.

Add the polling and cache logic in `backend/temperature_telemetry.py`, expose it through `backend/app.py`, and add tests in `backend/test_temperature_telemetry.py`. Remote edits require explicit approval. The deployed backend virtual environment lacks `pyserial`, and the Pi's standard-library serial support includes the ADR baud rate.

## T04 Verify the external telemetry path

- Depends on: T03
- Covers: AC-04
- Verify: On the test LAN, read `/status` and compare the phone display to the STM32 diagnostic reading. Disconnect and reconnect the board and verify both link states and camera availability.

Confirm the deployment, actual UART device path, matching firmware revision, and sensor validity before bench verification on the test board and phone. Firmware work stays with its owner.
