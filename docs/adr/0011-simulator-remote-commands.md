# 0011 Simulator remote commands

December 20, 2026. Implemented for milestone 3.2 and verified with the isolated Linux simulator and Group 53’s Data API.

The app uses the signed-in account and its publishable key to submit a manual request or edit a cloud schedule. PostgreSQL row-level security limits the request table to the current feeder owner and its original requester. The existing bowl-to-feeder foreign key prevents crossing feeders. Remote schedule writes retain the existing owner policies and require the current owner to select a development feeder. The migration leaves existing schedules opted out. [Applied migration](../../supabase/migrations/20261220231158_simulator_remote_commands.sql)

A simulator with `PAWPLATE_SIM_REMOTE_COMMANDS=1` uses the server-only credential to claim work for its configured development feeder. The claim records acceptance in one transaction before invoking the existing food preflight, UART simulator, and operation lock. Clients can read the outcome but only the server can claim a request or change its status.

The app persists a manual request UUID before sending it. Repeated submissions with that ID return the same request, and a feeder can have only one active manual request. An unclaimed manual request expires in two minutes. A claim with no result after one minute becomes unconfirmed. The simulator can retry publishing a result, and it never reclaims an already accepted request. This favors preventing a second serving over retrying an interrupted serving automatically.

The cloud worker evaluates enabled remote schedules in each schedule’s IANA time zone. A schedule can claim one run per local calendar day, including during the repeated hour at the end of daylight saving time. A missed minute is skipped. Editing or disabling a schedule takes effect before the next claim. A request already claimed can finish. An ownership transfer requires the new owner to save the schedule before it runs again.

## Verify

1. Start the isolated simulator with its [server-only Supabase settings](../../backend/README.md#simulator-remote-commands). The development feeder must have three bowls and an assigned owner.
2. As the owner, use **Bowls → Remote simulator feed**. Verify the selected bowl and the terminal result. Repeat the same request ID and verify just one feed.
3. Use **Schedule → Remote simulator schedules** to create a daily schedule, edit its time, and enable it. Verify the outcome, then disable and delete the schedule. Restart the simulator during the same scheduled minute and check that the occurrence does not run twice.
4. Repeat the request and schedule checks as a second account. Its queries should exclude the first feeder’s results, and it should be unable to submit a feed or edit that feeder’s schedules. [Rollback-only SQL assertions](../../supabase/tests/simulator_remote_commands.sql)
