// Renderer entry point, loaded as a native ES module (no bundler — ADR 001
// §Animation/roaming). Two clocks: a single rAF loop advances movement
// (roam.tick, real elapsed dt) and, inside the same callback, a dt
// accumulator advances the sprite-frame index at the fixed SPRITE_FPS
// cadence — the two are driven by separate math so render Hz and sprite fps
// are never conflated (CLAUDE.md "Overlay etiquette"). Draws only when
// something actually changed (dirty flag) and fully skips work while the
// document is hidden.

import {
  createInputQueue,
  updateCursor,
  recordClickOnPet,
  recordDoubleClick,
  consumeInput,
  determineCaptureMode,
  stageHasInteraction,
  type CaptureMode,
} from './input-capture.js';
import {
  clampRoamStateToBounds,
  createRoamState,
  forceActivity,
  forceToiletRoutine,
  forceWorking,
  tick,
  type RoamState,
  type Bounds,
} from './roam.js';
import {
  activityRoutineFrameIndex,
  isBasicActivity,
  requiredRowsForActivity,
  type ActivityKind,
} from './activity-routine.js';
import {
  ANGRY_SHAKE_JITTER_PX,
  BUBBLE_TAIL_SIZE_PX,
  EVOLUTION_SHAKE_JITTER_PX,
  HATCH_CORNER_MARGIN_PX,
  HATCH_LODGE_TILE_PX,
  HATCH_SHAKE_JITTER_MAX_PX,
  HATCH_SPARK_SPEED_PX_S,
  HATCH_BURST_DURATION_S,
  LODGE_SCALE,
  MAX_DT_S,
  PET_SCALE,
  SPRITE_FPS,
} from './pet-config.js';
import { loadSheet, loadLodgeSheet, loadTreeSheet, drawFrame, frameRect, type Sheet, type Stage } from './sprites.js';
import { toiletRoutineFrameIndex } from './toilet-routine.js';
import { capabilities } from './stage-capabilities.js';
import {
  clampTreePropToBounds,
  createTreePropState,
  tickTreeProp,
  waterTree,
  type TreePropState,
} from './tree-prop.js';
import {
  activityPoolForTime,
  angryShakeOffset,
  createEasterEggState,
  drawAngryOverlay,
  drawAttentionSignOverlay,
  drawBuildFridayOverlay,
  drawReadingOverlay,
  drawSleepDeprivedOverlay,
  drawSleepZzzOverlay,
  isAngry,
  isBuildFridayCelebration,
  isNightOwlHour,
  isSleepDeprived,
  recordClickEvent,
  recordGrabEvent,
  setAgentAttention,
  tickEasterEggs,
  togglePartyModeOverride,
  toggleSleepDeprivedOverride,
  type EasterEggState,
} from './easter-eggs.js';
import {
  isFlashVisible,
  shakeOffset,
  startEvolution,
  tickEvolution,
  type EvolutionState,
  type PetChangedPayload,
} from './evolution.js';
import { hatchShakeOffset, sparkOffsets, startHatch, tickHatch, type HatchState } from './hatch.js';
import { drawBubble, layoutBubble, type BubbleLayout } from './bubble.js';
import { applyDpr } from './canvas-dpr.js';

interface QuipChangedPayload {
  readonly text: string;
  readonly durationMs: number;
}

export type PlayableAnimation =
  | 'work'
  | 'toilet'
  | 'party'
  | 'sleepDeprived'
  | 'attentionSign'
  | ActivityKind;

declare global {
  interface Window {
    beaverBuddy: {
      requestCaptureMode(mode: CaptureMode): void;
      onPausedChanged(callback: (paused: boolean) => void): void;
      onPetChanged(callback: (pet: PetChangedPayload) => void): void;
      onHatchStart(callback: () => void): void;
      onQuip(callback: (quip: QuipChangedPayload) => void): void;
      onBoundsChanged(callback: (bounds: { width: number; height: number }) => void): void;
      onForceWork(callback: () => void): void;
      onPlayAnimation?(callback: (anim: PlayableAnimation) => void): void;
      onAgentAttention?(callback: (active: boolean) => void): void;
      notifyEasterEgg?(kind: 'angry'): void;
    };
    // Read-only diagnostic surface; nothing in the app reads it.
    __debugRoam?: RoamState;
    __debugPet?: { level: number; stage: Stage; evolving: boolean };
    __debugHatch?: { phase: HatchState['phase'] };
    __debugQuip?: string | null;
    __debugTree?: TreePropState;
  }
}

// x/y/width/height rather than a square (roam/evolution/hatch draws) since
// the quip bubble is wider than it is tall and needs to union with the pet's
// square dirty rect.
export interface DirtyRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

