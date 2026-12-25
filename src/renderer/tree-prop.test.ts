import { describe, expect, it } from 'vitest';
import {
  clampTreePropToBounds,
  createTreePropState,
  tickTreeProp,
  waterTree,
} from './tree-prop.js';
import { BEAVER_TILE_PX, PET_SCALE, TREE_OFFSET_PX, TREE_PERSIST_DURATION_S } from './pet-config.js';
import type { Bounds } from './roam.js';

const bounds: Bounds = { width: 1000, height: 600 };
const tile = BEAVER_TILE_PX * PET_SCALE;

describe('tree-prop state machine', () => {
  it('starts absent at stage 0 and grows 1 -> 2 -> 3 (capped) on repeated waterings', () => {
    let tree = createTreePropState();
    expect(tree.stage).toBe(0);

    tree = waterTree(tree, 400, 'right', bounds);
    expect(tree.stage).toBe(1);
    expect(tree.x).toBe(400 + TREE_OFFSET_PX);
    expect(tree.y).toBe(bounds.height - tile);
    expect(tree.remainingS).toBe(TREE_PERSIST_DURATION_S);

    tree = waterTree(tree, 100, 'left', bounds);
    expect(tree.stage).toBe(2);
    expect(tree.x).toBe(400 + TREE_OFFSET_PX); // keeps its rooted spot

    tree = waterTree(tree, 100, 'left', bounds);
    expect(tree.stage).toBe(3);

    // Further watering refreshes timer without exceeding stage 3
    tree = tickTreeProp(tree, 50, false);
    tree = waterTree(tree, 100, 'left', bounds);
    expect(tree.stage).toBe(3);
    expect(tree.remainingS).toBe(TREE_PERSIST_DURATION_S);
  });

  it('flips to the opposite side when planting near the right or left screen edge', () => {
    const nearRight = waterTree(createTreePropState(), bounds.width - tile, 'right', bounds);
    expect(nearRight.stage).toBe(1);
    expect(nearRight.x).toBeLessThanOrEqual(bounds.width - tile);
    expect(nearRight.x).toBeGreaterThanOrEqual(0);

    const nearLeft = waterTree(createTreePropState(), 0, 'left', bounds);
    expect(nearLeft.stage).toBe(1);
    expect(nearLeft.x).toBeGreaterThanOrEqual(0);
    expect(nearLeft.x).toBeLessThanOrEqual(bounds.width - tile);
  });

  it('freezes timer while paused and clears back to stage 0 when expired', () => {
    let tree = waterTree(createTreePropState(), 300, 'right', bounds);
    tree = tickTreeProp(tree, 100, true);
    expect(tree.remainingS).toBe(TREE_PERSIST_DURATION_S);

    tree = tickTreeProp(tree, TREE_PERSIST_DURATION_S + 1, false);
    expect(tree.stage).toBe(0);
    expect(tree.remainingS).toBe(0);
  });

  it('clamps tree coordinates when display bounds shrink', () => {
    const tree = waterTree(createTreePropState(), 800, 'right', bounds);
    const clamped = clampTreePropToBounds(tree, { width: 400, height: 300 });
    expect(clamped.x).toBeLessThanOrEqual(400 - tile);
    expect(clamped.y).toBe(300 - tile);
  });
});
