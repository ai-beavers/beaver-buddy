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
import type { Stage } from './sprites.js';

export type TimeOfDayPeriod = 'morning' | 'daytime' | 'evening' | 'lateNight';

/**
 * Calibrated native-96px-tile pixel anchors for each of the 5 life stages
 * (measured directly from the committed `assets/sprites/beaver-*.png` idle
 * silhouettes in right-facing orientation). Mirroring reflects coordinates
 * across the 96px tile automatically (`tileSize - x - width`).
 */
export interface StageOverlayAnchors {
  readonly leftEyeX: number;
  readonly rightEyeX: number;
  readonly eyeY: number;
  readonly eyeW: number;
  readonly eyeH: number;
  readonly hatCx: number;
  readonly hatBaseY: number;
  readonly bookY: number;
  readonly headTopY: number;
}

const STAGE_OVERLAY_ANCHORS: Readonly<Record<Stage, StageOverlayAnchors>> = {
  baby: {
    leftEyeX: 40,
    rightEyeX: 56,
    eyeY: 54,
    eyeW: 7,
    eyeH: 6,
    hatCx: 52,
    hatBaseY: 40,
    bookY: 70,
    headTopY: 36,
  },
  'young-baby': {
    leftEyeX: 52,
    rightEyeX: 66,
    eyeY: 33,
    eyeW: 6,
    eyeH: 5,
    hatCx: 57,
    hatBaseY: 23,
    bookY: 56,
    headTopY: 20,
  },
  teen: {
    leftEyeX: 51,
    rightEyeX: 67,
    eyeY: 21,
    eyeW: 7,
    eyeH: 6,
    hatCx: 57,
    hatBaseY: 8,
    bookY: 54,
    headTopY: 4,
  },
  'older-teen': {
    leftEyeX: 54,
    rightEyeX: 70,
    eyeY: 17,
    eyeW: 6,
    eyeH: 5,
    hatCx: 60,
    hatBaseY: 6,
    bookY: 54,
    headTopY: 2,
  },
  adult: {
    leftEyeX: 52,
    rightEyeX: 69,
    eyeY: 19,
    eyeW: 7,
    eyeH: 6,
    hatCx: 59,
    hatBaseY: 5,
    bookY: 54,
    headTopY: 0,
  },
};

export function stageOverlayAnchors(stage: Stage): StageOverlayAnchors {
  return STAGE_OVERLAY_ANCHORS[stage] ?? STAGE_OVERLAY_ANCHORS.adult;
}

function mirrorX(tileSize: number, x: number, width: number, mirror: boolean): number {
  return mirror ? tileSize - x - width : x;
}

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
  stage: Stage = 'adult',
): void {
  const a = stageOverlayAnchors(stage);
  const pulse = Math.floor(effectTimeS * 6) % 2;
  const cx = Math.round(petDrawX + tileSize - 18);
  const cy = Math.round(petDrawY + Math.max(4, a.headTopY - 2) - pulse * 2);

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
  stage: Stage = 'adult',
): void {
  const a = stageOverlayAnchors(stage);
  const topY = petDrawY + a.headTopY + 8;
  const phase = (effectTimeS * 0.7) % 1;
  const baseX = Math.round(petDrawX + tileSize - 22);
  const baseY = Math.round(topY - phase * 14);

  ctx.save();
  ctx.font = 'bold 11px monospace';
  ctx.fillStyle = '#1e293b';
  ctx.fillText('z', baseX + 1, baseY + 1);
  ctx.fillStyle = '#93c5fd';
  ctx.fillText('z', baseX, baseY);

  const phase2 = ((effectTimeS * 0.7) + 0.5) % 1;
  const x2 = Math.round(petDrawX + tileSize - 12);
  const y2 = Math.round(topY - 4 - phase2 * 16);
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
  stage: Stage = 'adult',
): void {
  const a = stageOverlayAnchors(stage);
  const leftEyeX = Math.round(petDrawX + mirrorX(tileSize, a.leftEyeX, a.eyeW, mirror));
  const rightEyeX = Math.round(petDrawX + mirrorX(tileSize, a.rightEyeX, a.eyeW, mirror));
  const eyeY = Math.round(petDrawY + a.eyeY);

  ctx.save();
  // Dark violet-brown under-eye bags directly beneath the eyes
  ctx.fillStyle = '#3b2c4a';
  ctx.fillRect(leftEyeX, eyeY + a.eyeH, a.eyeW, 3);
  ctx.fillRect(rightEyeX, eyeY + a.eyeH, a.eyeW, 3);
  ctx.fillStyle = '#5c4670';
  ctx.fillRect(leftEyeX + 1, eyeY + a.eyeH + 1, a.eyeW - 2, 2);
  ctx.fillRect(rightEyeX + 1, eyeY + a.eyeH + 1, a.eyeW - 2, 2);
  // Heavy half-lidded droopy top lids across upper eye edge
  ctx.fillStyle = '#2b1714';
  ctx.fillRect(leftEyeX, eyeY, a.eyeW, 2);
  ctx.fillRect(rightEyeX, eyeY, a.eyeW, 2);

  // Subtle slow-pulsing tired sweat drop near temple
  if (Math.floor(effectTimeS * 1.5) % 2 === 0) {
    const sx = Math.round(petDrawX + mirrorX(tileSize, Math.min(tileSize - 10, a.rightEyeX + a.eyeW + 4), 3, mirror));
    const sy = Math.round(petDrawY + Math.max(4, a.eyeY - 2));
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(sx - 1, sy - 1, 5, 6);
    ctx.fillStyle = '#93c5fd';
    ctx.fillRect(sx, sy, 3, 4);
  }
  ctx.restore();
}