function unionRect(a: DirtyRect, b: DirtyRect): DirtyRect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  const right = Math.max(a.x + a.width, b.x + b.width);
  const bottom = Math.max(a.y + a.height, b.y + b.height);
  return { x, y, width: right - x, height: bottom - y };
}

// Returns the bubble's contribution to the dirty rect, inflated 1 logical
// pixel on all sides. A 1px stroke can land on a device-pixel just outside
// the integer logical layout after DPR rounding, so this catches the stray
// outline pixel without regressing the sprite-sized damage-rect discipline.
// The tail triangle extends BUBBLE_TAIL_SIZE_PX below the box, and the
// 1px outline stroke on its +0.5 pixel center bleeds one more pixel past
// the fill, hence the extra +1 in the height.
export function bubbleDirtyRect(layout: BubbleLayout): DirtyRect {
  return {
    x: layout.x - 1,
    y: layout.y - 1,
    width: layout.width + 2,
    height: layout.height + BUBBLE_TAIL_SIZE_PX + 3,
  };
}

const canvasEl = document.getElementById('stage');
if (!(canvasEl instanceof HTMLCanvasElement)) {
  throw new Error('missing #stage canvas element');
}
const canvas: HTMLCanvasElement = canvasEl;

const context = canvas.getContext('2d');
if (!context) {
  throw new Error('2d canvas context unavailable');
}
const ctx: CanvasRenderingContext2D = context;

// HiDPI: the backing store is sized in device pixels while all roam/draw
// math stays in logical (CSS) pixels via the DPR context transform. Without
// this, a dpr>1 display (Retina, Windows 125 %/150 %/200 %) bilinear-
// upscales a 1x bitmap and canvas text reads as a blurry smudge — sprites
// hide it better because nearest-neighbor chunky pixels forgive the scale.
let logicalBounds: Bounds = { width: window.innerWidth, height: window.innerHeight };
let currentDpr = window.devicePixelRatio || 1;

applyDpr(canvas, ctx, logicalBounds.width, logicalBounds.height, currentDpr);

export function bounds(): Bounds {
  return logicalBounds;
}

let paused = false;
let stage: Stage = 'baby';
let sheet: Sheet | null = null;
let roamState: RoamState = createRoamState(bounds(), Math.random);
// Set by the settings "make the beaver work" button; consumed on the next tick.
let pendingForceWork = false;
// Set by settings Playground or Agent Hook reactions; consumed on the next tick.
let pendingAnimation: PlayableAnimation | null = null;
let frameIndex = 0;
let frameAccumulatorS = 0;
let lastTimestampMs: number | null = null;
let needsDraw = true;
let petLevel = 1;
let evolutionState: EvolutionState | null = null;
let hatchState: HatchState | null = null;
let lodgeSheet: Sheet | null = null;
let treeProp: TreePropState = createTreePropState();
const treeSheets: Partial<Record<1 | 2 | 3, Sheet>> = {};
let easterEggState: EasterEggState = createEasterEggState();
let hatchFrameIndex = 0;
let hatchFrameAccumulatorS = 0;
let quipState: { text: string; showUntilMs: number } | null = null;
let forceFullClear = false;
let inputQueue = createInputQueue();
let currentCaptureMode: CaptureMode = 'hover-forward';
// Most recent pet draw position; used by pointerdown hit-testing so the
// click and the drawn frame never disagree on where the sprite is.
let currentPetDrawX = 0;
let currentPetDrawY = 0;

function loadCurrentSheet(): void {
  loadSheet(stage)
    .then((loaded) => {
      sheet = loaded;
      needsDraw = true;
    })
    .catch((error: unknown) => console.error('Failed to load sprite sheet:', error));
}

// Exported for later evolution features: switches the active sprite sheet.
// Not wired to any UI yet — this is this module's API surface.
export function setStage(next: Stage): void {
  if (next === stage) {
    return;
  }
  stage = next;
  loadCurrentSheet();
}

// Exported for later quip/evolution UI hooks. No-op for now: BL-11 slimmed
// the ingested sprite sheets to idle/walk only (no react row to play), and
// the evolution sequence no longer calls this (shake -> flash -> setStage).
export function celebrate(): void {
  // no-op
}

window.beaverBuddy.onPausedChanged((nextPaused) => {
  paused = nextPaused;
  needsDraw = true;
});

