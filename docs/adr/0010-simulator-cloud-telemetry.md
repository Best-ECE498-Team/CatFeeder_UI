# 0010 Simulator cloud telemetry

December 20, 2026. Implemented for milestone 3.1 and verified with the isolated Linux simulator and Group 53’s live Data API.

The isolated simulator publishes through the existing Supabase Data API. Its background worker reads the same status as the Pi gateway’s `GET /status` and the simulator’s locally saved classifications. A server-only secret key authenticates the worker. Supabase must report the configured feeder as a development feeder with bowls at positions 1–3 before the worker writes. Use one simulator process per cloud feeder.

| Data | Existing table | Identity |
| --- | --- | --- |
| Latest simulator status | `feeder_events` | One `simulator_status` row per feeder, updated every five seconds. The details contain the status snapshot without the Pi address. |
| Saved classification | `food_detections` | Stable row ID derived from feeder and scan IDs. The scan ID is also stored as `source_detection_id`. |
| Scan activity | `feeder_events` | Stable `simulator_detection` event ID for the same feeder and scan. The event details include the source detection ID. |

The worker retries saved classifications while the simulator is running. A partial write can be repeated without duplicating the classification or event. Scan and status routes continue using local data during a cloud outage. The launcher uses a disposable home by default. [Milestone 3.3 adds restart-safe offline delivery](0012-simulator-offline-sync.md).

Home shows the owner’s cloud simulator status, Bowls shows the latest cloud classification per bowl, and History shows up to 100 cloud scan events from the past 30 days. History matches a local scan with its cloud event by source detection ID. Older local History entries can match by bowl and capture time. The app labels retained cloud data when refresh fails, marks cloud status older than 20 seconds as last reported, and clears cloud data on sign-out.

## Verification

1. Configure the [simulator’s server environment](../../backend/README.md#simulator-cloud-telemetry) with an isolated owned development feeder. Start the Linux simulator using `python -B serve_simulator.py` and the app using its existing [cloud account configuration](0009-supabase-feeder-accounts.md).
2. Scan a bowl using `POST /detect-food` with `{"bowl_id":2}`. Match the returned scan ID and bowl position to one `food_detections` row and one `simulator_detection` event for the development feeder. Check that the `simulator_status` row advances.
3. Open Home, Bowls, and History as the owner. Confirm the scan appears once, and that a second signed-in device can read the same scan. Sign in with an account that does not own the feeder and confirm its telemetry is absent.
4. Interrupt the simulator’s Supabase connectivity while keeping the local API available, scan again, then reconnect. Confirm local scanning still works and the new result and event each appear once in Supabase. Stop the simulator and verify Home shows its last reported status.
