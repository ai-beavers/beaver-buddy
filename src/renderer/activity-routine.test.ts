import { describe, expect, it } from 'vitest';
import {
  ACTIVITY_KINDS,
  activityRoutineAnim,
  activityRoutineFrameIndex,
  requiredRowsForActivity,
  startActivityRoutine,
  tickActivityRoutine,
} from './activity-routine.js';
import {
  ACTIVITY_COLLECT_STICKS_DURATION_S,
  ACTIVITY_DRINK_DURATION_S,
  ACTIVITY_SLEEP_DURATION_S,
  ACTIVITY_STRETCH_DURATION_S,
  ACTIVITY_THROW_STICK_DURATION_S,
  SPRITE_FPS,
} from './pet-config.js';

describe('activity-routine sequencer', () => {
  it('starts every activity kind on its first step and completes cleanly', () => {
    for (const kind of ACTIVITY_KINDS) {
      let state = startActivityRoutine(kind);
      expect(state.done).toBe(false);
      expect(activityRoutineAnim(state)).toBe(requiredRowsForActivity(kind)[0]);

      // Advance in 0.1s slices (simulating rAF) until done
      let guard = 0;
      while (!state.done && guard < 200) {
        state = tickActivityRoutine(state, 0.1);
        guard += 1;
      }
      expect(state.done).toBe(true);
      expect(activityRoutineAnim(state)).toBeNull();
    }
  });

  it('chains sleep -> stretch -> done in order', () => {
    let state = startActivityRoutine('sleep');
    expect(activityRoutineAnim(state)).toBe('sleep');

    for (let i = 0; i < ACTIVITY_SLEEP_DURATION_S * 10; i += 1) {
      state = tickActivityRoutine(state, 0.1);
    }
    expect(state.done).toBe(false);
    expect(activityRoutineAnim(state)).toBe('stretch');

    for (let i = 0; i < ACTIVITY_STRETCH_DURATION_S * 10; i += 1) {
      state = tickActivityRoutine(state, 0.1);
    }
    expect(state.done).toBe(true);
  });

  it('chains throw-stick -> collect-sticks -> done in order', () => {
    let state = startActivityRoutine('stickPlay');
    expect(activityRoutineAnim(state)).toBe('throw-stick');

    for (let i = 0; i < ACTIVITY_THROW_STICK_DURATION_S * 10; i += 1) {
      state = tickActivityRoutine(state, 0.1);
    }
    expect(state.done).toBe(false);
    expect(activityRoutineAnim(state)).toBe('collect-sticks');

    for (let i = 0; i < ACTIVITY_COLLECT_STICKS_DURATION_S * 10; i += 1) {
      state = tickActivityRoutine(state, 0.1);
    }
    expect(state.done).toBe(true);
  });

  it('wraps frame index on looping activities and clamps on one-shot activities', () => {
    let looping = startActivityRoutine('drink');
    looping = tickActivityRoutine(looping, 1.5); // 12 frames at 8fps -> wraps mod 8 = 4
    expect(activityRoutineFrameIndex(looping, SPRITE_FPS, 8)).toBe(4);
    expect(ACTIVITY_DRINK_DURATION_S).toBeGreaterThan(1.5);

    let oneShot = startActivityRoutine('stretch');
    oneShot = tickActivityRoutine(oneShot, 1.5); // 12 frames at 8fps -> clamped to 7
    expect(activityRoutineFrameIndex(oneShot, SPRITE_FPS, 8)).toBe(7);
  });

  it('handles zero frames and negative dt safely', () => {
    const start = startActivityRoutine('wave');
    const ticked = tickActivityRoutine(start, -5);
    expect(ticked.elapsedS).toBe(0);
    expect(activityRoutineFrameIndex(start, SPRITE_FPS, 0)).toBe(0);
  });
});