window.beaverBuddy.onPetChanged((pet) => {
  petLevel = pet.level;
  if (pet.evolvingTo && !hatchState) {
    // A fresh page load always starts from the default 'baby' sheet, so a
    // launch that evolves immediately (e.g. persisted state already teen,
    // injected straight past adult) must sync to the pre-evolution stage
    // first — otherwise the shake/flash plays over the wrong sprite.
    if (pet.stage !== stage) {
      setStage(pet.stage);
    }
    // Renderer-local freeze only (CLAUDE.md: tray Pause must stay a pure
    // user control) — roaming resumes on its own once the sequence ends.
    evolutionState = startEvolution(pet.evolvingTo);
  } else if (pet.evolvingTo) {
    // Stage crossing while the hatch owns the screen: an animated evolution
    // would run invisibly behind the hatch (draw() renders only the hatch)
    // and flip the sheet at an arbitrary mid-hatch moment. Skip the
    // animation and sync straight to the post-evolution stage so the appear
    // phase shows the pet at its true stage with no mid-sequence sprite
    // flip. main.ts sends state:hatch before the pet update, so hatchState
    // is already set here on a hatching launch.
    setStage(pet.evolvingTo);
  } else if (!evolutionState && pet.stage !== stage) {
    // No transition in flight: sync directly (e.g. a late listener attach
    // catching up to state that already changed).
    setStage(pet.stage);
  }
  needsDraw = true;
});

window.beaverBuddy.onQuip((quip) => {
  quipState = { text: quip.text, showUntilMs: performance.now() + quip.durationMs };
  // A brand-new quip may replace stale content in a previously drawn bubble
  // region; clear the whole canvas once so no old outline/text residue
  // survives outside the new bubble's dirty rect.
  forceFullClear = true;
  needsDraw = true;
});

window.beaverBuddy.onHatchStart(() => {
  // A mid-session restart (settings reset) can arrive while an evolution is
  // mid-flight — cancel it so the hatch owns the screen cleanly and the
  // post-hatch pet update is not discarded by the !evolutionState guard in
  // onPetChanged (which would snap the renderer back to the pre-reset stage).
  evolutionState = null;
  hatchState = startHatch();
  loadLodgeSheet()
    .then((loaded) => {
      lodgeSheet = loaded;
      needsDraw = true;
    })
    .catch((error: unknown) => console.error('Failed to load lodge sprite sheet:', error));
  needsDraw = true;
});

function ensureTreeSheetLoaded(treeStage: 1 | 2 | 3): void {
  if (treeSheets[treeStage]) return;
  loadTreeSheet(treeStage)
    .then((loaded) => {
      treeSheets[treeStage] = loaded;
      needsDraw = true;
    })
    .catch((error: unknown) => console.error(`Failed to load tree stage ${treeStage} sheet:`, error));
}

window.beaverBuddy.onForceWork(() => {
  pendingForceWork = true;
});

window.beaverBuddy.onPlayAnimation?.((anim) => {
  pendingAnimation = anim;
});

window.beaverBuddy.onAgentAttention?.((active) => {
  easterEggState = setAgentAttention(easterEggState, active);
  forceFullClear = true;
  needsDraw = true;
});

window.beaverBuddy.onBoundsChanged((next) => {
  // Use the explicit bounds from the main process rather than
  // window.innerWidth/Height, which may not be atomically updated when the
  // overlay window is resized.
  logicalBounds = { width: next.width, height: next.height };
  // Re-read DPR on every bounds change: a DPI switch between displays with
  // identical DIP work areas can bypass the main-process guard (which only
  // compares x/y/w/h, not scaleFactor), so this handler may be the sole
  // trigger for a DPR update (see also the rAF-loop drift guard below).
  currentDpr = window.devicePixelRatio || 1;
  applyDpr(canvas, ctx, logicalBounds.width, logicalBounds.height, currentDpr);
  needsDraw = true;
  roamState = clampRoamStateToBounds(roamState, bounds());
  treeProp = clampTreePropToBounds(treeProp, bounds());
});

// Input-capture layer: these listeners feed the pure input queue that the
// rAF loop consumes once per frame. No Node/Electron APIs are touched here.
document.addEventListener('mousemove', (event) => {
  updateCursor(inputQueue, event.clientX, event.clientY);
});

document.addEventListener('pointerdown', (event) => {
  if (!stageHasInteraction(stage)) return;
  recordClickOnPet(inputQueue, event.clientX, event.clientY, currentPetDrawX, currentPetDrawY);
});

document.addEventListener('dblclick', () => {
  if (!stageHasInteraction(stage)) return;
  recordDoubleClick(inputQueue);
});

document.addEventListener('mouseleave', () => {
  // Treat the cursor as outside the pet; this avoids a stale hover-capture
  // state if the pointer leaves the window while over the beaver.
  updateCursor(inputQueue, -1, -1);
});

// onBoundsChanged only fires when the main process detects a work-area change.
// Windows display scaling can change the DPR without changing the logical
// window size, so watch for DPR jumps on resize events as well.
window.addEventListener('resize', () => {
  const nextDpr = window.devicePixelRatio || 1;
  if (nextDpr !== currentDpr) {
    currentDpr = nextDpr;
    applyDpr(canvas, ctx, logicalBounds.width, logicalBounds.height, currentDpr);
    needsDraw = true;
  }
});

