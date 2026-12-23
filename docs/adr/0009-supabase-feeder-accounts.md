# 0009 Supabase feeder accounts

December 20, 2026. Implemented for milestone 3.0.

PawPlate uses Group 53’s existing Supabase Auth and Data API. The project assigns each feeder to one Auth user through `feeders.owner_id`. RLS derives this ownership from the authenticated session on reads of feeders and their dependent records. A project administrator provisions an account and associates its feeder. The app lists assigned feeders and their ten most recent authorized events. It uses a publishable key and the signed-in user’s session.

Settings owns the cloud sign-in and activity display. iOS and Android persist the session in Expo SecureStore and refresh it in the foreground. The app drops in-memory account data when the account signs out or changes. The five existing tabs retain their Pi and simulator connections and storage. Cloud schedule records currently use `local_only` execution status. Simulator schedules execute through the simulator, and production schedule execution remains a later decision. Cloud telemetry writes belong to milestone 3.1.

## Run and verify

1. Set `EXPO_PUBLIC_SUPABASE_URL` to the Group 53 project URL and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to its publishable key in `UI/.env`. See [the environment template](../../UI/.env.example) and [the project dashboard](https://supabase.com/dashboard/project/drliomxpvhebeixybzxf).
2. Start Expo from `UI/` and open **Settings → Cloud account**. With both cloud variables unset, the account card is hidden and local use requires no cloud settings.
3. For live authorization verification, provision two disposable email/password users and one development feeder owned by the first user. Add one bowl and one recent feeder event under that feeder. Set `PAWPLATE_TEST_OWNER_EMAIL`, `PAWPLATE_TEST_OWNER_PASSWORD`, `PAWPLATE_TEST_OTHER_EMAIL`, and `PAWPLATE_TEST_OTHER_PASSWORD` as process environment variables. Supply the matching `PAWPLATE_TEST_FEEDER_ID`, `PAWPLATE_TEST_BOWL_ID`, and `PAWPLATE_TEST_EVENT_ID`.
4. From `UI/` run `node tests/cloud-authorization.mjs` with Node 22.18 or newer. The check verifies owner reads, denial of the second account’s reads and writes, restoration, and sign-out. It creates a disabled schedule and removes it during cleanup. Remove the disposable fixture and users after the run.
5. On a phone, sign in as the fixture owner, relaunch Expo Go, and confirm the feeder and event return in Settings. Sign out, check that they disappear, and sign in as the other account to confirm they stay hidden.
