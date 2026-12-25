import { describe, expect, it } from 'vitest';
import {
  createRoamState,
  createSeededRng,
  defaultRoamInput,
  forceActivity,
  tick,
  type Bounds,
  type RoamInput,
  type RoamState,
} from './roam.js';
import { ACTIVITY_KINDS } from './activity-routine.js';
import { BEAVER_TILE_PX, CLICKS_TO_GRAB, PET_SCALE } from './pet-config.js';

const bounds: Bounds = { width: 800, height: 600 };
const ground = bounds.height - BEAVER_TILE_PX * PET_SCALE;

describe('roam: extended adult activities', () => {
  it('forceActivity plays every ActivityKind to completion and returns to idle', () => {
    const rng = createSeededRng(99);
    for (const kind of ACTIVITY_KINDS) {
      let state = forceActivity(createRoamState(bounds, rng), kind, bounds);
      expect(state.phase).toBe('activity');
      expect(state.y).toBe(ground);
      expect(state.activityRoutine?.kind).toBe(kind);

      let steps = 0;
      while (state.phase === 'activity' && steps < 200) {
        state = tick(state, 0.1, bounds, false, rng);
        steps += 1;
      }
      expect(state.phase).toBe('idle');
      expect(state.activityRoutine).toBeNull();
    }
  });

  it('forceActivity never interrupts an in-flight grab/glide/landing', () => {
    const rng = createSeededRng(1);
    for (const phase of ['grabbed', 'gliding', 'landing'] as const) {
      const busy: RoamState = { ...createRoamState(bounds, rng), phase, anim: 'struggle' };
      expect(forceActivity(busy, 'drink', bounds)).toBe(busy);
    }
  });

  it('can still be grabbed mid-activity (playful interruption)', () => {
    const rng = createSeededRng(1);
    let state = forceActivity(createRoamState(bounds, rng), 'brainrot', bounds);
    const grab: RoamInput = { ...defaultRoamInput, clicks: CLICKS_TO_GRAB, cursorX: state.x, cursorY: ground };
    state = tick(state, 0.1, bounds, false, rng, grab);
    expect(state.phase).toBe('grabbed');
    expect(state.anim).toBe('struggle');
    expect(state.activityRoutine).toBeNull();
  });

  it('reaches adult activities naturally during long roaming runs', () => {
    const rng = createSeededRng(12345);
    let state = createRoamState(bounds, rng);
    const seen = new Set<string>();
    for (let i = 0; i < 6000; i += 1) {
      state = tick(state, 0.2, bounds, false, rng);
      if (state.phase === 'activity' && state.activityRoutine) {
        seen.add(state.activityRoutine.kind);
      }
    }
    expect(seen.size).toBeGreaterThanOrEqual(4);
  });
});