// The hatch always plays in the bottom-left corner; the margin constant is
// its only placement tuning. Both the margin and the lodge tile are scaled
// by LODGE_SCALE (not PET_SCALE — the lodge sheet kept its 48px native tile,
// see pet-config.ts) so the lodge's drawn footprint still sits flush on the
// bottom edge instead of floating above it.
function hatchPosition(): { x: number; y: number } {
  return { x: HATCH_CORNER_MARGIN_PX * LODGE_SCALE, y: bounds().height - HATCH_LODGE_TILE_PX * LODGE_SCALE };
}

// Last cleared/drawn region. Clearing only this rect (instead of the whole
// 1728x1016 surface) keeps Chromium's damage rect — and therefore the
// WindowServer repaint of the transparent window behind it — sprite-sized
// (or sprite-plus-bubble-sized, when a quip is showing).
let dirtyRect: DirtyRect | null = null;

// Renders the lodge-idle/shake/burst/spark/baby-appear visuals in place of
// the normal roam draw while a hatch sequence is active.
function drawHatch(state: HatchState): void {
  const { x, y } = hatchPosition();

  if (state.phase === 'baby-appear') {
    if (!sheet) {
      // Sheet not loaded: nothing drawn, but keep the dirty rect bounded to
      // the hatch area — a null rect would make every hatch frame clear the
      // full canvas (hatch redraws every frame), regressing the sprite-sized
      // damage-rect discipline.
      const pad = Math.ceil((HATCH_LODGE_TILE_PX * LODGE_SCALE) / 2);
      const size = HATCH_LODGE_TILE_PX * LODGE_SCALE + 2 * pad;
      dirtyRect = { x: x - pad, y: y - pad, width: size, height: size };
      return;
    }
    // Bottom-aligned with the (larger) lodge tile so there's no visual jump
    // between the lodge and the baby appearing at the handoff. Uses the
    // idle frame (BL-11: no react row in the ingested sheets).
    const babyTile = sheet.meta.tile * PET_SCALE;
    const babyY = bounds().height - babyTile;
    drawFrame(ctx, sheet, 'idle', hatchFrameIndex, x, babyY, { mirror: false, rotationDeg: 0, scale: PET_SCALE });
    const pad = Math.ceil(babyTile / 2);
    const size = babyTile + 2 * pad;
    dirtyRect = { x: x - pad, y: babyY - pad, width: size, height: size };
    return;
  }

  if (!lodgeSheet) {
    // Lodge sheet still loading (or failed): same bounded-rect rule as above
    // so a load failure can never reintroduce per-frame full-canvas clears.
    const pad = Math.ceil((HATCH_LODGE_TILE_PX * LODGE_SCALE) / 2) + HATCH_SHAKE_JITTER_MAX_PX;
    const size = HATCH_LODGE_TILE_PX * LODGE_SCALE + 2 * pad;
    dirtyRect = { x: x - pad, y: y - pad, width: size, height: size };
    return;
  }

  const anim = state.phase === 'lodge-idle' ? 'idle' : state.phase === 'shake' ? 'shake' : 'burst';
  const shake = state.phase === 'shake' ? hatchShakeOffset(state, Math.random) : { dx: 0, dy: 0 };
  const drawX = Math.round(x + shake.dx);
  const drawY = Math.round(y + shake.dy);
  drawFrame(ctx, lodgeSheet, anim, hatchFrameIndex, drawX, drawY, { mirror: false, rotationDeg: 0, scale: LODGE_SCALE });

  const tile = lodgeSheet.meta.tile * LODGE_SCALE;
  let pad = Math.ceil(tile / 2) + HATCH_SHAKE_JITTER_MAX_PX;

  if (state.phase === 'burst') {
    for (const offset of sparkOffsets(state)) {
      const sparkX = Math.round(drawX + offset.dx * LODGE_SCALE);
      const sparkY = Math.round(drawY + offset.dy * LODGE_SCALE);
      drawFrame(ctx, lodgeSheet, 'spark', hatchFrameIndex, sparkX, sparkY, { mirror: false, rotationDeg: 0, scale: LODGE_SCALE });
    }
    // Sparks radiate outward for the whole burst duration — pad the dirty
    // rect to the max travel distance so trailing sparks never smear.
    pad += HATCH_SPARK_SPEED_PX_S * HATCH_BURST_DURATION_S * LODGE_SCALE;
  }

  const size = tile + 2 * pad;
  dirtyRect = { x: drawX - pad, y: drawY - pad, width: size, height: size };
}

