// Pure state machine for the desktop Growing Tree prop (M5/P1).
// When the adult beaver runs the `watering` activity, a pixel-art sapling
// appears beside the beaver and grows across three committed sprite sheets:
//   tree-stage-1 (sapling) -> tree-stage-2 (young tree) -> tree-stage-3 (full tree).
// After staying visible for TREE_PERSIST_DURATION_S without further watering,
// the tree gently clears so the desktop stays uncluttered.

import { BEAVER_TILE_PX, PET_SCALE, TREE_OFFSET_PX, TREE_PERSIST_DURATION_S } from './pet-config.js';
import type { Bounds, Facing } from './roam.js';

export type TreeStage = 0 | 1 | 2 | 3;

export interface TreePropState {
  readonly stage: TreeStage;
  readonly x: number;
  readonly y: number;
  readonly remainingS: number;
}

export function createTreePropState(): TreePropState {
  return { stage: 0, x: 0, y: 0, remainingS: 0 };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Advances the tree when the beaver finishes or starts a watering pass.
 * If no tree exists yet, plants a stage-1 sapling beside the beaver (on the
 * side it faces, clamped inside bounds). Existing trees grow up to stage 3
 * and refresh their desktop persistence timer.
 */
export function waterTree(
  state: TreePropState,
  petX: number,
  facing: Facing,
  bounds: Bounds,
): TreePropState {
  const tile = BEAVER_TILE_PX * PET_SCALE;
  const maxX = Math.max(0, bounds.width - tile);
  const groundY = Math.max(0, bounds.height - tile);

  if (state.stage === 0) {
    const preferredOffset = facing === 'left' ? -TREE_OFFSET_PX : TREE_OFFSET_PX;
    let x = petX + preferredOffset;
    if (x < 0 || x > maxX) {
      x = clamp(petX - preferredOffset, 0, maxX);
    }
    return {
      stage: 1,
      x: Math.round(x),
      y: groundY,
      remainingS: TREE_PERSIST_DURATION_S,
    };
  }

  const nextStage: TreeStage = state.stage < 3 ? ((state.stage + 1) as TreeStage) : 3;
  return {
    ...state,
    stage: nextStage,
    x: clamp(state.x, 0, maxX),
    y: groundY,
    remainingS: TREE_PERSIST_DURATION_S,
  };
}

export function clampTreePropToBounds(state: TreePropState, bounds: Bounds): TreePropState {
  if (state.stage === 0) return state;
  const tile = BEAVER_TILE_PX * PET_SCALE;
  const maxX = Math.max(0, bounds.width - tile);
  const groundY = Math.max(0, bounds.height - tile);
  return {
    ...state,
    x: clamp(state.x, 0, maxX),
    y: groundY,
  };
}

export function tickTreeProp(state: TreePropState, dtSeconds: number, paused: boolean): TreePropState {
  if (state.stage === 0 || paused) return state;
  const remainingS = state.remainingS - Math.max(0, dtSeconds);
  if (remainingS <= 0) {
    return createTreePropState();
  }
  return { ...state, remainingS };
}
