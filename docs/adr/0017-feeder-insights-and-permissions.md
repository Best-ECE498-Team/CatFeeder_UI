# 0017 · Feeder insights, questions and cloud permissions

- Date 2026-12-27
- Status Implemented for desktop verification. Live activation remains pending.

## Context

[0014](0014-phase4-connection-activity-push.md) defines activity records. [0016](0016-bowl-analysis.md) restricts access to an authenticated feeder owner. Milestones 4.10–4.12 add two text features and shared owner controls.

## Decision

The single-feeder gateway verifies the user's Supabase session and current ownership. It queries an allowlist of tables with that user's token. It calculates activity counts directly. An optional model call can select a nonzero count for emphasis. For questions the model receives only a restricted, normalized question and returns a topic. The gateway rechecks ownership before reading that topic's data and formats the answer. It exposes no tools. This limits the supported vocabulary and avoids passing stored notes, account identifiers or model-generated prose into the answer.

The operator bounds each purpose. Owner preferences in the private SQLite ledger narrow that authority. Initially every grant is off. Versioned saves prevent an older screen from undoing a revocation. A reservation requires both grants, the current limits and an unused purpose/request ID. The adapter checks the revision and policy again before sending. Automated fallback has no user session, so it also requires a current owner lookup using a private gateway credential. Missing verification stops fallback.

## Consequences

Permissions and spend survive service restart. Original unscoped spend continues to reduce capacity and remains private. A failed or ambiguous dispatch retains its reservation. Only a known pre-dispatch cancellation releases it. Costs use configured rates and observed token counts. Billing reconciliation with a provider invoice remains outside this contract.

The operator must protect this database, prevent rollback and preserve one ledger per gateway. Sign-out, a lost response or loss of connectivity never queues a new request. Offline changes cannot revoke server consent until acknowledged. [Configuration and verification](../../backend/AI_INTEGRATION.md#history-assistant-and-owner-controls) describe the remaining deployment gates.