function draw(petDrawX: number, petDrawY: number): void {
  if (dirtyRect && !forceFullClear) {
    ctx.clearRect(dirtyRect.x, dirtyRect.y, dirtyRect.width, dirtyRect.height);
  } else {
    // Clear in logical coordinates: the context is scaled by DPR, so this
    // covers the entire physical canvas without using canvas.width/height.
    ctx.clearRect(0, 0, bounds().width, bounds().height);
  }
  // Reset the one-shot flag so subsequent frames return to the sprite-sized
  // damage-rect discipline.
  forceFullClear = false;
  if (hatchState) {
    drawHatch(hatchState);
    return;
  }
  if (!sheet) {
    dirtyRect = null;
    return;
  }

  const flashVisible = Boolean(evolutionState && isFlashVisible(evolutionState));
  let treeRect: DirtyRect | null = null;
  const drawTreeProp = (): void => {
    if (treeProp.stage === 0) return;
    const tSheet = treeSheets[treeProp.stage];
    if (!tSheet) return;
    drawFrame(ctx, tSheet, 'sway', frameIndex, treeProp.x, treeProp.y, {
      mirror: false,
      rotationDeg: 0,
      scale: PET_SCALE,
    });
    const treeTile = tSheet.meta.tile * PET_SCALE;
    treeRect = { x: treeProp.x - 4, y: treeProp.y - 4, width: treeTile + 8, height: treeTile + 8 };
  };

  // Draw tree behind the beaver on normal frames; defer until after the
  // `source-in` evolution flash so the composite op never wipes the tree.
  if (!flashVisible) {
    drawTreeProp();
  }

  // Talking mouth-movement sync (M5/P6): when a quip speech bubble is active
  // and the beaver is idling on a stage that ships a `speak` row, animate the
  // mouth row automatically.
  let anim = roamState.anim;
  if (
    quipState &&
    roamState.phase === 'idle' &&
    capabilities(stage).canSpeak &&
    sheet.meta.rows.some((row) => row.name === 'speak')
  ) {
    anim = 'speak';
  }
  const rowMeta = sheet.meta.rows.find((row) => row.name === anim);
  const rowFrames = rowMeta?.frames ?? 1;
  let drawFrameIndex = frameIndex;
  if (roamState.phase === 'toiletRoutine' && roamState.toiletRoutine) {
    const local = toiletRoutineFrameIndex(roamState.toiletRoutine, SPRITE_FPS, rowFrames);
    drawFrameIndex = roamState.toiletReverse ? rowFrames - 1 - local : local;
  } else if (roamState.phase === 'activity' && roamState.activityRoutine) {
    drawFrameIndex = activityRoutineFrameIndex(roamState.activityRoutine, SPRITE_FPS, rowFrames);
  }
  drawFrame(ctx, sheet, anim, drawFrameIndex, petDrawX, petDrawY, {
    mirror: roamState.facing === 'left',
    rotationDeg: roamState.rotation,
    scale: PET_SCALE,
  });
  // A tile rotated about its center sweeps sqrt(2)x its size; half-tile
  // padding on each side covers any rotation, plus shake jitter so the
  // dirty rect fully covers the jittered draw position too. Sized off the
  // drawn (scaled) tile, not the raw art tile.
  const tile = sheet.meta.tile * PET_SCALE;
  const pad = Math.ceil(tile / 2) + Math.max(EVOLUTION_SHAKE_JITTER_PX, ANGRY_SHAKE_JITTER_PX);
  // A row can be taller than the base tile (BL-19, e.g. adult
  // parachute-wind / exercise / toilet) — drawFrame anchors it bottom-first,
  // so the extra height extends upward past petDrawY. Compute the current
  // frame's actual drawn top/height so the dirty rect still covers it; square
  // frames (frameSh === meta.tile) reduce to the old petDrawY/tile values.
  const frameSh = frameRect(sheet.meta, anim, drawFrameIndex).sh;
  const frameTop = petDrawY - (frameSh - sheet.meta.tile) * PET_SCALE;
  const frameHeight = frameSh * PET_SCALE;
  if (flashVisible) {
    // White-silhouette blink: 'source-in' keeps the fill only where the
    // sprite we just drew was opaque, and clears everything else within
    // this call's affected region (which the dirty-rect discipline already
    // scopes to just-drawn pixels).
    ctx.save();
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(petDrawX - pad, frameTop - pad, tile + 2 * pad, frameHeight + 2 * pad);
    ctx.restore();
    drawTreeProp();
  }

  const nowDate = new Date();
  const isLeft = roamState.facing === 'left';
  const uprightBody = roamState.rotation === 0 && anim !== 'parachute-wind';
  const isReading = roamState.phase === 'activity' && roamState.activityRoutine?.kind === 'reading';
  const sleepDeprivedActive = isSleepDeprived(easterEggState, nowDate);
  const buildFridayActive = isBuildFridayCelebration(easterEggState, nowDate);

  // Body-anchored overlays use petDrawY (not frameTop) so 128px tall rows
  // (exercise/toilet-read) never push face/head accessories 32px into the sky.
  if (sleepDeprivedActive && anim !== 'sleep' && uprightBody) {
    drawSleepDeprivedOverlay(ctx, petDrawX, petDrawY, tile, easterEggState.effectTimeS, isLeft, stage);
  }
  if (isReading && uprightBody) {
    drawReadingOverlay(ctx, petDrawX, petDrawY, tile, easterEggState.effectTimeS, isLeft, stage);
  }
  if (buildFridayActive && uprightBody) {
    drawBuildFridayOverlay(ctx, petDrawX, petDrawY, tile, easterEggState.effectTimeS, isLeft, stage);
  }
  if (easterEggState.agentAttentionActive) {
    drawAttentionSignOverlay(ctx, petDrawX, petDrawY, tile, easterEggState.effectTimeS, stage);
  }

  if (isAngry(easterEggState)) {
    drawAngryOverlay(ctx, petDrawX, petDrawY, tile, easterEggState.effectTimeS, stage);
  } else if (anim === 'sleep' || (anim === 'idle' && (isNightOwlHour(nowDate) || sleepDeprivedActive))) {
    drawSleepZzzOverlay(ctx, petDrawX, petDrawY, tile, easterEggState.effectTimeS, stage);
  }

  const petWidth = tile + 2 * pad;
  const petHeight = frameHeight + 2 * pad;
  let unionedRect: DirtyRect = { x: petDrawX - pad, y: frameTop - pad, width: petWidth, height: petHeight };
  if (treeRect) {
    unionedRect = unionRect(unionedRect, treeRect);
  }

  if (quipState) {
    const layout = layoutBubble(quipState.text, petDrawX, frameTop, tile, bounds());
    drawBubble(ctx, layout);
    unionedRect = unionRect(unionedRect, bubbleDirtyRect(layout));
  }
  dirtyRect = unionedRect;
}

