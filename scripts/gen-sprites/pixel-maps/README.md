# Indexed Pixel Maps

## Overview
Hand-authored character-grid pixel art data for the indexed-palette hatch lodge sheet (`lodge.png`), mapping single-character palette keys from `../palette.ts` into fixed-order animation frames.

## Interface
- `[lodge.ts:LODGE_ANIMATION_ORDER]` — Canonical row ordering (`idle`, `shake`, `burst`, `spark`) for `lodge.png`.
- `[lodge.ts:LODGE_ANIMATIONS]` — 48×48 character-grid frame arrays for each lodge animation row.

## Invariants
- Every character in `[lodge.ts:LODGE_ANIMATIONS]` must be `.` (transparent) or a valid key defined in `../palette.ts` (`PALETTE`), and every row/frame must have uniform 48×48 dimensions (validated by `../sheet.ts:validateFrame`).

## Side Effects
- None (pure static data module).

## Verification
- Run: `npm test -- scripts/gen-sprites/generator.test.ts`
