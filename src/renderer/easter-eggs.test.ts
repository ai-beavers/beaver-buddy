import { describe, expect, it } from 'vitest';
import {
  angryShakeOffset,
  createEasterEggState,
  isAngry,
  isBuildFriday,
  isNightOwlHour,
  recordGrabEvent,
  tickEasterEggs,
} from './easter-eggs.js';
import { ANGRY_DURATION_S, ANGRY_GRAB_THRESHOLD, ANGRY_GRAB_WINDOW_S } from './pet-config.js';
import { createSeededRng } from './roam.js';

describe('easter-eggs state machine', () => {
  it('triggers angry mode when grabbed ANGRY_GRAB_THRESHOLD times within the window', () => {
    let state = createEasterEggState();
    for (let i = 0; i < ANGRY_GRAB_THRESHOLD - 1; i += 1) {
      const res = recordGrabEvent(state, 10 + i * 2);
      state = res.state;
      expect(res.triggeredAngry).toBe(false);
      expect(isAngry(state)).toBe(false);
    }

    const trigger = recordGrabEvent(state, 15);
    expect(trigger.triggeredAngry).toBe(true);
    expect(isAngry(trigger.state)).toBe(true);
    expect(trigger.state.angryRemainingS).toBe(ANGRY_DURATION_S);
  });

  it('expires old grab timestamps outside the window so spaced grabs never trigger anger', () => {
    let state = createEasterEggState();
    state = recordGrabEvent(state, 0).state;
    state = recordGrabEvent(state, ANGRY_GRAB_WINDOW_S + 5).state;
    const third = recordGrabEvent(state, (ANGRY_GRAB_WINDOW_S + 5) * 2);
    expect(third.triggeredAngry).toBe(false);
    expect(isAngry(third.state)).toBe(false);
  });

  it('ticks down angryRemainingS, freezes when paused, and produces shake offsets only while angry', () => {
    const rng = createSeededRng(7);
    let state = createEasterEggState();
    expect(angryShakeOffset(state, rng)).toEqual({ dx: 0, dy: 0 });

    for (let i = 0; i < ANGRY_GRAB_THRESHOLD; i += 1) {
      state = recordGrabEvent(state, i).state;
    }
    const paused = tickEasterEggs(state, ANGRY_DURATION_S + 10, true);
    expect(isAngry(paused)).toBe(true);

    const expired = tickEasterEggs(state, ANGRY_DURATION_S + 0.1, false);
    expect(isAngry(expired)).toBe(false);
    expect(angryShakeOffset(expired, rng)).toEqual({ dx: 0, dy: 0 });
  });

  it('detects Night-Owl hours (00:00–04:59) and Build Fridays accurately', () => {
    expect(isNightOwlHour(new Date(2026, 6, 24, 0, 0))).toBe(true);
    expect(isNightOwlHour(new Date(2026, 6, 24, 3, 30))).toBe(true);
    expect(isNightOwlHour(new Date(2026, 6, 24, 5, 0))).toBe(false);
    expect(isNightOwlHour(new Date(2026, 6, 24, 14, 0))).toBe(false);

    // 2026-07-24 is a Friday; 2026-07-25 is a Saturday
    expect(isBuildFriday(new Date(2026, 6, 24, 12, 0))).toBe(true);
    expect(isBuildFriday(new Date(2026, 6, 25, 12, 0))).toBe(false);
  });
});
