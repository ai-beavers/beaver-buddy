// Pure state machine + handcrafted Canvas2D pixel-art overlays for secret
// Easter eggs and notification cues (NOTE.md / meeting transcripts / M3 P2):
//   1. Angry Beaver: repeated rapid grabs (3 grabs within ANGRY_GRAB_WINDOW_S)
//      OR rapid clicks/pokes (6 clicks within ANGRY_CLICK_WINDOW_S) triggers
//      a short shake + red pixel anger mark + 'angry' quip.
//   2. Sleep-Deprived Look: local late-night hours (02:00–04:59) OR extended
//      continuous app uptime (>= SLEEP_DEPRIVED_UPTIME_S) renders crisp pixel
//      dark under-eye bags + tired cues + floating Zzz marks.
//   3. Time-of-Day Reactive Behavior: classifies local clock into morning /
//      daytime / evening / lateNight to bias autonomous idle activity pools.
//   4. Glasses + Book Reading Mode: pixel-art spectacles + animated open book.
//   5. Build Fridays Celebration: pixel-art party hat + gentle pixel confetti
//      on Fridays (or via manual secret toggle).
//   6. Agent Needs Attention Sign (M3/P2 + M5/P11): crisp pixel wooden sign
//      with a pulsing `!` alert badge whenever a coding agent waits on user.

import {
  ANGRY_CLICK_THRESHOLD,
  ANGRY_CLICK_WINDOW_S,
  ANGRY_DURATION_S,
  ANGRY_GRAB_THRESHOLD,
  ANGRY_GRAB_WINDOW_S,
  ANGRY_SHAKE_JITTER_PX,
  NIGHT_OWL_END_HOUR,
  NIGHT_OWL_START_HOUR,
  SLEEP_DEPRIVED_END_HOUR,
  SLEEP_DEPRIVED_START_HOUR,
  SLEEP_DEPRIVED_UPTIME_S,
} from './pet-config.js';
import type { ActivityKind } from './activity-routine.js';
import type { Rng } from './roam.js';

export type TimeOfDayPeriod = 'morning' | 'daytime' | 'evening' | 'lateNight';

export interface EasterEggState {
  /** Timestamps (seconds on monotonic clock) of recent grab events. */
  readonly recentGrabTimesS: readonly number[];
  /** Timestamps (seconds on monotonic clock) of recent direct clicks on pet. */
  readonly recentClickTimesS: readonly number[];
  /** Remaining duration of the angry beaver reaction (> 0 when active). */
  readonly angryRemainingS: number;
  /** Elapsed time for animating pixel overlays (anger marks / Zzz / confetti). */
  readonly effectTimeS: number;
  /** Cumulative active app uptime in seconds (triggers sleep-deprived look). */
  readonly sessionUptimeS: number;
  /** True while a coding agent hook reports `needs-attention`. */
  readonly agentAttentionActive: boolean;
  /** Optional secret override to force Build Fridays party hat + confetti. */
  readonly partyModeOverride: boolean;
  /** Optional secret override to preview Sleep-Deprived under-eye bags. */
  readonly sleepDeprivedOverride: boolean;
}

