# 0013 Feeder authorization and credentials

Milestone 3.4.

Supabase determines feeder access from the signed-in user and the current owner. Mobile clients use the publishable key and a user session. The worker holds its server key in its process environment. Expo rejects a server key in the publishable variable before bundling and requires the hosted Supabase HTTPS URL. The cloud-backed simulator launcher uses a loopback HTTP bind to keep local control routes off the LAN. Remote control runs through Supabase. Local-only simulator binds remain configurable.

The [rollback-only ownership test](../../supabase/tests/feeder_authorization.sql) checks anonymous privileges, both users’ feeder access, schedule editing, and ownership transfer. The existing [remote command test](../../supabase/tests/simulator_remote_commands.sql) covers request claims, worker-only outcomes, and duplicate prevention. Both tests use temporary fixtures in a rolled-back transaction.

The UI lockfile includes patched `cross-spawn`, `node-forge`, and `terser` versions. A scoped npm override selects patched `minimatch` for Expo Fingerprint. The backend pins Pillow 13.0.0. `npm audit` and `pip-audit -r requirements.txt` returned zero findings for the candidate dependencies. The live Pi environment requires a separately approved upgrade.

Supabase’s leaked-password protection warning remains open on Group 53’s Free plan. Supabase makes the control available on Pro and above. [Password security](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)
