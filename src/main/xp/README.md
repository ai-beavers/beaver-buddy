# XP & Evolution Engine

## Overview
Intelligence-weighted XP accrual, quadratic level curve (L1–L32 calibration table + uncapped L33+ formula), 5-stage evolution mapping (`baby`, `young-baby`, `teen`, `older-teen`, `adult`), durable state persistence, and v1→v2 state migration.

## Interface
- `[curve.ts:Stage]`, `[curve.ts:XP_PER_1K_TOKENS]`, `[curve.ts:LEVEL_XP_THRESHOLDS]`, `[curve.ts:levelForXp]`, `[curve.ts:xpForLevel]`, `[curve.ts:stageForLevel]`
- `[weights.ts:weightForModel]` (backed by `model-weights.json`)
- `[store.ts:XpStateV2]`, `[store.ts:XpStateV1]`, `[store.ts:XpState]`, `[store.ts:loadState]`, `[store.ts:saveState]`
- `[migrate.ts:migrateIfNeeded]`
- `[engine.ts:PetState]`, `[engine.ts:PetUpdate]`, `[engine.ts:TrackerLike]`, `[engine.ts:GrowthMode]`, `[engine.ts:XpEngine]`

## Invariants
- Idempotent ingestion: `[engine.ts:XpEngine]` persists per-model cumulative high-water cursors (`lastSeenByModel`) so restarts, log replays, or rotations never double-count tokens.
- Monotonic progression: `[curve.ts:levelForXp]` and `[curve.ts:xpForLevel]` agree strictly across L1–L32 and continue uncapped for L33+ (`L25+` stays `'adult'`).
- `[weights.ts:weightForModel]` falls back to `1.0` for unrecognized model names and never throws.
- `[migrate.ts:migrateIfNeeded]` is idempotent and preserves existing v2 states untouched.

## Side Effects
- Reads and atomically writes `<stateDir>/xp-state.json` via `[store.ts:loadState]` and `[store.ts:saveState]`.

## Verification
- Run: `npm test -- src/main/xp/`
