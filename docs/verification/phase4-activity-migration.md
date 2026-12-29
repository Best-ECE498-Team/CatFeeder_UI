# Activity history migration review

## Local reconciliation

[Phase 5 follow-up](phase5-configuration.md#migrations-and-push) confirmed the three development versions on December 29. An authenticated IPv4 pooler was unavailable. The CLI no-op plan remains unverified.

On December 28, 2026, the working tree was aligned to the existing Supabase migration history. The project received no new migration. The approved [rollback-only role test](../../supabase/tests/phase4_owner_isolation.sql) is the only hosted write in this follow-up. It left no fixture rows.

| Active local file | Comparison to hosted history |
| --- | --- |
| [Foundation](../../supabase/migrations/20261117013751_pawplate_auth_backend_foundation.sql) | Restored from the original schema-only ledger entry. Replaced two introductory review and project-specific comments with a provenance note. |
| [Simulator commands](../../supabase/migrations/20261220231158_simulator_remote_commands.sql) | Original file unchanged. |
| [Activity](../../supabase/migrations/20261229000841_phase4_activity_events.sql) | Renamed the earlier local version and included the exact lock timeout and preconditions already recorded on the server. |

The ordered filenames, versions and SQL matched all three recorded statements after normalizing line endings, a byte-order mark, outer whitespace and the two foundation comments. A second read verified that the ledger payloads were unchanged. A fresh in-memory database successfully applied the active files in order. [Regression results](phase4-app-completion.md#final-results-by-suite) cover the real grants on schedule inserts.

The [push SQL](../../supabase/pending/20261223051605_phase4_push_notifications.sql) was moved byte-for-byte to `supabase/pending/`. Its old timestamp precedes its dependency on the activity schema. Leave it outside the automatic migration directory. If separately approved later, review it against the then-current schema, generate a fresh later version and verify the proposed plan. Do not replay the old activity version, edit the remote ledger or use a bulk push to resolve history differences.

The aligned Supabase CLI 3.8.0 dry run used a clean copy of only the three active files with `--skip-vault --dry-run`. It again exited 1 with `DbConfigIpv6Error` before producing a plan. An authenticated IPv4 pooler is required on this network for a successful CLI no-op check. The owner accepted this operational deferral for Phase 4. Require the no-op check before a future deployment. No production push or notification change occurred.

## Original review

**December 28, 2026 · Milestone 4.13.** The original activity SQL before adding the hosted transaction guards had SHA-256 `36e8552b09a6c30e3f8b469b1051868dd8b64436c9cd843130db5c835a0ef729`. This review used read-only hosted metadata and a disposable local database.

## Hosted installation after separate approval

On December 28 in Toronto (December 29 UTC), the owner approved this activity migration and one further disabled schedule creation and deletion on the existing development feeder. The CLI dry run failed before deployment. The linked Supabase migration service applied the reviewed SQL with a two-second lock timeout and precondition checks on schema absence, owner privileges and event write access. It recorded **`20261229000841_phase4_activity_events`** for the repository migration **`20261223051454_phase4_activity_events`**. These identify the same activity change. The separate push migration was excluded.

At installation time the original SQL and repository CLI state were left intact. No rollback was performed on the hosted project. No applied migration was rerun and no migration history was manually edited.

### Migration history and dry-run limits

The pre-deployment migration list contained the first two versions below. The original CLI dry run failed before producing a plan and its full output was not retained. After deployment, both the connector and a read-only SQL query returned exactly these three rows.

| Hosted version | Name |
| --- | --- |
| 20261117013751 | pawplate_auth_backend_foundation |
| 20261220231158 | simulator_remote_commands |
| 20261229000841 | phase4_activity_events |

The final ledger entry contains one SQL payload. Direct equality against the approved migration plus lock timeout and preconditions returned true. The push migration was absent. Catalog checks found neither its two tables, two functions nor either push trigger.

Two **post-deployment** CLI 3.8.0 checks used `supabase db push --workdir <copy> --remote=<project-ref> --dry-run`. The first copy contained the remote-command migration and the guarded activity migration only. The second contained byte-matched copies of all three repository migrations, including `20261223051605_phase4_push_notifications.sql`. The CLI exited 1 with `DbConfigIpv6Error` on both runs. Neither returned a list of changes. Both stdout files matched, as did stderr. Exact output is kept privately in `%LOCALAPPDATA%\PawPlate\acceptance\history413` under `activity-dry-run` and `repo-dry-run` with `.stdout` and `.stderr` extensions.

**Historical mismatch.** At installation the hosted timestamp differed from the repository filename and the original foundation file was missing. The [local reconciliation](#local-reconciliation) above resolves both differences. Push is still pending.

The hosted catalog then showed both triggers enabled, the expected definer/invoker split, trusted ownership, empty search paths and no direct client function or schema access. Both tables retained RLS and their seven policy names. Direct event writes were still denied to clients. Neither Supabase advisor named the new objects. Hosted fault injection was out of scope. See the [owner verification](phase4-app-completion.md#stage-b-history-highlight).

## Why History stayed stale

The hosted PostgreSQL 17.12 migration list ended at `20261220231158`. The hosted catalog showed only the updated-at trigger on schedules. There was no `pawplate_private` schema, schedule audit function, schedule history trigger or event trigger on `feeder_events`. The owner read policy was present. The missing logger explains why an approved disabled schedule could be created and deleted without leaving any schedule history. Installing it later would never backfill those two events.

## What changes

- The SQL creates the private schema if missing, restricts its use, creates two trigger functions and installs two row-level AFTER triggers. There are no new columns, tables, indexes, client write grants, RLS policies, backfills, command dispatches or notification registrations. It affects future writes throughout the project.
- `pawplate_remote_schedule_history` on `public.feeding_schedules` records remote schedule creation and deletion, including disabled schedules. A change of enabled state takes priority over other edits. Meaningful edits to bowl, time, time zone, recurrence or remote execution can produce an update. Identical saves and changes to remote owner alone are ignored. UPDATE checks the **new** remote flag, so switching to local-only is silent. DELETE checks the old flag.
- Each `schedule_change` event contains the feeder, bowl, statement time and informational status. Its details contain the action, schedule ID, local time and time zone. There is no schedule foreign key on the event. Removing the schedule leaves its events visible to the current feeder owner. Existing restrictive foreign keys on events can prevent later deletion of referenced feeders and bowls. The log does not identify the editor or reconstruct every prior value.
- `pawplate_simulator_fault_history` on `public.feeder_events` handles incoming `simulator_status` inserts and updates. It adds warning rows for distinct, newly active allowlisted faults when monitoring was observed, using the source timestamp. On update it compares the same status row, as written by [simulator sync](../../backend/simulator_cloud.py). It ignores older or equal timestamps, unknown faults and malformed JSON. It compares adjacent snapshots only. An older or unobserved update can change the baseline. A malformed previous payload can also suppress a new fault on the next valid update. It does not log recoveries or replace safety monitoring. There is no recursion on emitted fault rows.

## Authorization and operational impact

Existing owner policies and the [remote restrictions](../../supabase/migrations/20261220231158_simulator_remote_commands.sql) still govern the original write. The hosted catalog requires an owned feeder, with development status and a matching remote owner for remote inserts and updates. A signed-in owner has SELECT on their feeder events and no direct event write grant. The event policy follows the current feeder owner, including after reassignment. Neither client role gets schema usage or direct execution of the new functions.

The schedule trigger uses [definer privileges](https://www.postgresql.org/docs/17/sql-createfunction.html) to write the audit row. It trusts the authorized schedule row, qualifies the target table and uses an empty search path. It does not check the current Auth user again. Privileged writers remain responsible for their own scope. The fault function runs with the writer's permissions and also has an empty search path. The existing service role can insert events. Read-only catalog checks confirmed the migration context owns the events table and can insert, forced RLS is off, the service role can insert and direct client inserts are denied. No service key was used.

Expect [write locks during installation](https://www.postgresql.org/docs/17/explicit-locking.html), extra writes and retained history. Both triggers run [inside the source transaction](https://www.postgresql.org/docs/17/trigger-definition.html). A failed event insert can reject the schedule save or status sync. Before any authorized deployment, recheck the target and require the private schema to be absent, use a short lock timeout, and apply only the reviewed version in a transaction. Stop on unexpected objects or history drift. Check both triggers, privileges, RLS and history afterward. Do not batch the push migration.

## Isolated verification

Windows ran the unchanged activity SQL on PGlite 0.6.4 (PostgreSQL 19.0) after the checked-in remote-command migration. The fixture modeled the relevant hosted columns, foreign keys, grants, RLS and Auth roles using synthetic identities. The engine version, platform hooks, concurrent traffic and Auth service differ from hosted Supabase. No installed service, camera, actuator or provider was involved.

| Check | Observed locally |
| --- | --- |
| Installation | Pre-commit rollback removed the objects. A subsequent commit preserved seeded data, grants and policies. Both search paths were empty and the definer flag was limited to schedule logging. |
| Access | Anonymous and non-owner attempts failed or saw no rows. Direct owner event writes, the wrong remote owner and a non-development remote insert failed. |
| Schedules | One disabled remote insert and deletion yielded a matched created/deleted pair and zero requests. Local edits and no-op saves were silent. Edit, enable and disable changes were classified separately in the isolated fixture. |
| Faults | Repeated, unknown, unobserved and old inputs added no warning. New and recurring allowlisted faults were recorded. The malformed prior JSON limitation reproduced. |
| Failure and recovery | A forced event constraint failure also rolled back the parent schedule insert. The post-commit rollback below preserved all records, grants and policies. A subsequent disabled insert/delete produced no new events. |

## Rollback

Before commit, roll back the transaction on any error. After commit, first verify that these are still the reviewed objects. Apply a separately authorized reverse migration in this order. The schema drop assumes the schema was created here and remains empty after removing the two functions. Omit that line for a shared schema and restore any pre-existing schema grants from the preflight record. Never use CASCADE.

```sql
begin;
set local lock_timeout = '2s';
drop trigger pawplate_remote_schedule_history on public.feeding_schedules;
drop trigger pawplate_simulator_fault_history on public.feeder_events;
drop function pawplate_private.log_remote_schedule() restrict;
drop function pawplate_private.log_simulator_fault() restrict;
drop schema pawplate_private restrict;
commit;
```

Check that both triggers and functions are gone, previously stored events and schedules are unchanged and the [migration history](https://supabase.com/docs/guides/deployment/database-migrations) records the reversal. A rollback stops future logging. It does not erase audit events, undo other application writes or recreate missed events.
