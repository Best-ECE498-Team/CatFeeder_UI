# 5.2 · Failure scenarios

T19 / AC-15, merged code `3ba216b`. Use the [5.1 environment and commands](phase5-regression.md). The matrix traces those same 66 UI, 51 Windows, 43 Linux and one Linux restart tests. These runs used mocked transports, the verified offline research model on generated input, in-memory UI fixtures, loopback HTTP and Linux PTYs only. No physical port or paid transport. Mocked refusals establish behavior for the exercised paths only. The [firmware gap](phase5-uart.md) remains a physical blocker.

## Fault matrix

Each row describes passing automated assertions. Python file references are relative to backend. The app checks are in UI/tests/pawplate.test.mjs.

| Injection and required safe outcome | Observed result | Evidence |
|---|---|---|
| Broken framing, unsupported operation, wrong ID, delayed or duplicate reply must not refresh status | Bad CRC, invalid version, truncated and overlong frames rejected. Valid split frame restored the sample. Late response left startup unknown then unreachable. Wrong ID could not extend freshness. | test_temperature_telemetry.py:51–96, test_simulate_telemetry.py:13–49, extra probe below |
| Lost position confirmation must prevent capture | Four rejected positions returned 503. One prior capture survived, then bowl 3 recovered. Partial batch retained the earlier result. | test_bowl_positioning.py:68–83, test_integrated_detection.py:26–38 |
| Missing feed reply must cause status lookup only | One SIM_FEED followed by two SIM_FEED? calls. Silence ended unconfirmed and heat failure ended failed. A running ID stayed running until completion. Conflicting bowl and concurrent command returned 409. | test_manual_feeding.py:57–69,107–146 |
| Interrupted scheduler, disabled slot, DST repeat and downtime must not trigger replay | Disabled slot did not start. A persisted running row became unconfirmed. Busy slot skipped. Repeated Toronto 01:30 fired once, missed minute did not catch up. | test_feeding_schedules.py:31–94 |
| Simulated jam, sensor loss and unsafe heating must inhibit progress | Jam blocked scanning. Explicit recovery left the original failure intact. Missing sensor skipped a feed. Overheat stopped before door opening or lift and recovery waited for cooling. | test_fault_recovery.py:21–69, test_thermal_monitoring.py:84 onward |
| Loss of power mid-cycle must leave outcome uncertain | Depletion gave zero battery, unreachable controller and power_lost. After wall power returned the same ID remained unconfirmed. A scan could proceed. | test_power_monitoring.py:55–94 |
| Lost cloud claim or completion must never repeat dispatch | Lost claim produced zero starts. Lost completion retried only the outcome PATCH after restart. One claim, two outcome attempts, one completed outcome and two scans and events in the offline replay. | test_simulator_commands.py, test_simulator_offline.py:97–162 |
| Empty, unclear, invalid and unavailable model results must avoid false success | Empty and unclear preflights skipped feeding. Invalid or low confidence fixture results became unclear. Invalid configuration or altered model failed closed. | test_integrated_detection.py, test_ai_detection.py, test_pawplate_inference.py |
| Provider timeout, malformed result and missing usage must fail closed | Incomplete or uncertain output was rejected. Offline, unknown usage and timeout held reservations. No duplicate request or extra dispatch after exhaustion. Valid fixture usage settled once. | test_ai_fallback.py:61–128 |
| Zero budget, stale policy, price conflict, revocation or ownership transfer must block sending | Denied calls made zero provider posts in guarded cases. Expired settings and conflicting prices suppressed usage readiness. A capture could not inherit a new policy or owner. | test_ai_settings.py, test_bowl_analysis.py, test_ai_fallback.py |
| UI must retain pending or stale state without inventing success | One pending remote request after confirmation. Refresh restored a lost scan then cleared it after simulator restart. Cached faults hid recovery offline. Guarded recovery started no feed. | UI tests for remote bowl confirmation, lost response, cached faults, guarded recovery and cloud freshness |

Manual request IDs are held in process memory. A restart is no guarantee that resending a manual POST will deduplicate. Leave ambiguous outcomes unconfirmed. Cloud outcome retries and persisted scheduler claims have different persistence boundaries. The hardware owner must resolve durable command identity and execution lookup before integration.

## Focused Linux repeat

