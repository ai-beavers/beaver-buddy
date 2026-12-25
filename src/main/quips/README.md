# Quips & Event Detectors

## Overview
Static canned speech-bubble quip pools, pure token-delta/spend-tier/idle event detection, and cooldown + no-immediate-repeat quip scheduling. Drives all desktop beaver voice lines without any LLM or network calls.

## Interface
- `[quip-config.ts:QUIP_COOLDOWN_MS]`, `[quip-config.ts:REACTIVE_QUIP_COOLDOWN_MS]`, `[quip-config.ts:QUIP_DISPLAY_DURATION_MS]`, `[quip-config.ts:SPEND_TIER_OK_MIN_TOKENS_PER_DAY]`, `[quip-config.ts:SPEND_TIER_CRAZY_MIN_TOKENS_PER_DAY]`, `[quip-config.ts:CODING_SESSION_LENGTH_MIN]`, `[quip-config.ts:IDLE_LENGTH_MIN]`
- `[quips.ts:QuipTrigger]`, `[quips.ts:QUIP_POOLS]` and per-trigger static pools (`APP_START_QUIPS`, `CODING_SESSION_QUIPS`, `SPEND_WEAK_QUIPS`, `SPEND_OK_QUIPS`, `SPEND_CRAZY_QUIPS`, `IDLE_QUIPS`, `EVOLUTION_QUIPS`, `AGENT_WORKING_QUIPS`, `AGENT_NEEDS_ATTENTION_QUIPS`, `AGENT_DONE_QUIPS`, `ANGRY_QUIPS`, `NIGHT_OWL_QUIPS`, `BUILD_FRIDAY_QUIPS`, `MORNING_QUIPS`, `EVENING_QUIPS`, `READING_QUIPS`, `ACHIEVEMENT_QUIPS`)
- `[detectors.ts:SpendTier]`, `[detectors.ts:DetectorSnapshot]`, `[detectors.ts:DetectorState]`, `[detectors.ts:createDetectorState]`, `[detectors.ts:DetectorResult]`, `[detectors.ts:classifySpendTier]`, `[detectors.ts:detectEvents]`
- `[scheduler.ts:SchedulerState]`, `[scheduler.ts:createSchedulerState]`, `[scheduler.ts:SchedulerResult]`, `[scheduler.ts:schedule]`

## Invariants
- Voice invariants enforced by `quips.test.ts`: every line in `[quips.ts:QUIP_POOLS]` is all-lowercase, <= 60 characters (after worst-case `{stage}` substitution), contains no emoji or exclamation marks, and every pool has at least 2 lines.
- `[detectors.ts:detectEvents]` fires spend-tier triggers strictly on upward daily crossings (resetting at local midnight) and measures session/idle durations via wall-clock timestamps rather than fixed poll counts.
- `[scheduler.ts:schedule]` enforces cooldown suppression and avoids picking the immediately preceding line for a trigger; zero user data is ever interpolated except the canonical `{stage}` name.

## Side Effects
- None (pure in-memory state transitions; callers handle IPC delivery).

## Verification
- Run: `npm test -- src/main/quips/`
