# 5.4 · Configuration, isolation and recovery

T21 / AC-17, December 29, 2026. Base `3ba216b` with the proposed [private gateway](../../backend/private_gateway.py), [settings](../../backend/ai_settings.py), [ledger](../../backend/ai_ledger.py) and [tests](../../backend/test_private_gateway.py). The candidate is opt-in. No existing startup command changes. [ADR 0018](../adr/0018-private-gateway.md) awaits team approval.

Local Git blob IDs in the file order above, reproducible with git hash-object

`d8318fa973054a4613cf49c47577df61089e6eeb`, `a22638b7eae36baef360f1973309a83fec1ddbd6`, `83c11931a3947ba59460f56b7f15a039a5b4719e`, `9a62db468c1c57107f6b3ebb288b7dc37f9a34f7`.

## Mode boundaries

| Mode | Configuration and expected result | Observed evidence |
|---|---|---|
| PTY simulator | Single worker, fresh test home, no provider or cloud settings. Linux `python -B serve_simulator.py --host 127.0.0.1 --port 8001 --timezone UTC` creates the PTY. Only simulator routes perform mock feeds. | [Linux outage and recovery](phase5-faults.md) exercised pseudo-terminal guards, interrupted work and the isolated iPhone relay. |
| Research | Separate home and verified bundle. Explicit shadow mode. No physical UART, camera unless separately approved, grants or provider credentials. Missing or invalid model must deny classification. | [Desktop profiling](phase5-performance.md) kept results unclear. Detection regressions returned 503 for unavailable configuration. |
| Private account listener | TLS, one owner-scoped feeder, no hardware, provider or eligible images. Supports settings and deterministic counts. | Two TLS cycles below. No real account or long-lived endpoint verified here. |
| Physical | No release configured. Keep controller, motor, heater, physical schedules and capture upload disabled. Never start the general app with inherited keys or assume an unset mode disables its legacy classifier. | [Board contract](phase5-uart.md) prevents physical acceptance. No bench exchange. |

## Proposed operator configuration

For a separately approved host, provision a dedicated account, owner-only state directory on persistent storage, and private DNS name with a valid certificate chain and hostname. Use a service manager with a restrictive umask (0077), one worker, a clean environment, no shared home, device access or inherited dotenv, and restricted network paths. Allow connections only from approved clients and outbound access only to the designated Supabase project. No public listener or HTTP forwarding. Use these settings from outside Git.

| Setting | Operator action |
|---|---|
| PYTHON_DOTENV_DISABLED | Set to 1 before module import. |
| PAWPLATE_SUPABASE_URL | Exact HTTPS project origin matching EXPO_PUBLIC_SUPABASE_URL, without a path or trailing slash. Verify the intended project independently. |
| PAWPLATE_SUPABASE_PUBLISHABLE_KEY | Same project's publishable key. Never substitute a privileged key. |
| PAWPLATE_AI_FEEDER_ID | Canonical UUID of the assigned test feeder. |
| PAWPLATE_GATEWAY_STATE | Absolute pre-provisioned private path holding ai-spend.sqlite3. Verify mount, identity, owner and backup before every restart. Missing database on a previously initialized host is a stop condition. |
| EXPO_PUBLIC_ANALYSIS_URL | Exact trusted HTTPS gateway origin in the mobile build. No token, path or query. Keep the direct API separate. |

On a genuinely new, separately authorized installation only, verify that no earlier ledger exists or needs recovery. As the private account in backend, use a new empty directory created with mode 0700 and enter then exit the ai_ledger.ledger(directory) context once to provision the schema. Never bootstrap at service startup. The factory requires the existing database, checks SQLite integrity and required columns, then settings opens in read/write mode without creation or migration. Verify owner, file permissions, mount identity and backup externally. These checks cannot distinguish a structurally valid but stale copy.

Leave provider credentials, model policies, fallback, service secrets, simulator flags and UART settings absent. With approved values for the private bind IP and certificate paths, the proposed command from backend is

