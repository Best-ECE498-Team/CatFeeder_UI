# 0012 Persistent simulator offline sync

Implemented for milestone 3.3 and verified on the isolated Linux simulator using a local Data API stand-in.

Start the isolated simulator with [`--state-dir`](../../backend/README.md#persistent-simulator-state) to retain its saved scans and pending cloud writes across restarts. The launcher holds a local lock for the directory while it runs. A SQLite database under the simulator results directory binds the state to the configured Supabase project and development feeder. Keep using the same directory and feeder when restarting.

Each completed scan already has its own local classification file. Those files are the pending detection records. The worker records a delivery receipt after Supabase acknowledges both the classification and its History event. A lost reply leaves the scan pending and retries the same two stable IDs. Acknowledged scans are skipped on restart. Status refreshes from the current simulator snapshot.

When a claimed feed finishes, the simulator persists its outcome before sending it. A later process can retry delivery without starting the feed. A known outcome can resolve an unconfirmed cloud record for the same claim. If the process stops before recording an outcome, the existing cloud timeout still leaves the claim unconfirmed. Cloud command expiry and the no-replay rule for accepted requests continue to apply.

## Verify

Run `python -B -m unittest -v test_simulator_offline` from `backend/` on Linux. The test runs the actual simulator over a private pseudo-terminal and exercises the existing HTTP client against a local Data API stand-in.

The test takes the endpoint offline immediately after a feed claim, waits for its local outcome, scans another bowl, and restarts the simulator while the endpoint is still down. After reconnecting, the test discards replies for committed writes and checks that the server has one record per scan and event, one completed feed outcome, and one feed claim. A further restart checks that acknowledged scans and outcomes are skipped.
