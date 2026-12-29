# 5.1 · Regression baseline

T18 / AC-14. Windows host, merged main `3ba216bacb74ed938d83590cace5fb693e8aa24c` on `20261228-Phase5-Verification`. Tests use clean tracked files, excluding local environment files and developer state. At this checkpoint only plans and verification documentation differed in the working tree. See [5.4](phase5-configuration.md) for the subsequent gateway changes. No source fixes were required for the passing checks.

## Reproduction and results

Run `git archive --format=zip -o source.zip 3ba216b UI backend supabase` and extract to a fresh directory. Keep the archive outside the source checkout or in ignored scratch space. Use different fresh homes for test processes. Disable dotenv and leave hardware ports, remote workers and real providers unconfigured. Each count below is for the final run of that suite. Do not add reruns, Phase 4 evidence or the hosted repeat of the local isolation script as distinct cases.

| Scope | Final passed | Failed | Skipped | Observation |
|---|---:|---:|---:|---|
| UI, Node 26.14.0 / npm 11.21.3 | 66 | 0 | 0 | Install added 566 packages. Unassigned entry, feeder switch clearing, stale readings, feed outcomes and schedule editing covered. |
| Windows Python 3.13.17 | 51 | 0 | 0 | Real private model in offline tests. Mocked provider and cloud transports. Capture ownership and policy changes, conflicting prices and revocation denied dispatch. |
| Linux PTY | 43 | 0 | 0 | 117.406 s. Fault 6, power 4, thermal 4, detection 4, schedules 4, manual 4, positioning 6, simulator framing 5, telemetry 6. |
| Separate Linux restart | 1 | 0 | 0 | 28.485 s. Two persisted scans, one claim and one outcome despite two delivery attempts. |
| Disposable PostgreSQL via PGlite 0.6.4 | 4 | 0 | 0 | Active migrations first. Pending notification SQL exercised only in memory for its own test. |
| Approved development database | 1 | 0 | 0 | Same isolation script as local. Synthetic identities inside one rolled-back transaction. |
| Real Auth sessions | 0 | 0 | 1 | Insufficient existing fixtures. Owner accepted this gap for isolated work only. |

**UI.** From `UI/` run `npm ci --ignore-scripts --no-audit --no-fund --prefer-offline`, `npm test`, `npx --no-install tsc --noEmit` and `npx --no-install expo export --platform android --platform ios`. Set CI, EXPO_NO_TELEMETRY, EXPO_NO_DOTENV and EXPO_OFFLINE to 1 for checks. TypeScript exited zero. The sandbox denied Hermes execution. The same offline export outside it succeeded with Android 8.6 MB and iOS 8.7 MB Hermes bundles. These are builds, not device tests. No lint script. UI/services/cloudCommands.ts:52–67 and UI/tests/pawplate.test.mjs:1055–1082 confirm that edits send only local_time, timezone and enabled, toggles send only enabled, and filters scope the target.

**Windows.** Follow [offline research verification](../../backend/AI_INTEGRATION.md#verify-without-hardware) with the existing isolated AI environment, a fresh home and both bundle variables pointing to the verified external bundle. Archive, member hashes and matching source passed `verify_ai_release.py`. The venv lacks pip. `uv pip check --offline --no-cache --python backend/.venv-ai/Scripts/python.exe` found 35 compatible packages. Run the two documented Windows unittest groups together with `python -B -m unittest -bv`. Module counts in order, omitting the test_ prefix, were pawplate_inference 4, ai_detection 6, ai_fallback 8, simulator_cloud 6, simulator_commands 2, push_notifications 2, bowl_analysis 9, ai_history 5, feeder_assistant 3 and ai_settings 6. Exclude the interactive camera smoke script.

**Linux.** Temporary WSL 2 Alpine x86_64 3.23.8 minirootfs SHA-256 `56e2810205c17a5dff78cdd7b2c2af4ccdef16f18d765d5bb0f527438b136676` matched the upstream digest. Install python3, py3-fastapi, py3-httpx, py3-pip, py3-dotenv, py3-pillow, util-linux-misc and tzdata via apk. Use a system-site-packages venv and pip install uvicorn==0.51.0 there. Python 3.12.16, FastAPI 0.121.2, HTTPX 0.28.1, tzdata 2026f-r0. The initial 43-case attempt had 13 failures and four errors with missing UTC and America/Toronto zone data. Install tzdata before starting. Run the nine [Linux modules](../../AGENTS.md) from the clean backend with PYTHON_DOTENV_DISABLED=1, PAWPLATE_AI_MODE unset and empty HOME, then `python -B -m unittest -v test_simulator_offline` separately. No physical serial device or external cloud target.

**SQL.** Use a fresh in-memory database with a local install of `@electric-sql/pglite@0.6.4` and the archived supabase directory. Run this as an ES module with Node from the archive root. The initial loader failed on the leading BOM in the remote command migration. Trim leading whitespace when reading files. This harness models Auth roles and claims. No migration was sent to the hosted project.

```js
import {PGlite} from '@electric-sql/pglite';
import {readFileSync,readdirSync} from 'node:fs';
const db=new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as
$$select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid$$;
grant usage on schema auth to authenticated;`);
for (const dir of ['migrations','tests','pending','tests']) {
 for(const file of readdirSync('supabase/'+dir).sort()){
 if(dir==='tests' && file.includes('notifications')!==Boolean(globalThis.pending))continue;
 if(dir==='pending')globalThis.pending=true;
 try{await db.exec(readFileSync('supabase/'+dir+'/'+file,'utf8').trimStart());console.log(file,'OK')}
 catch(e){console.log(file,e.message,e.detail,e.where);process.exit(1)}
 }}
await db.close();
```

**Hosted.** After approval and matching the development project to the app URL, ran [phase4_owner_isolation.sql](../../supabase/tests/phase4_owner_isolation.sql) through the connector. The transaction verified two synthetic users with a 2+1 feeder split, scoped bowls and history, disabled schedules, fault deduplication, denied cross-account edits/deletes and a former owner losing access. Before and after, zero matching fixture users, feeders and feed requests under the script's UUID prefix. No permanent fixture or push change.

The development inventory had one development feeder and one distinct assigned owner. No configured test credentials for the second login. [cloud-authorization.mjs](../../UI/tests/cloud-authorization.mjs) also mutates a schedule beyond rollback-only scope. Do not run that mutation without separate approval. The test owner must provide assigned and unassigned account states, two feeders for one owner and another owner's feeder. Verify session restore, switch, sign-out clearing and cross-account denial with actual logins before closing this gap. Never record tokens or passwords.

Independent specification and standards reviewers checked the test inventory, UI and Windows logs, workflow and role boundaries. The second reviewer repeated all four local SQL passes. Neither reviewer repeated the hosted action or the Linux run.

## CI review

[UI workflow](../../.github/workflows/ui.yml) runs on pull requests with contents read, checkout credentials disabled, SHA-pinned actions, Node 26, lockfile install without scripts, tests and TypeScript. The runner and Node patch float. Earlier PR #12 succeeded. At the 5.1 checkpoint there was no remote run for this branch. Check the draft PR for results at its current head. There is no required backend, Linux, SQL, private model, mobile export or device job in that file. The merge record reports no required review or branch protection. A queued suite with zero jobs supplies no evidence. Repository admins should require the UI job and independent approval, add isolated Linux, SQL and export jobs, and keep private artifacts and hosted credentials off untrusted PR runs. No GitHub settings changed.