export function createEasterEggState(): EasterEggState {
  return {
    recentGrabTimesS: [],
    recentClickTimesS: [],
    angryRemainingS: 0,
    effectTimeS: 0,
    sessionUptimeS: 0,
    agentAttentionActive: false,
    partyModeOverride: false,
    sleepDeprivedOverride: false,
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
        ...state,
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

/**
 * Records direct clicks on the beaver. Rapid repeated clicking (poking the
 * beaver ANGRY_CLICK_THRESHOLD times within ANGRY_CLICK_WINDOW_S) triggers
 * Angry Beaver even without completing 3 full grabs (NOTE.md raw-text find).
 */
export function recordClickEvent(
  state: EasterEggState,
  nowS: number,
  clicks: number = 1,
): { readonly state: EasterEggState; readonly triggeredAngry: boolean } {
  const count = Math.max(0, Math.floor(clicks));
  if (count === 0) return { state, triggeredAngry: false };
  const cutoff = nowS - ANGRY_CLICK_WINDOW_S;
  const recent = state.recentClickTimesS.filter((t) => t >= cutoff);
  for (let i = 0; i < count; i += 1) {
    recent.push(nowS);
  }
  if (recent.length >= ANGRY_CLICK_THRESHOLD) {
    return {
      state: {
        ...state,
        recentClickTimesS: [],
        angryRemainingS: ANGRY_DURATION_S,
        effectTimeS: 0,
      },
      triggeredAngry: true,
    };
  }
  return {
    state: {
      ...state,
      recentClickTimesS: recent,
    },
    triggeredAngry: false,
  };
}

export function setAgentAttention(state: EasterEggState, active: boolean): EasterEggState {
  if (state.agentAttentionActive === active) return state;
  return { ...state, agentAttentionActive: active };
}

export function togglePartyModeOverride(state: EasterEggState): EasterEggState {
  return { ...state, partyModeOverride: !state.partyModeOverride };
}

export function toggleSleepDeprivedOverride(state: EasterEggState): EasterEggState {
  return { ...state, sleepDeprivedOverride: !state.sleepDeprivedOverride };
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
    sessionUptimeS: state.sessionUptimeS + dt,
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

/**
 * True when the beaver shows the Sleep-Deprived look (dark under-eye bags):
 *   - Deep night hours (02:00–04:59 local time), OR
 *   - Extended continuous app/session uptime (>= SLEEP_DEPRIVED_UPTIME_S), OR
 *   - Manual secret preview toggle.
 */
export function isSleepDeprived(state: EasterEggState, date: Date = new Date()): boolean {
  if (state.sleepDeprivedOverride) return true;
  const hour = date.getHours();
  if (hour >= SLEEP_DEPRIVED_START_HOUR && hour < SLEEP_DEPRIVED_END_HOUR) return true;
  return state.sessionUptimeS >= SLEEP_DEPRIVED_UPTIME_S;
}

/** True on Fridays (local time) — AI Beavers Build Fridays easter egg. */
export function isBuildFriday(date: Date = new Date()): boolean {
  return date.getDay() === 5;
}

/** True when Build Fridays party hat + confetti celebration should render. */
export function isBuildFridayCelebration(state: EasterEggState, date: Date = new Date()): boolean {
  return state.partyModeOverride || isBuildFriday(date);
}

/** Classifies local clock into four time-of-day periods (zero network). */
export function timeOfDayPeriod(date: Date = new Date()): TimeOfDayPeriod {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'daytime';
  if (hour >= 18) return 'evening';
  return 'lateNight';
}

const TIME_ACTIVITY_POOLS: Readonly<Record<TimeOfDayPeriod, readonly ActivityKind[]>> = {
  morning: ['drink', 'stretch', 'drink', 'reading', 'watering', 'wave'],
  daytime: ['exercise', 'watering', 'drink', 'stickPlay', 'reading', 'wave'],
  evening: ['reading', 'stickPlay', 'brainrot', 'drink', 'shakeDry', 'sleep'],
  lateNight: ['sleep', 'sleep', 'drink', 'brainrot', 'reading', 'stretch'],
};

/** Returns the time-of-day weighted idle activity pool for autonomous roaming. */
export function activityPoolForTime(date: Date = new Date()): readonly ActivityKind[] {
  return TIME_ACTIVITY_POOLS[timeOfDayPeriod(date)];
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
  ctx.fillStyle = '#1f1010';
  ctx.fillRect(cx - 1, cy - 1, 14, 14);
  ctx.fillStyle = '#ef4444';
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

/**
 * Draws crisp pixel-art dark under-eye bags + heavy tired eyelids during
 * late-night hours (02:00–04:59) or extended continuous laptop/app uptime.
 */
export function drawSleepDeprivedOverlay(
  ctx: CanvasRenderingContext2D,
  petDrawX: number,
  petDrawY: number,
  tileSize: number,
  effectTimeS: number,
  mirror: boolean = false,
): void {
  const leftEyeX = Math.round(petDrawX + (mirror ? tileSize - 59 : 41));
  const rightEyeX = Math.round(petDrawX + (mirror ? tileSize - 44 : 56));
  const eyeY = Math.round(petDrawY + Math.round(tileSize * 0.30));

  ctx.save();
  // Dark violet-brown under-eye bags
  ctx.fillStyle = '#3b2c4a';
  ctx.fillRect(leftEyeX, eyeY + 5, 7, 3);
  ctx.fillRect(rightEyeX, eyeY + 5, 7, 3);
  ctx.fillStyle = '#5c4670';
  ctx.fillRect(leftEyeX + 1, eyeY + 6, 5, 2);
  ctx.fillRect(rightEyeX + 1, eyeY + 6, 5, 2);
  // Heavy half-lidded droopy top lids
  ctx.fillStyle = '#2b1714';
  ctx.fillRect(leftEyeX, eyeY, 7, 2);
  ctx.fillRect(rightEyeX, eyeY, 7, 2);

  // Subtle slow-pulsing tired sigh/sweat dot near brow
  if (Math.floor(effectTimeS * 1.5) % 2 === 0) {
    const sx = Math.round(petDrawX + (mirror ? 18 : tileSize - 24));
    const sy = Math.round(petDrawY + 24);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(sx - 1, sy - 1, 5, 6);
    ctx.fillStyle = '#93c5fd';
    ctx.fillRect(sx, sy, 3, 4);
  }
  ctx.restore();
}

/**
 * Draws handcrafted pixel-art reading spectacles on the beaver's face + an
 * open book with subtle turning-page highlights held at chest height.
 */
export function drawReadingOverlay(
  ctx: CanvasRenderingContext2D,
  petDrawX: number,
  petDrawY: number,
  tileSize: number,
  effectTimeS: number,
  mirror: boolean = false,
): void {
  const gx = Math.round(petDrawX + (mirror ? tileSize - 63 : 39));
  const gy = Math.round(petDrawY + Math.round(tileSize * 0.25));

  ctx.save();
  // Pixel-art round/square spectacles (dark tortoiseshell frames + pale cyan glass)
  ctx.fillStyle = '#1f1410';
  ctx.fillRect(gx, gy, 10, 8);
  ctx.fillRect(gx + 13, gy, 10, 8);
  ctx.fillRect(gx + 10, gy + 3, 3, 2); // bridge
  ctx.fillStyle = 'rgba(186, 230, 253, 0.72)';
  ctx.fillRect(gx + 2, gy + 2, 6, 4);
  ctx.fillRect(gx + 15, gy + 2, 6, 4);
  // Crisp white lens shine pixels
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(gx + 2, gy + 2, 2, 1);
  ctx.fillRect(gx + 15, gy + 2, 2, 1);

  // Open pixel book held in front of belly
  const bx = Math.round(petDrawX + (mirror ? 12 : tileSize - 44));
  const by = Math.round(petDrawY + Math.round(tileSize * 0.56));
  const flipPhase = Math.floor(effectTimeS * 2) % 4;

  // Book cover & spine outline
  ctx.fillStyle = '#2b1714';
  ctx.fillRect(bx - 1, by - 1, 34, 22);
  // Warm terracotta hardcover backing
  ctx.fillStyle = '#9a3412';
  ctx.fillRect(bx, by + 1, 32, 19);
  // Cream left & right pages
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(bx + 2, by + 1, 13, 16);
  ctx.fillRect(bx + 17, by + 1, 13, 16);
  // Center binding crease
  ctx.fillStyle = '#78350f';
  ctx.fillRect(bx + 15, by + 1, 2, 17);
  // Tiny pixel text lines
  ctx.fillStyle = '#64748b';
  for (let row = 0; row < 4; row += 1) {
    ctx.fillRect(bx + 4, by + 4 + row * 3, 9, 1);
    ctx.fillRect(bx + 19, by + 4 + row * 3, 9, 1);
  }
  // Subtle turning page flap on beat 2
  if (flipPhase === 2) {
    ctx.fillStyle = '#fffbeb';
    ctx.fillRect(bx + 14, by - 1, 4, 15);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(bx + 14, by - 1, 1, 15);
  }
  ctx.restore();
}

/**
 * Draws a crisp pixel-art Build Fridays party hat on top of the beaver's head
 * plus gentle falling pixel confetti squares.
 */
export function drawBuildFridayOverlay(
  ctx: CanvasRenderingContext2D,
  petDrawX: number,
  petDrawY: number,
  tileSize: number,
  effectTimeS: number,
): void {
  const hatCx = Math.round(petDrawX + tileSize * 0.52);
  const hatBaseY = Math.round(petDrawY + 12);

  ctx.save();
  // Cone hat with dark pixel outline + festive stripes
  for (let row = 0; row < 12; row += 1) {
    const halfW = Math.round((row / 11) * 8);
    const y = hatBaseY - 12 + row;
    ctx.fillStyle = '#2b1714';
    ctx.fillRect(hatCx - halfW - 1, y, halfW * 2 + 3, 1);
    if (halfW > 0) {
      ctx.fillStyle = row % 4 < 2 ? '#f59e0b' : '#38bdf8';
      ctx.fillRect(hatCx - halfW, y, halfW * 2 + 1, 1);
    }
  }
  // Pom-pom at peak
  ctx.fillStyle = '#2b1714';
  ctx.fillRect(hatCx - 2, hatBaseY - 16, 5, 5);
  ctx.fillStyle = '#f472b6';
  ctx.fillRect(hatCx - 1, hatBaseY - 15, 3, 3);

  // Subtle falling pixel confetti squares
  const colors = ['#38bdf8', '#34d399', '#fbbf24', '#f472b6', '#a78bfa'];
  for (let i = 0; i < 6; i += 1) {
    const progress = ((effectTimeS * 0.65) + i * 0.17) % 1;
    const px = Math.round(petDrawX + 8 + ((i * 19 + Math.sin(effectTimeS * 3 + i) * 6) % (tileSize - 16)));
    const py = Math.round(petDrawY - 6 + progress * (tileSize * 0.75));
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(px, py, 3, 3);
  }
  ctx.restore();
}

/**
 * Draws a crisp pixel-art wooden notification signpost with a pulsing `!`
 * alert badge when a coding agent enters `needs-attention` (M3/P2 + M5/P11).
 */
export function drawAttentionSignOverlay(
  ctx: CanvasRenderingContext2D,
  petDrawX: number,
  petDrawY: number,
  tileSize: number,
  effectTimeS: number,
): void {
  const bob = Math.floor(effectTimeS * 4) % 2 === 0 ? 0 : -2;
  const sx = Math.round(petDrawX + tileSize - 24);
  const sy = Math.round(petDrawY + 4 + bob);

  ctx.save();
  // Wooden pole extending down toward paw
  ctx.fillStyle = '#2b1714';
  ctx.fillRect(sx + 8, sy + 18, 4, 22);
  ctx.fillStyle = '#a6542e';
  ctx.fillRect(sx + 9, sy + 18, 2, 21);

  // Sign board with dark outline + warm parchment/amber fill
  ctx.fillStyle = '#2b1714';
  ctx.fillRect(sx, sy, 20, 19);
  ctx.fillStyle = Math.floor(effectTimeS * 4) % 2 === 0 ? '#fbbf24' : '#f59e0b';
  ctx.fillRect(sx + 2, sy + 2, 16, 15);
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(sx + 3, sy + 3, 14, 13);

  // Crisp pixel exclamation mark `!`
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(sx + 8, sy + 4, 4, 7);
  ctx.fillRect(sx + 8, sy + 12, 4, 3);
  ctx.restore();
}
