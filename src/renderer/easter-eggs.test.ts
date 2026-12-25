import { describe, expect, it, vi } from 'vitest';
import {
  activityPoolForTime,
  angryShakeOffset,
  createEasterEggState,
  drawAttentionSignOverlay,
  drawBuildFridayOverlay,
  drawReadingOverlay,
  drawSleepDeprivedOverlay,
  isAngry,
  isBuildFriday,
  isBuildFridayCelebration,
  isNightOwlHour,
  isSleepDeprived,
  recordClickEvent,
  recordGrabEvent,
  setAgentAttention,
  stageOverlayAnchors,
  tickEasterEggs,
  timeOfDayPeriod,
  togglePartyModeOverride,
  toggleSleepDeprivedOverride,
} from './easter-eggs.js';
import {
  ANGRY_CLICK_THRESHOLD,
  ANGRY_CLICK_WINDOW_S,
  ANGRY_DURATION_S,
  ANGRY_GRAB_THRESHOLD,
  ANGRY_GRAB_WINDOW_S,
  SLEEP_DEPRIVED_UPTIME_S,
} from './pet-config.js';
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

  it('triggers angry mode on rapid repeated clicks within ANGRY_CLICK_WINDOW_S', () => {
    let state = createEasterEggState();
    for (let i = 0; i < ANGRY_CLICK_THRESHOLD - 1; i += 1) {
      const res = recordClickEvent(state, 5 + i * 0.5, 1);
      state = res.state;
      expect(res.triggeredAngry).toBe(false);
    }
    const trigger = recordClickEvent(state, 8, 1);
    expect(trigger.triggeredAngry).toBe(true);
    expect(isAngry(trigger.state)).toBe(true);

    // Spaced clicks outside the window never trigger anger
    let spaced = createEasterEggState();
    for (let i = 0; i < ANGRY_CLICK_THRESHOLD + 2; i += 1) {
      const res = recordClickEvent(spaced, i * (ANGRY_CLICK_WINDOW_S + 2), 1);
      spaced = res.state;
      expect(res.triggeredAngry).toBe(false);
    }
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

  it('detects Night-Owl hours, Sleep-Deprived look (02:00-04:59 or long uptime), and Build Fridays', () => {
    expect(isNightOwlHour(new Date(2026, 6, 24, 0, 0))).toBe(true);
    expect(isNightOwlHour(new Date(2026, 6, 24, 3, 30))).toBe(true);
    expect(isNightOwlHour(new Date(2026, 6, 24, 5, 0))).toBe(false);
    expect(isNightOwlHour(new Date(2026, 6, 24, 14, 0))).toBe(false);

    const fresh = createEasterEggState();
    expect(isSleepDeprived(fresh, new Date(2026, 6, 24, 2, 15))).toBe(true);
    expect(isSleepDeprived(fresh, new Date(2026, 6, 24, 14, 0))).toBe(false);

    const longUptime = tickEasterEggs(fresh, SLEEP_DEPRIVED_UPTIME_S + 1, false);
    expect(isSleepDeprived(longUptime, new Date(2026, 6, 24, 14, 0))).toBe(true);

    const toggled = toggleSleepDeprivedOverride(fresh);
    expect(isSleepDeprived(toggled, new Date(2026, 6, 24, 14, 0))).toBe(true);

    // 2026-07-24 is a Friday; 2026-07-25 is a Saturday
    expect(isBuildFriday(new Date(2026, 6, 24, 12, 0))).toBe(true);
    expect(isBuildFriday(new Date(2026, 6, 25, 12, 0))).toBe(false);
    expect(isBuildFridayCelebration(togglePartyModeOverride(fresh), new Date(2026, 6, 25, 12, 0))).toBe(true);
  });

  it('classifies time-of-day periods and returns non-empty activity pools', () => {
    expect(timeOfDayPeriod(new Date(2026, 6, 24, 8, 0))).toBe('morning');
    expect(timeOfDayPeriod(new Date(2026, 6, 24, 14, 0))).toBe('daytime');
    expect(timeOfDayPeriod(new Date(2026, 6, 24, 20, 0))).toBe('evening');
    expect(timeOfDayPeriod(new Date(2026, 6, 24, 2, 0))).toBe('lateNight');

    expect(activityPoolForTime(new Date(2026, 6, 24, 8, 0))).toContain('drink');
    expect(activityPoolForTime(new Date(2026, 6, 24, 2, 0))).toContain('sleep');
    expect(activityPoolForTime(new Date(2026, 6, 24, 20, 0))).toContain('reading');
  });

  it('tracks agent attention state and renders all handcrafted Canvas2D overlays cleanly', () => {
    let state = createEasterEggState();
    state = setAgentAttention(state, true);
    expect(state.agentAttentionActive).toBe(true);
    state = setAgentAttention(state, false);
    expect(state.agentAttentionActive).toBe(false);

    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      fillRect: vi.fn(),
      fillStyle: '',
    } as unknown as CanvasRenderingContext2D;

    for (const stage of ['baby', 'young-baby', 'teen', 'older-teen', 'adult'] as const) {
      const a = stageOverlayAnchors(stage);
      expect(a.rightEyeX).toBeGreaterThan(a.leftEyeX);
      expect(a.eyeY).toBeGreaterThan(a.headTopY);
      expect(a.hatBaseY).toBeGreaterThanOrEqual(a.headTopY);

      drawSleepDeprivedOverlay(ctx, 100, 100, 96, 1.0, false, stage);
      drawSleepDeprivedOverlay(ctx, 100, 100, 96, 1.0, true, stage);
      drawReadingOverlay(ctx, 100, 100, 96, 1.0, false, stage);
      drawReadingOverlay(ctx, 100, 100, 96, 1.0, true, stage);
      drawBuildFridayOverlay(ctx, 100, 100, 96, 1.0, false, stage);
      drawBuildFridayOverlay(ctx, 100, 100, 96, 1.0, true, stage);
      drawAttentionSignOverlay(ctx, 100, 100, 96, 1.0, stage);
    }

    // Baby head starts lower in the 96px tile than adult, so baby overlays must anchor lower
    expect(stageOverlayAnchors('baby').eyeY).toBeGreaterThan(stageOverlayAnchors('adult').eyeY + 25);
    expect(stageOverlayAnchors('baby').hatBaseY).toBeGreaterThan(stageOverlayAnchors('adult').hatBaseY + 25);
    expect((ctx.fillRect as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(200);
  });
});
