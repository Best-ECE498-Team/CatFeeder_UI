# 0018 · Private HTTPS account gateway

December 29, 2026. Proposed for team review. Verified locally with synthetic identities. No deployment approval.

## Context

[ADR 0017](0017-feeder-insights-and-permissions.md) binds permissions and accounting to a single feeder. The temporary Phase 4 HTTPS listener was removed. The general gateway also starts device adapters and exposes scan routes. A shared listener behind path filters would make route isolation depend on the proxy configuration.

## Proposal

Run [a separate app factory](../../backend/private_gateway.py) under a dedicated unprivileged service account. Mount only the existing settings, history, question and analysis routers. No gateway lifespan, camera or controller workers. Use direct TLS, one process, no proxy headers or access logs, a private network address, firewall scope and a certificate trusted for the exact configured hostname. Require dotenv disabled, a hosted Supabase origin, a publishable key, one canonical feeder UUID and a dedicated persistent directory. Reject privileged credentials, provider keys and UART configuration. Keep the process in shadow mode with no eligible capture. Deny HTTP and slash redirects.

The mobile app continues to use EXPO_PUBLIC_ANALYSIS_URL. The operator must match the Supabase project to the mobile build. The existing bearer and owner checks still apply. Allow egress only to that project's Auth and REST services. Never expose the private signing key or ledger to Expo. Keep all grants off for the rehearsal. Only the verified owner can change stored permissions. Saving a preference cannot enable dispatch from this process.

## Consequences

Deterministic summaries and settings are available. The assistant, model highlights and photo analysis remain unavailable for dispatch. A future paid or image-capable release requires a separate reviewed decision. It must preserve the one authoritative ledger and current owner authorization. Never run two independent budgets for one feeder or restore an older ledger over newer usage.

The team must name the host, operations owner, private DNS name, trusted certificate issuer, renewal process and storage location before activation. See the [isolation and recovery checks](../verification/phase5-configuration.md).