function frame(timestampMs: number): void {
  requestAnimationFrame(frame);

  // Self-healing DPR drift guard: when DPI changes without a corresponding
  // DIP-bounds change (e.g. primary monitor switch between two displays with
  // identical logical work areas), neither the main-process BOUNDS_CHANGED
  // guard (x/y/w/h only) nor the DOM resize event fires — leaving currentDpr
  // stale and the canvas blurry. A single float comparison per frame catches
  // this and re-sizes the backing store once.
  const liveDpr = window.devicePixelRatio || 1;
  if (liveDpr !== currentDpr) {
    currentDpr = liveDpr;
    applyDpr(canvas, ctx, logicalBounds.width, logicalBounds.height, currentDpr);
    needsDraw = true;
  }

  if (document.hidden) {
    // Fully skip: no movement, no frame advance, no draw. Reset the clock
    // baseline so the next visible frame doesn't see a huge stale dt.
    lastTimestampMs = null;
    return;
  }

  if (lastTimestampMs === null) {
    // After a document.hidden skip the overlay may have missed bounds or quip
    // changes; clear the whole canvas once so no stale pixels from the old
    // state survive.
    forceFullClear = true;
    lastTimestampMs = timestampMs;
  }
  const dtSeconds = Math.min((timestampMs - lastTimestampMs) / 1000, MAX_DT_S);
  lastTimestampMs = timestampMs;

  const input = consumeInput(inputQueue);
  const prev = roamState;
  const stageCaps = capabilities(stage);
  const timePool = activityPoolForTime(new Date());
  const allowedPool = stageCaps.canActivities
    ? timePool
    : stageCaps.canBasicActivities
      ? timePool.filter((kind) => isBasicActivity(kind))
      : [];
  // Roaming freezes locally during an evolution or hatch sequence — this
  // never touches the main-process pause state, so tray Pause stays a pure
  // user control (see evolution.ts).
  roamState = tick(
    roamState,
    dtSeconds,
    bounds(),
    paused || evolutionState !== null || hatchState !== null,
    Math.random,
    input,
    allowedPool,
  );
  // Manual "make the beaver work" trigger. Applied after tick and only when no
  // hatch/evolution owns the screen; forceWorking itself no-ops mid grab/glide.
  if (pendingForceWork) {
    pendingForceWork = false;
    if (evolutionState === null && hatchState === null) {
      roamState = forceWorking(roamState, bounds(), Math.random);
    }
  }
  // Manual Playground / Agent Hook animation trigger.
  let triggeredWatering = false;
  if (pendingAnimation !== null) {
    const requested = pendingAnimation;
    pendingAnimation = null;
    if (requested === 'party') {
      easterEggState = togglePartyModeOverride(easterEggState);
      forceFullClear = true;
      needsDraw = true;
    } else if (requested === 'sleepDeprived') {
      easterEggState = toggleSleepDeprivedOverride(easterEggState);
      forceFullClear = true;
      needsDraw = true;
    } else if (requested === 'attentionSign') {
      easterEggState = setAgentAttention(easterEggState, !easterEggState.agentAttentionActive);
      forceFullClear = true;
      needsDraw = true;
    } else if (evolutionState === null && hatchState === null) {
      if (requested === 'work') {
        roamState = forceWorking(roamState, bounds(), Math.random);
      } else if (requested === 'toilet') {
        roamState = forceToiletRoutine(roamState, bounds());
      } else {
        roamState = forceActivity(roamState, requested, bounds());
        if (requested === 'watering') {
          triggeredWatering = true;
        }
      }
    }
  }
  // Typing requires stage canType + `type` row on sheet (teen, older-teen, adult).
  if (
    roamState.phase === 'working' &&
    (!stageCaps.canType || (sheet !== null && !sheet.meta.rows.some((row) => row.name === 'type')))
  ) {
    roamState = { ...roamState, phase: 'idle', anim: 'idle', timer: 0, frameHold: false };
  }
  // Toilet gag is adult-only (needs toilet-read/flush/wave/shake-dry rows).
  if (roamState.phase === 'toiletRoutine') {
    const activeSheet = sheet;
    const hasRows =
      activeSheet !== null &&
      ['toilet-read', 'flush', 'wave', 'shake-dry'].every((name) =>
        activeSheet.meta.rows.some((row) => row.name === name),
      );
    if (!stageCaps.canToiletRoutine || !hasRows) {
      roamState = {
        ...roamState,
        phase: 'idle',
        anim: 'idle',
        timer: 0,
        frameHold: false,
        toiletRoutine: null,
        toiletReverse: false,
      };
    }
  }
  // Activities gate through stage capabilities (basic activities for
  // young-baby/teen/older-teen, full suite for adult) + sheet row presence.
  if (roamState.phase === 'activity' && roamState.activityRoutine) {
    const activeSheet = sheet;
    const kind = roamState.activityRoutine.kind;
    const needed = requiredRowsForActivity(kind);
    const hasRows =
      activeSheet !== null &&
      needed.every((name) => activeSheet.meta.rows.some((row) => row.name === name));
    const stageAllows = stageCaps.canActivities || (stageCaps.canBasicActivities && isBasicActivity(kind));
    if (!stageAllows || !hasRows) {
      roamState = {
        ...roamState,
        phase: 'idle',
        anim: 'idle',
        timer: 0,
        frameHold: false,
        activityRoutine: null,
      };
    }
  }

  // Growing Tree prop: entering (or explicitly re-triggering) the `watering`
  // activity plants or grows the tree (stage 1 -> 2 -> 3) beside the beaver.
  const enteredWatering =
    roamState.phase === 'activity' &&
    roamState.activityRoutine?.kind === 'watering' &&
    (triggeredWatering || prev.phase !== 'activity' || prev.activityRoutine?.kind !== 'watering');
  if (enteredWatering) {
    treeProp = waterTree(treeProp, roamState.x, roamState.facing, bounds());
    if (treeProp.stage !== 0) {
      ensureTreeSheetLoaded(treeProp.stage);
    }
    needsDraw = true;
  }
  const prevTreeStage = treeProp.stage;
  treeProp = tickTreeProp(treeProp, dtSeconds, paused || evolutionState !== null || hatchState !== null);
  if (prevTreeStage !== treeProp.stage) {
    forceFullClear = true;
    needsDraw = true;
  }
  window.__debugTree = treeProp;

  // Secret Angry Beaver Easter Egg: track BOTH rapid clicks AND repeated grabs.
  if (input.clicks > 0) {
    const clickRes = recordClickEvent(easterEggState, timestampMs / 1000, input.clicks);
    easterEggState = clickRes.state;
    if (clickRes.triggeredAngry) {
      window.beaverBuddy.notifyEasterEgg?.('angry');
      needsDraw = true;
    }
  }
  if (roamState.phase === 'grabbed' && prev.phase !== 'grabbed') {
    const result = recordGrabEvent(easterEggState, timestampMs / 1000);
    easterEggState = result.state;
    if (result.triggeredAngry) {
      window.beaverBuddy.notifyEasterEgg?.('angry');
      needsDraw = true;
    }
  }
  const wasAngry = isAngry(easterEggState);
  easterEggState = tickEasterEggs(easterEggState, dtSeconds, paused || hatchState !== null);
  const angryActive = isAngry(easterEggState);
  if (wasAngry && !angryActive) {
    forceFullClear = true;
    needsDraw = true;
  }

  window.__debugRoam = roamState;

  // Compute the pet's on-screen position once this frame and reuse it for
  // hit-testing, capture-mode decisions, and drawing. shakeOffset consumes
  // Math.random, so calling it twice per frame would desync the jitter
  // between the hit-test and the actual draw.
  const evoShake = evolutionState ? shakeOffset(evolutionState, Math.random) : { dx: 0, dy: 0 };
  const angryShake = angryActive ? angryShakeOffset(easterEggState, Math.random) : { dx: 0, dy: 0 };
  const drawX = Math.round(roamState.x + evoShake.dx + angryShake.dx);
  const drawY = Math.round(roamState.y + evoShake.dy + angryShake.dy);
  currentPetDrawX = drawX;
  currentPetDrawY = drawY;

  // Compare rounded positions: the sprite is drawn on whole pixels, so
  // sub-pixel movement between rAF ticks changes nothing on screen — this
  // caps movement-driven redraws at (speed px/s) per second instead of one
  // per display refresh.
  const moved =
    Math.round(roamState.x) !== Math.round(prev.x) ||
    Math.round(roamState.y) !== Math.round(prev.y) ||
    roamState.anim !== prev.anim ||
    roamState.rotation !== prev.rotation ||
    roamState.facing !== prev.facing;

  let frameAdvanced = false;
  if (!roamState.frameHold) {
    frameAccumulatorS += dtSeconds;
    const frameIntervalS = 1 / SPRITE_FPS;
    while (frameAccumulatorS >= frameIntervalS) {
      frameAccumulatorS -= frameIntervalS;
      frameIndex += 1;
      frameAdvanced = true;
    }
  }

  let evolutionActive = false;
  if (evolutionState) {
    evolutionState = tickEvolution(evolutionState, dtSeconds);
    evolutionActive = true; // flash blinking needs a redraw every frame
    if (evolutionState.phase === 'done') {
      const targetStage = evolutionState.targetStage;
      evolutionState = null;
      // No celebrate() — BL-11 dropped the react row from the ingested
      // sheets, so the sequence just ends on the new stage.
      setStage(targetStage);
    }
  }
  window.__debugPet = { level: petLevel, stage, evolving: evolutionState !== null };

  let hatchActive = false;
  if (hatchState) {
    hatchState = tickHatch(hatchState, dtSeconds, Math.random);
    hatchActive = true;
    // Lodge/burst/spark/baby-appear frames run on the same fps accumulator
    // as roam sprites (CLAUDE.md: one sprite-fps cadence, never conflated
    // with render Hz) — a separate index because it's a different sheet.
    hatchFrameAccumulatorS += dtSeconds;
    const hatchFrameIntervalS = 1 / SPRITE_FPS;
    while (hatchFrameAccumulatorS >= hatchFrameIntervalS) {
      hatchFrameAccumulatorS -= hatchFrameIntervalS;
      hatchFrameIndex += 1;
    }
    window.__debugHatch = { phase: hatchState.phase };
    if (hatchState.phase === 'done') {
      hatchState = null;
      // Hand off to the roam machine: y is already ground (set at
      // createRoamState init and untouched while frozen) — only x needs
      // repositioning to the hatch corner (same LODGE_SCALE-scaled margin
      // hatchPosition draws the lodge at, so there's no pop at the handoff).
      roamState = { ...roamState, x: HATCH_CORNER_MARGIN_PX * LODGE_SCALE, frameHold: false };
    }
  }

  let quipExpired = false;
  if (quipState && timestampMs >= quipState.showUntilMs) {
    quipState = null;
    // The bubble's outline may have drawn outside the pet's normal dirty
    // rect; clear the whole canvas once so the tail and any stray pixels are
    // gone.
    forceFullClear = true;
    quipExpired = true;
  }
  window.__debugQuip = quipState ? quipState.text : null;

  // Determine overlay input-capture mode from the post-tick state and the
  // cursor position captured in this frame's input. The parachute interaction
  // is active for stages with the required anim rows (baby + adult; see
  // stageHasInteraction); teen stays fully click-through.
  const desiredMode = determineCaptureMode(
    roamState,
    input.cursorX,
    input.cursorY,
    drawX,
    drawY,
    stageHasInteraction(stage),
  );
  if (desiredMode !== currentCaptureMode) {
    window.beaverBuddy.requestCaptureMode(desiredMode);
    currentCaptureMode = desiredMode;
  }

  // Steady overlays (Build Friday confetti, reading page flip, `!` sign, Zzz)
  // advance on the 8 Hz sprite clock (`frameAdvanced`) and freeze when paused
  // so the overlay never spins at 60-144Hz all day Friday. Only the short
  // angry shake jitter requests per-frame redraws while unpaused.
  const angryRedraw = angryActive && !paused;

  if (moved || frameAdvanced || needsDraw || evolutionActive || hatchActive || quipExpired || angryRedraw) {
    draw(drawX, drawY);
    needsDraw = false;
  }
}

loadCurrentSheet();
requestAnimationFrame(frame);
