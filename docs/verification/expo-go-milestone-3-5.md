# Expo Go manual checklist for PawPlate Phase 3

Use an isolated development feeder in Group 53’s Supabase project. Record the app revision, phone model, OS, Expo Go version, simulator scenario, test time zone, and pass or fail for each check. Record feeder, scan, and request IDs when comparing results. Keep credentials outside the test log.

## Set up

1. Provision two disposable accounts and a development feeder owned by the first account. Register bowls at positions 1–3. The second account starts without access to that feeder.
2. On the approved Linux test host, start the cloud-backed simulator on a spare loopback port with a dedicated persistent state directory, the server-only Supabase settings, and `PAWPLATE_SIM_REMOTE_COMMANDS=1`. Keep its port and state directory consistent across restarts. [Simulator configuration](../../backend/README.md#simulator-remote-commands)
3. In `UI/.env`, supply the Group 53 HTTPS URL and publishable key. For the cloud checks, set `EXPO_PUBLIC_PI_API_URL=http://127.0.0.1:18352` so the phone stays isolated from the live Pi API. Start Metro from `UI/` with `npx expo start` and open its QR code in Expo Go. Connect the phone and workstation to the same network, or use Expo’s tunnel for Metro. [Expo Go connection options](https://docs.expo.dev/get-started/start-developing/)
4. For the operator scan, run the following on the simulator host. Substitute the approved loopback port if it differs.

   ```bash
   curl -fsS http://127.0.0.1:18352/status
   curl -fsS -H 'Content-Type: application/json' \
     --data '{"bowl_id":3}' http://127.0.0.1:18352/detect-food
   ```

For the simulator outage, use the isolated test harness to interrupt the simulator's Supabase requests. A dedicated test host can also be taken offline from its local console while the phone and Metro remain connected. Keep the loopback API available for the scan and restart.

## Run on Android and iOS

| Check | Action | Expected result |
| --- | --- | --- |
| Sign-in keyboard | On iPhone, open **Settings > Cloud account**, enter the owner email, then tap **Password**. With the keyboard open, scroll to and tap **Sign in**. | The focused input is visible above the keyboard, the password is masked, and **Sign in** responds to the first tap. |
| Session restoration | Sign in under **Settings → Cloud account** as the owner. Close Expo Go, relaunch, and reopen Settings. | The session restores and shows the assigned feeder without another sign-in. |
| Status and scan | Open Home, Bowls, and History while the operator runs the loopback scan. | Home shows synced simulator status. Bowls shows the latest result for the selected bowl. History shows the scan once. The operator matches its source detection ID and feeder to the cloud detection and event. |
| Manual command and retry | In Bowls, request one **Remote simulator feed**. Try an immediate second tap. If the response becomes uncertain, use **Retry the same request** or **Check existing request**. | The same request moves from waiting to accepted to a terminal outcome. The simulator starts one feed for that request ID. |
| Schedule | In Schedule, add a remote daily schedule for a future minute in the displayed time zone. Edit its time, enable it, wait for its outcome, then disable and delete it. If possible, restart the simulator during the same scheduled minute after completion. | The requested bowl feeds once. The outcome appears on Schedule. Restart and retry produce no extra run. |
| Phone connectivity | Open a synced screen, then turn off phone Wi‑Fi and cellular data. Restore connectivity after the cloud refresh reports failure. | The screen labels its last successful read or reports cloud data unavailable. After reconnecting, it refreshes. A pending manual attempt can be checked using the same ID. |
| Simulator connectivity | With the simulator’s cloud connection interrupted by the test operator, run a loopback scan, stop the simulator, then restart it with the same state directory while the connection is still down. Restore cloud connectivity. | Local scanning and saved results remain available. Home shows the cloud status as last reported after it ages. Once connected, the saved scan appears once, status refreshes, and any locally confirmed feed outcome can appear without a new serving. |
| Sign-out and non-owner | Sign out, then sign in as the other account. Check Settings, Home, Bowls, and Schedule. | The former account’s cloud data and controls disappear. The other account cannot see the feeder’s data or submit a command for it. |

For the separate LAN path, configure Expo Go to use an isolated **local-only** simulator that is reachable from the phone, then run the [Phase 2 phone checklist](expo-go-milestone-2-8.md). The cloud-backed simulator stays on loopback.

Restore the developer’s previous app environment after testing. Remove the disposable schedules, request and telemetry records, bowls, feeder, and accounts. Stop the isolated simulator and revoke any temporary server key used for the run.