In the same clean Linux backend, `python -B -m unittest -bv test_temperature_telemetry test_simulate_telemetry test_manual_feeding.ManualFeedingTests.test_missed_uart_confirmation_retries_status_without_restarting` repeated 12 tests in 0.282 s, all passed with no skips. Four additional assertions passed under `python -B`. A future reply and duplicate older reply could not restore the link until the next matching exchange.

```python
from test_temperature_telemetry import TelemetryTests, t
from simulate_telemetry import decode_command
assert decode_command(t.frame("1,UNSUPPORTED,42")) is None
x = TelemetryTests()
x.setUp()
old = t.frame("1,TEMP,42,0,31,5,6")
early = t.frame("1,TEMP,44,0,80,5,6")
x.port.chunks = [early + old + old]
x.worker.poll()
assert x.worker.status()["temperatures"]["heater_ntc"]["celsius"] == 31
x.now = 6*t.SECOND
x.port.chunks = [old + early]
x.worker.poll()
assert x.worker.status()["board_link"] == "unreachable"
x.port.chunks = [t.frame("1,TEMP,44,0,29,5,6")]
x.worker.poll()
assert x.worker.status()["temperatures"]["heater_ntc"] == dict(celsius=29, state="fresh")
```

## Independent review and budget control

Specification review found that the zero-limit test in test_ai_settings also had prior charges. The Windows model checks require the verified private bundle and both environment variables listed in the 5.1 report. To isolate the limit, ran the following against a fresh test ledger in the Windows 5.1 environment. Zero limit returned HTTP 403 with zero posts. Restoring the fixture policy gave HTTP 200 with one mock post. No external provider was contacted.

```python
from test_ai_settings import SettingsTests, json, uuid4
x = SettingsTests()
try:
    x.setUp()
    assert x.save().status_code == 200
    assert x.usage()['requests'] == 0
    x.file.write_text(json.dumps(dict(x.policy, limit_nano=0)))
    denied = x.send().status_code
    assert denied != 200
    x.post.assert_not_called()
    x.file.write_text(json.dumps(x.policy))
    assert x.send(request_id=str(uuid4())).status_code == 200
    x.post.assert_awaited_once()
    print(denied, 'zero posts, control 200 one mock post')
finally:
    x.doCleanups()
```

## Native simulator

Owner authorized iPhone Expo Go against isolated fixtures only. Start `python -B serve_simulator.py --port 18512 --timezone UTC --fault actuator` in the clean Linux backend. Use a temporary phone-restricted relay to that loopback simulator, check all three simulator capability flags before forwarding, and reject credentials. Launch the main UI project with Expo Go on LAN port 8413, cache cleared, signed-in Expo CLI, dotenv disabled, no cloud configuration, explicit simulator URL and the QA memory storage adapter. Do not use a physical endpoint. The existing scan-only QA fixture does not implement these mutations.

Desktop preflight confirmed an iOS development bundle with simulator address and memory fixture, no hosted project reference, and HTTP 403 for a desktop relay request. On December 28 the offline CLI launch prevented signed-in Expo Go access. After restarting with the existing matching Expo session and the same app isolation, the owner confirmed Simulator opened. The restricted relay returned 200 for schedule and detection reads. A first latest-detection lookup returned 404 before any saved scan. On December 29 two scan requests succeeded. The owner confirmed the Bowl 2 jam after one manual request. The simulator independently reported actuator_jammed with recovery available. A single recovery returned HTTP 200, active faults became empty, recovery became unavailable and the relay saw no automatic feed POST before the next user action. No schedules or runs existed at that checkpoint. The owner confirmed a new manual feed completed, checked History and created, edited and deleted a schedule. The relay saw the second manual POST return 200, schedule creation 201, two updates 200 and deletion 204. Final direct check found zero active faults, schedules and runs. No assertion about intermediate enabled state is inferred from HTTP status. The UTC simulator and Toronto phone workflow used local data only. The later [iPhone fixture](phase5-iphone.md) covered the remote schedule UI in memory. Hosted schedule mutations were outside this run. Mid-feed power loss was covered on Linux only.

The Expo and relay process exited, the simulator shut down cleanly, all three listeners closed, and the temporary WSL distribution was unregistered. No persistent phone test service, migration or physical operation.
