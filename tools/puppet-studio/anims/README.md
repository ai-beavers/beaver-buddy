# Puppet Studio Animation Recipes

## Overview
Pure declarative keyframe animation recipes for the dev-time PixiJS Puppet Studio, defining per-part rotation, translation, scale, and visibility tracks sampled at bake time into 96×96 sprite sheets.

## Interface
- `[idle.ts:idle]` — Subtle breathing/tail idle recipe for `beaver-baby`.
- `[walk.ts:walk]` — Looping walk-cycle recipe for `beaver-baby`.
- `[parachute.ts:parachute]` — Parachute descent sway recipe for `beaver-baby`.
- `[tree-sway.ts:treeSwayStage1]`, `[tree-sway.ts:treeSwayStage2]`, `[tree-sway.ts:treeSwayStage3]` — Stage-tuned wind-sway recipes for the 3-stage growing tree prop.
- `[index.ts:recipes]`, `[index.ts:recipesForRig]` — Registry mapping rig names to their available animation recipes.

## Invariants
- Pure data only: recipes contain no PixiJS, DOM, or filesystem calls and must validate cleanly against `../keyframes.ts:validateRecipe`.
- Rotation amplitudes stay within small pixel-art bounds (per `../README.md`) to avoid blurring pixel outlines during bakes.

## Side Effects
- None (pure static recipe definitions).

## Verification
- Run: `npm test -- tools/puppet-studio/`