/**
 * Draws handcrafted pixel-art reading spectacles centered on the stage's
 * actual eyes + an open book with subtle turning-page highlights at chest height.
 */
export function drawReadingOverlay(
  ctx: CanvasRenderingContext2D,
  petDrawX: number,
  petDrawY: number,
  tileSize: number,
  effectTimeS: number,
  mirror: boolean = false,
  stage: Stage = 'adult',
): void {
  const a = stageOverlayAnchors(stage);
  const frameW = a.eyeW + 4;
  const frameH = a.eyeH + 3;
  const rawLeftX = a.leftEyeX - 2;
  const rawRightX = a.rightEyeX - 2;
  const lx = Math.round(petDrawX + mirrorX(tileSize, rawLeftX, frameW, mirror));
  const rx = Math.round(petDrawX + mirrorX(tileSize, rawRightX, frameW, mirror));
  const gy = Math.round(petDrawY + a.eyeY - 1);
  const leftFrame = Math.min(lx, rx);
  const rightFrame = Math.max(lx, rx);
  const bridgeX = leftFrame + frameW;
  const bridgeW = Math.max(1, rightFrame - bridgeX);

  ctx.save();
  // Pixel-art tortoiseshell spectacles frames + pale cyan lenses
  ctx.fillStyle = '#1f1410';
  ctx.fillRect(leftFrame, gy, frameW, frameH);
  ctx.fillRect(rightFrame, gy, frameW, frameH);
  ctx.fillRect(bridgeX, gy + Math.floor(frameH / 2) - 1, bridgeW, 2);
  ctx.fillStyle = 'rgba(186, 230, 253, 0.72)';
  ctx.fillRect(leftFrame + 2, gy + 2, frameW - 4, frameH - 4);
  ctx.fillRect(rightFrame + 2, gy + 2, frameW - 4, frameH - 4);
  // Crisp white lens shine pixels
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(leftFrame + 2, gy + 2, 2, 1);
  ctx.fillRect(rightFrame + 2, gy + 2, 2, 1);

  // Open pixel book held in front of belly
  const rawBookX = tileSize - 42;
  const bx = Math.round(petDrawX + mirrorX(tileSize, rawBookX, 32, mirror));
  const by = Math.round(petDrawY + a.bookY);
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
 * Draws a crisp pixel-art Build Fridays party hat centered on the stage's
 * crown between its ears plus gentle falling pixel confetti squares.
 */
export function drawBuildFridayOverlay(
  ctx: CanvasRenderingContext2D,
  petDrawX: number,
  petDrawY: number,
  tileSize: number,
  effectTimeS: number,
  mirror: boolean = false,
  stage: Stage = 'adult',
): void {
  const a = stageOverlayAnchors(stage);
  const hatCx = Math.round(petDrawX + (mirror ? tileSize - a.hatCx : a.hatCx));
  const hatBaseY = Math.round(petDrawY + a.hatBaseY);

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

  // Subtle falling pixel confetti squares (always non-negative wrapped X)
  const colors = ['#38bdf8', '#34d399', '#fbbf24', '#f472b6', '#a78bfa'];
  const span = Math.max(16, tileSize - 16);
  for (let i = 0; i < 6; i += 1) {
    const progress = ((effectTimeS * 0.65) + i * 0.17) % 1;
    const rawX = i * 19 + Math.sin(effectTimeS * 3 + i) * 6;
    const wrappedX = ((rawX % span) + span) % span;
    const px = Math.round(petDrawX + 8 + wrappedX);
    const py = Math.round(petDrawY + a.headTopY - 8 + progress * (tileSize * 0.72));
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
  stage: Stage = 'adult',
): void {
  const a = stageOverlayAnchors(stage);
  const bob = Math.floor(effectTimeS * 4) % 2 === 0 ? 0 : -2;
  const sx = Math.round(petDrawX + tileSize - 24);
  const sy = Math.round(petDrawY + Math.max(4, a.headTopY) + bob);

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