```sh
python -B -m uvicorn private_gateway:create_app --factory --workers 1 \
  --host "$PRIVATE_IP" --port 8443 --ssl-certfile "$CERT_CHAIN" --ssl-keyfile "$KEY_FILE" \
  --no-proxy-headers --no-access-log --ws none --log-level critical
```

Do not expose request bodies, query parameters, authorization headers or per-user logs in health monitoring. Check certificate expiry, anonymous GET /ai-settings with a synthetic valid UUID returning 401, no redirect for trailing slash, private route isolation and ledger integrity. Check the actual authorized account and denial after reassignment on approved fixtures before rollout. Stop on access or ledger failure. After certificate renewal repeat trust and hostname checks on every supported client.

For rollback stop ingress and the worker, preserve the encrypted state backup, hash and verify it, and revert the executable and configuration to the last reviewed compatible version. Keep one current ledger. If compatibility is unknown, leave service off and reconcile the latest spend, held requests and revocations with the owner before restarting. Never reset reservations, replay timed-out actions or use an older balance. Pi restart and recovery are separate and use the [offline restore procedure](../../HANDOFF.md#repeat-the-offline-restore-after-a-future-reboot).

## Local verification

On Windows Python 3.13.17, use the clean [5.1 procedure](phase5-regression.md) with the four candidate files in backend. Run `python -B -m unittest -bv test_private_gateway` and add that module to the Windows group. Two tests initially failed because the factory was missing. Review reproduced acceptance of unrelated privileged keys and silent ledger recreation after removal. After the fixes the candidate passed 54 of 54 including three private listener tests, zero skips. The 35 installed packages passed uv pip check. The private model verifier passed. Starlette warned about its HTTPX test client. The UI is unchanged.

For the TLS rehearsal, use a temporary self-signed localhost certificate with DNS SAN localhost, no system trust changes and a fresh temporary fixture ledger. Run Uvicorn on a loopback socket with the options above, using PrivateGatewayTests.setUp to intercept outbound ownership and data calls. Use a real HTTPS client with trust limited to the test certificate. The second cycle reused the fixture, rebuilt the app and opened a new socket. Both cycles passed these checks.

- Reject default trust and a mismatched IP hostname. Confirm the listener refuses connections after stop.
- Return 401 without a bearer token and 200 for fixture settings. Hide /status and reject /ai-settings/ with 404 and no redirect. Verify no-store.
- One synthetic change yielded one change for 1, 7 and 30 days. Removing feeder assignment returned 403. Restoring it returned 200. Zero provider calls.
- A separate in-process test preserved revision 1 across app recreation. It denied plaintext, wrong feeder, physical routes, the uncommissioned photo path and paid assistant use. Existing tests cover revocation, pending costs, price conflicts and capture replacement.

The temporary certificate and key were removed. The TLS test used mocked Supabase responses. Real ownership over a persistent trusted hostname, host-level rollback and deployment remain pending.

## Migrations and push

The approved December 29 read-only development metadata check returned exactly the same three versions as the local directory. Local versions match the [reconciliation record](phase4-activity-migration.md#local-reconciliation) in order, 20261117013751, 20261220231158 and 20261229000841. No active migration diff from the base. Push version 20261223051605 remains outside migrations under supabase/pending. The [local SQL and authorized rollback checks](phase5-regression.md) do not demonstrate a CLI no-op plan. There is no configured IPv4 pooler in the repository CLI state or supplied environment. CLI 3.8.0 help was available, but the authorized conditional dry run was not started. CLI state contains only cli-latest. With a verified target and securely injected pooler settings, repeat the linked dry-run procedure from a fresh copy of the three active files. Require an empty plan before release. Do not run an unreviewed push or edit remote history.

[ADR 0014](../adr/0014-phase4-connection-activity-push.md) and UI/services/feederNotifications.ts require a configured development build, EAS project UUID, platform credentials, permission and an installation-scoped token. The native client upserts only after granting permission and deletes preferences on opt-out. Test registration, revocation, sign-out, reassignment and actual receipt on an isolated device only after separate approval for the revised migration, worker and test event. Existing UI and worker tests cover unsupported builds and simulated dispatch. No live push or registration performed.
