# 0016 · Owner-requested bowl analysis

- Date 2026-12-27
- Status Implemented for isolated desktop verification. Live use pending approval.

## Context

[0013](0013-feeder-authorization.md) ties access to a Supabase account and current feeder owner. [0015](0015-local-first-classification.md) keeps scans and feeding decisions on the gateway. Cloud telemetry carries no proof that a particular image still exists on that gateway.

## Decision

Use a separate authenticated gateway route for an advisory observation. A signed-in owner checks the latest eligible capture, reviews the bowl and capture time, then accepts or declines one cropped upload. Both requests check the Supabase user and owner under the caller's session. The app requires a separately configured trusted HTTPS origin. Only the analysis route should be reachable through that origin.

Keep a fingerprint of the latest eligible processed image in memory on the single gateway worker. Bind it to the configured feeder, policy owner and detection at capture time. Limit use to five minutes from capture and to commissioned hybrid operation. A restart drops eligibility. This avoids a second image store and excludes historical images whose ownership cannot be established. The persistent spend ledger still blocks duplicate dispatches.

Reuse the bounded provider request and ledger with separate policy, purpose, rate and cost limits. Allow only enumerated visual observations and uncertainty. Neither the model nor the analysis route can issue a command or replace a classification.

## Consequences

A missing policy, unverified owner, unavailable service or expired image leaves analysis unavailable. A lost response can consume a reservation without delivering an answer. Production activation requires separate approval, including TLS routing, current consent, pricing, retention and spending authority. See the [gateway contract](../../backend/AI_INTEGRATION.md#on-demand-bowl-analysis).
