# ADR 0015 · Local-first bowl classification

- Date 2026-12-25
- Status Implemented for isolated research. Live adoption pending.

## Context

The gateway owns capture, scan serialization, persisted detections and pre-feed decisions. The [PawPlate_AI handoff](https://github.com/Best-ECE498-Team/PawPlate_AI/blob/252517101bf2be2d630c8934b89347b8bc547b48/AI_INTEGRATION_HANDOFF.md) supplies a CPU classifier with uncalibrated margins and a separately licensed private model. The existing app already understands `unclear`.

## Decision

Keep one classifier in the FastAPI lifespan and call it at the existing classification step. The deterministic manual-feeding simulator takes precedence. Existing installations retain legacy behavior until explicitly switched. Start research with offline shadow inference. Persist only a neutral abstention during shadow operation so a candidate guess cannot permit feeding. Keep the original analysis and detection envelopes, latest-record rules and lock.

After calibration and independent validation, prefer `local_only`. Allow `hybrid` to send a current, usable, low-margin crop only under separate, expiring server policy. A SQLite charge precedes dispatch. Denial or ambiguity produces a completed abstention. Model faults stop the scan. Supabase sync, scheduling and movement remain independent.

## Consequences

One gateway worker owns the camera, lock, feeder identity and durable spend database. A server-side policy requires operator renewal. A lost reply can consume the full reservation. No cloud retry queue exists. Changing calibration inputs requires revalidation. New interactive AI endpoints require their own caller authorization and budgets. The [research and rollout guide](../../backend/AI_INTEGRATION.md) describes verification, licensing and rollback. UI work remains in Phase 4. Milestone numbering and the approved design spec are unchanged.
