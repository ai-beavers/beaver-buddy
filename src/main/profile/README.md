# Profile & Achievements

## Overview
Local pet profile persistence (custom beaver name, active-day history, streak calculation) and milestone achievement evaluation (8 unlockable badges) stored inside Beaver Buddy's single state directory.

## Interface
- `[profile-store.ts:DEFAULT_PET_NAME]`, `[profile-store.ts:MAX_PET_NAME_LENGTH]`, `[profile-store.ts:PetProfile]`, `[profile-store.ts:formatLocalDateKey]`, `[profile-store.ts:sanitizePetName]`, `[profile-store.ts:freshProfile]`, `[profile-store.ts:recordActiveDate]`, `[profile-store.ts:computeActiveStreak]`, `[profile-store.ts:loadProfile]`, `[profile-store.ts:saveProfile]`
- `[achievements.ts:AchievementId]`, `[achievements.ts:AchievementDefinition]`, `[achievements.ts:ACHIEVEMENTS]`, `[achievements.ts:AchievementContext]`, `[achievements.ts:evaluateAchievements]`

## Invariants
- `[profile-store.ts:sanitizePetName]` strips control characters, caps names at `[profile-store.ts:MAX_PET_NAME_LENGTH]` (24), and falls back to `[profile-store.ts:DEFAULT_PET_NAME]` on empty input.
- `[profile-store.ts:loadProfile]` tolerates missing or corrupt JSON without throwing, returning `[profile-store.ts:freshProfile]`.
- `[achievements.ts:evaluateAchievements]` is monotonic and idempotent: once an achievement ID is unlocked with a timestamp, subsequent ticks never revoke it or re-emit it in `newlyUnlocked`.

## Side Effects
- Reads and atomically writes `<stateDir>/pet-profile.json` via `[profile-store.ts:loadProfile]` and `[profile-store.ts:saveProfile]`.

## Verification
- Run: `npm test -- src/main/profile/`
