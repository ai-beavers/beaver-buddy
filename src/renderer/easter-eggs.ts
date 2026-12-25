// Pure state machine for secret easter eggs (NOTE.md / meeting transcripts):
//   1. Angry Beaver: repeated rapid grabs (3 grabs within ANGRY_GRAB_WINDOW_S)
//      makes the beaver visibly annoyed (short shake + red pixel anger marks +
//      triggers an 'angry' quip).
//   2. Night-Owl / Sleep-Deprived mode: detects local late-night hours
//      (00:00–04:59, pure local clock, zero network) to draw subtle pixel Zzz /
//      tired marks and trigger a once-per-night quip.
//   3. Build Fridays: detects Friday local date to occasionally drop an AI
//      Beavers Build Fridays quip.

import {
  ANGRY_DURATION_S,
  ANGRY_GRAB_THRESHOLD,
  ANGRY_GRAB_WINDOW_S,
  ANGRY_SHAKE_JITTER_PX,
  NIGHT_OWL_END_HOUR,
  NIGHT_OWL_START_HOUR,
} from './pet-config.js';
import type { Rng } from './roam.js';

export interface EasterEggState {
  /** Timestamps (seconds on monotonic clock) of recent grab events. */
  readonly recentGrabTimesS: readonly number[];
  /** Remaining duration of the angry beaver reaction (> 0 when active). */
  readonly angryRemainingS: number;
  /** Elapsed time for animating pixel overlays (anger marks / Zzz). */
  readonly effectTimeS: number;
}

export function createEasterEggState(): EasterEggState {
  return {
    recentGrabTimesS: [],
    angryRemainingS: 0,
    effectTimeS: 0,
  };
}

/**
 * Records a grab event. Returns the updated state plus `triggeredAngry=true`
 * on the transition that crosses ANGRY_GRAB_THRESHOLD within ANGRY_GRAB_WINDOW_S.
 */
export function recordGrabEvent(
  state: EasterEggState,
  nowS: number,
): { readonly state: EasterEggState; readonly triggeredAngry: boolean } {
  const cutoff = nowS - ANGRY_GRAB_WINDOW_S;
  const recent = [...state.recentGrabTimesS.filter((t) => t >= cutoff), nowS];
  if (recent.length >= ANGRY_GRAB_THRESHOLD) {
    return {
      state: {
        recentGrabTimesS: [],
        angryRemainingS: ANGRY_DURATION_S,
        effectTimeS: 0,
      },
      triggeredAngry: true,
    };
  }
  return {
    state: {
      ...state,
      recentGrabTimesS: recent,
    },
    triggeredAngry: false,
  };
}

export function tickEasterEggs(
  state: EasterEggState,
  dtSeconds: number,
  paused: boolean,
): EasterEggState {
  if (paused) return state;
  const dt = Math.max(0, dtSeconds);
  const angryRemainingS = Math.max(0, state.angryRemainingS - dt);
  return {
    ...state,
    angryRemainingS,
    effectTimeS: state.effectTimeS + dt,
  };
}

export function isAngry(state: EasterEggState): boolean {
  return state.angryRemainingS > 0;
}

export function angryShakeOffset(state: EasterEggState, rng: Rng): { readonly dx: number; readonly dy: number } {
  if (state.angryRemainingS <= 0) return { dx: 0, dy: 0 };
  const dx = Math.round((rng() * 2 - 1) * ANGRY_SHAKE_JITTER_PX);
  const dy = Math.round((rng() * 2 - 1) * ANGRY_SHAKE_JITTER_PX);
  return { dx, dy };
}

/** True during late-night hours (00:00–04:59 local time). */
export function isNightOwlHour(date: Date = new Date()): boolean {
  const hour = date.getHours();
  return hour >= NIGHT_OWL_START_HOUR && hour < NIGHT_OWL_END_HOUR;
}

/** True on Fridays (local time) — AI Beavers Build Fridays easter egg. */
export function isBuildFriday(date: Date = new Date()): boolean {
  return date.getDay() === 5;
}

/**
 * Draws a crisp pixel-art comic anger mark (╬) above the beaver's head while
 * angry mode is active. Uses integer pixel rects only (nearest-neighbor style).
 */
export function drawAngryOverlay(
  ctx: CanvasRenderingContext2D,
  petDrawX: number,
  petDrawY: number,
  tileSize: number,
  effectTimeS: number,
): void {
  const pulse = Math.floor(effectTimeS * 6) % 2;
  const cx = Math.round(petDrawX + tileSize - 18);
  const cy = Math.round(petDrawY + 10 - pulse * 2);

  ctx.save();
  // Dark outline behind the red pixel cross-vein so it reads on light & dark desktops
  ctx.fillStyle = '#1f1010';
  ctx.fillRect(cx - 1, cy - 1, 14, 14);
  ctx.fillStyle = '#ef4444';
  // Four pixel corners forming a classic comic anger vein mark
  ctx.fillRect(cx, cy + 4, 5, 2);
  ctx.fillRect(cx + 4, cy, 2, 5);
  ctx.fillRect(cx + 7, cy + 4, 5, 2);
  ctx.fillRect(cx + 6, cy, 2, 5);
  ctx.fillRect(cx, cy + 7, 5, 2);
  ctx.fillRect(cx + 4, cy + 7, 2, 5);
  ctx.fillRect(cx + 7, cy + 7, 5, 2);
  ctx.fillRect(cx + 6, cy + 7, 2, 5);
  ctx.restore();
}

/**
 * Draws floating pixel "z" particles above a sleeping / late-night beaver.
 */
export function drawSleepZzzOverlay(
  ctx: CanvasRenderingContext2D,
  petDrawX: number,
  petDrawY: number,
  tileSize: number,
  effectTimeS: number,
): void {
  const phase = (effectTimeS * 0.7) % 1;
  const baseX = Math.round(petDrawX + tileSize - 22);
  const baseY = Math.round(petDrawY + 12 - phase * 14);

  ctx.save();
  ctx.font = 'bold 11px monospace';
  ctx.fillStyle = '#1e293b';
  ctx.fillText('z', baseX + 1, baseY + 1);
  ctx.fillStyle = '#93c5fd';
  ctx.fillText('z', baseX, baseY);

  const phase2 = ((effectTimeS * 0.7) + 0.5) % 1;
  const x2 = Math.round(petDrawX + tileSize - 12);
  const y2 = Math.round(petDrawY + 8 - phase2 * 16);
  ctx.fillStyle = '#1e293b';
  ctx.fillText('Z', x2 + 1, y2 + 1);
  ctx.fillStyle = '#bfdbfe';
  ctx.fillText('Z', x2, y2);
  ctx.restore();
}
