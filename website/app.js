// Beaver Buddy interactive product website (zero dependencies, works both over
// HTTP and directly via file:// thanks to classic defer script + inline sprite
// metadata fallback).
(() => {
  'use strict';

  const SPRITE_FPS = 8;
const CANVAS_W = 560;
const CANVAS_H = 260;
const GROUND_Y = 148;
const PET_SCALE = 1;

// Fallback sprite metadata matching assets/sprites/*.json so opening
// website/index.html directly from file:// works even if fetch() is blocked.
const FALLBACK_META = {
  baby: {
    tile: 96,
    fps: 8,
    rows: [
      { name: 'idle', frames: 1 },
      { name: 'walk', frames: 2 },
      { name: 'struggle', frames: 8 },
      { name: 'parachute-wind', frames: 8 },
      { name: 'land', frames: 8 },
    ],
  },
  'young-baby': {
    tile: 96,
    fps: 8,
    rows: [
      { name: 'idle', frames: 1 },
      { name: 'walk', frames: 2 },
    ],
  },
  teen: {
    tile: 96,
    fps: 8,
    rows: [
      { name: 'idle', frames: 1 },
      { name: 'walk', frames: 2 },
    ],
  },
  'older-teen': {
    tile: 96,
    fps: 8,
    rows: [
      { name: 'idle', frames: 1 },
      { name: 'walk', frames: 2 },
    ],
  },
  adult: {
    tile: 96,
    fps: 8,
    rows: [
      { name: 'idle', frames: 1 },
      { name: 'walk', frames: 2 },
      { name: 'struggle', frames: 8 },
      { name: 'parachute-wind', frames: 8, height: 128 },
      { name: 'land', frames: 8 },
      { name: 'type', frames: 8 },
      { name: 'watering', frames: 8 },
      { name: 'drink', frames: 8 },
      { name: 'sleep', frames: 8 },
      { name: 'stretch', frames: 8 },
      { name: 'speak', frames: 8 },
      { name: 'throw-stick', frames: 8 },
      { name: 'collect-sticks', frames: 8 },
      { name: 'exercise', frames: 8, height: 128 },
      { name: 'brainrot', frames: 8 },
      { name: 'wave', frames: 8 },
      { name: 'flush', frames: 8 },
      { name: 'toilet', frames: 8, height: 128 },
      { name: 'toilet-read', frames: 8, height: 128 },
      { name: 'shake-dry', frames: 8 },
    ],
  },
  tree: {
    tile: 96,
    fps: 8,
    rows: [{ name: 'sway', frames: 12 }],
  },
};

const QUIPS = {
  roam: [
    'dam looks sturdy today.',
    'zero telemetry. just vibes.',
    'you code, i hold down the desktop.',
  ],
  type: [
    'agent is cooking. i got the laptop out too.',
    'context window go brrr.',
  ],
  drink: [
    'iced matcha break. respect.',
    'hydrating between deploys.',
  ],
  sleep: [
    'quick power nap. wake me at level 32.',
    'even beavers log off eventually.',
  ],
  exercise: [
    'lifting heavy prompts today.',
    'never skip dam day.',
  ],
  stickPlay: [
    'collecting sticks for the next release.',
    'wood you look at that form.',
  ],
  watering: [
    'growing a tree right on your taskbar.',
    'sapling leveled up. dam.',
  ],
  brainrot: [
    'five minutes of scrolling. tops.',
    'doomscrolling while tests run.',
  ],
  toilet: [
    'reading the morning changelog.',
    'whoa. big wave incoming.',
  ],
  parachute: [
    'wheee. smooth landing.',
    'triple-click me anytime.',
  ],
  wave: [
    'psst. your coding agent needs you.',
    'happy build friday. what are we shipping.',
  ],
  angry: [
    'hey. stop dropping me from the sky.',
    'hands off the fur. dam.',
    'not a stress ball. respectfully.',
  ],
};

function frameRect(meta, animName, frameIdx) {
  const rowIndex = meta.rows.findIndex((r) => r.name === animName);
  const idx = rowIndex >= 0 ? rowIndex : 0;
  const row = meta.rows[idx];
  const frame = ((frameIdx % row.frames) + row.frames) % row.frames;
  let sy = 0;
  for (let i = 0; i < idx; i += 1) {
    sy += meta.rows[i].height ?? meta.tile;
  }
  return { sx: frame * meta.tile, sy, sw: meta.tile, sh: row.height ?? meta.tile };
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`failed to load ${src}`));
    img.src = src;
  });
}

async function loadMeta(url, fallback) {
  try {
    const res = await fetch(url);
    if (res.ok) return await res.json();
  } catch {
    // Expected when opened directly over file://
  }
  return fallback;
}

// --- Canvas Playground State ---
const canvas = document.getElementById('beaverCanvas');
const ctx = canvas.getContext('2d');
const speechEl = document.getElementById('stageSpeech');
const statusTextEl = document.getElementById('stageStatusText');
const partyBannerEl = document.getElementById('partyBanner');

const sheets = {};
const treeSheets = {};

let currentStage = 'adult';
let currentMode = 'roam';
let x = 220;
let y = GROUND_Y;
let targetX = 360;
let facing = 'right';
let frameIndex = 0;
let frameAcc = 0;
let modeTimer = 0;
let treeStage = 0;
let treeX = 330;

// Grab / parachute + Angry Beaver easter egg state
let clickCount = 0;
let clickWindow = 0;
let grabbed = false;
let gliding = false;
let landingTimer = 0;
let glideBaseX = 220;
let glideT = 0;
let recentGrabs = [];
let angryTimer = 0;

// Secret Build Friday Party Mode (Konami code or 5 clicks on brand icon)
let partyMode = false;
const confetti = [];

let speechTimeout = null;
function showSpeech(poolKey) {
  const pool = QUIPS[poolKey] || QUIPS.roam;
  const line = pool[Math.floor(Math.random() * pool.length)];
  speechEl.textContent = line;
  speechEl.hidden = false;
  clearTimeout(speechTimeout);
  speechTimeout = setTimeout(() => {
    speechEl.hidden = true;
  }, 4200);
}

function stageSupportsRow(stage, rowName) {
  const sheet = sheets[stage];
  const meta = sheet ? sheet.meta : FALLBACK_META[stage];
  return Boolean(meta && meta.rows.some((r) => r.name === rowName));
}

function updateButtons() {
  for (const btn of document.querySelectorAll('#stageButtons .chip')) {
    btn.classList.toggle('active', btn.dataset.stage === currentStage);
  }
  for (const btn of document.querySelectorAll('#animButtons .chip')) {
    const anim = btn.dataset.anim;
    btn.classList.toggle('active', anim === currentMode);
    if (anim === 'roam') {
      btn.disabled = false;
    } else if (anim === 'parachute') {
      btn.disabled = !stageSupportsRow(currentStage, 'parachute-wind');
    } else if (anim === 'toilet') {
      btn.disabled = !stageSupportsRow(currentStage, 'toilet-read');
    } else if (anim === 'stickPlay') {
      btn.disabled = !stageSupportsRow(currentStage, 'throw-stick');
    } else {
      btn.disabled = !stageSupportsRow(currentStage, anim);
    }
  }
  const niceStage = currentStage.replace('-', ' ');
  statusTextEl.textContent = `Live Canvas2D Preview · ${niceStage.charAt(0).toUpperCase() + niceStage.slice(1)} Beaver`;
}

async function ensureStageLoaded(stage) {
  if (sheets[stage]) return sheets[stage];
  const [image, meta] = await Promise.all([
    loadImage(`assets/sprites/beaver-${stage}.png`),
    loadMeta(`assets/sprites/beaver-${stage}.json`, FALLBACK_META[stage]),
  ]);
  sheets[stage] = { image, meta };
  return sheets[stage];
}

async function ensureTreeLoaded(stageNum) {
  if (treeSheets[stageNum]) return treeSheets[stageNum];
  const [image, meta] = await Promise.all([
    loadImage(`assets/sprites/tree-stage-${stageNum}.png`),
    loadMeta(`assets/sprites/tree-stage-${stageNum}.json`, FALLBACK_META.tree),
  ]);
  treeSheets[stageNum] = { image, meta };
  return treeSheets[stageNum];
}

function triggerMode(mode) {
  grabbed = false;
  gliding = false;
  landingTimer = 0;
  y = GROUND_Y;
  currentMode = mode;
  modeTimer = 0;

  if (mode === 'parachute') {
    gliding = true;
    y = 20;
    glideBaseX = Math.max(40, Math.min(CANVAS_W - 140, x));
    glideT = 0;
  } else if (mode === 'watering') {
    treeStage = treeStage < 3 ? treeStage + 1 : 1;
    treeX = x + 96 < CANVAS_W - 100 ? x + 84 : x - 84;
    void ensureTreeLoaded(treeStage);
  }

  updateButtons();
  showSpeech(mode);
}

// Stage + Animation button wiring
document.querySelectorAll('#stageButtons .chip').forEach((btn) => {
  btn.addEventListener('click', async () => {
    currentStage = btn.dataset.stage;
    await ensureStageLoaded(currentStage);
    if (currentMode !== 'roam' && btn.dataset.stage !== 'adult') {
      currentMode = 'roam';
      gliding = false;
      grabbed = false;
      y = GROUND_Y;
    }
    updateButtons();
    showSpeech('roam');
  });
});

document.querySelectorAll('#animButtons .chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (btn.disabled) return;
    triggerMode(btn.dataset.anim);
  });
});

// Canvas pointer interactions (triple-click grab + parachute + angry easter egg)
function canvasCoords(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    cx: ((event.clientX - rect.left) / rect.width) * CANVAS_W,
    cy: ((event.clientY - rect.top) / rect.height) * CANVAS_H,
  };
}

canvas.addEventListener('mousemove', (event) => {
  if (!grabbed) return;
  const { cx, cy } = canvasCoords(event);
  x = Math.max(0, Math.min(CANVAS_W - 96, cx - 48));
  y = Math.max(0, Math.min(GROUND_Y, cy - 48));
});

canvas.addEventListener('click', (event) => {
  if (grabbed) {
    grabbed = false;
    gliding = true;
    glideBaseX = x;
    glideT = 0;
    showSpeech('parachute');
    return;
  }

  const { cx, cy } = canvasCoords(event);
  const hit = cx >= x && cx <= x + 96 && cy >= y - 20 && cy <= y + 96;
  if (!hit) return;

  if (!stageSupportsRow(currentStage, 'struggle')) {
    showSpeech('roam');
    return;
  }

  if (clickCount === 0) clickWindow = 4;
  clickCount += 1;
  if (clickCount >= 3) {
    clickCount = 0;
    clickWindow = 0;
    grabbed = true;
    gliding = false;
    const now = performance.now() / 1000;
    recentGrabs = [...recentGrabs.filter((t) => now - t < 25), now];
    if (recentGrabs.length >= 3) {
      recentGrabs = [];
      angryTimer = 3.5;
      showSpeech('angry');
    }
  }
});

// Draw helpers
function drawSprite(sheet, animName, fIdx, drawX, drawY, mirror, rotDeg) {
  const { sx, sy, sw, sh } = frameRect(sheet.meta, animName, fIdx);
  const destW = sw * PET_SCALE;
  const destH = sh * PET_SCALE;
  const cx = drawX + (sheet.meta.tile * PET_SCALE) / 2;
  const cy = drawY + sheet.meta.tile * PET_SCALE - destH / 2;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(cx, cy);
  if (rotDeg) {
    ctx.rotate((rotDeg * Math.PI) / 180);
  } else if (mirror) {
    ctx.scale(-1, 1);
  }
  ctx.drawImage(sheet.image, sx, sy, sw, sh, -destW / 2, -destH / 2, destW, destH);
  ctx.restore();
}

function drawGroundDecor() {
  // Subtle pixel desktop taskbar line & stars
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(0, GROUND_Y + 94, CANVAS_W, 2);
  const stars = [
    [42, 34],
    [138, 22],
    [290, 40],
    [432, 26],
    [510, 48],
  ];
  ctx.fillStyle = 'rgba(147, 197, 253, 0.45)';
  for (const [sx, sy] of stars) {
    ctx.fillRect(sx, sy, 2, 2);
  }
}

function drawAngryMark(px, py, t) {
  const pulse = Math.floor(t * 6) % 2;
  const cx = Math.round(px + 74);
  const cy = Math.round(py + 6 - pulse * 2);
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
}

function resolveCurrentAnim() {
  if (grabbed) return { anim: 'struggle', reverse: false, rot: 0 };
  if (gliding) return { anim: 'parachute-wind', reverse: false, rot: Math.sin(glideT * 2.1) * 10 };
  if (landingTimer > 0) return { anim: 'land', reverse: false, rot: 0 };

  if (currentMode === 'roam') {
    const moving = Math.abs(targetX - x) > 2;
    return { anim: moving ? 'walk' : 'idle', reverse: false, rot: 0 };
  }
  if (currentMode === 'sleep') {
    return { anim: modeTimer < 4 ? 'sleep' : 'stretch', reverse: false, rot: 0 };
  }
  if (currentMode === 'stickPlay') {
    return { anim: modeTimer < 1.2 ? 'throw-stick' : 'collect-sticks', reverse: false, rot: 0 };
  }
  if (currentMode === 'toilet') {
    const step = Math.floor(modeTimer) % 5;
    if (step === 0) return { anim: 'toilet-read', reverse: false, rot: 0 };
    if (step === 1) return { anim: 'flush', reverse: false, rot: 0 };
    if (step === 2) return { anim: 'wave', reverse: false, rot: 0 };
    if (step === 3) return { anim: 'wave', reverse: true, rot: 0 };
    return { anim: 'shake-dry', reverse: false, rot: 0 };
  }
  return { anim: currentMode, reverse: false, rot: 0 };
}

let lastTime = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min((now - lastTime) / 1000, 0.1);
  lastTime = now;

  if (clickWindow > 0) {
    clickWindow -= dt;
    if (clickWindow <= 0) clickCount = 0;
  }
  if (angryTimer > 0) {
    angryTimer = Math.max(0, angryTimer - dt);
  }

  frameAcc += dt;
  while (frameAcc >= 1 / SPRITE_FPS) {
    frameAcc -= 1 / SPRITE_FPS;
    frameIndex += 1;
  }

  modeTimer += dt;
  if (currentMode === 'sleep' && modeTimer >= 6) modeTimer = 0;
  if (currentMode === 'stickPlay' && modeTimer >= 4) modeTimer = 0;

  if (gliding) {
    glideT += dt;
    y += 85 * dt;
    x = Math.max(10, Math.min(CANVAS_W - 106, glideBaseX + Math.sin(glideT * 2.1) * 32));
    if (y >= GROUND_Y) {
      y = GROUND_Y;
      gliding = false;
      landingTimer = 0.9;
    }
  } else if (landingTimer > 0) {
    landingTimer -= dt;
    if (landingTimer <= 0 && currentMode === 'parachute') {
      currentMode = 'roam';
      updateButtons();
    }
  } else if (!grabbed && currentMode === 'roam') {
    const diff = targetX - x;
    if (Math.abs(diff) > 2) {
      facing = diff > 0 ? 'right' : 'left';
      x += Math.sign(diff) * Math.min(Math.abs(diff), 42 * dt);
    } else if (modeTimer > 2.4) {
      modeTimer = 0;
      targetX = 36 + Math.random() * (CANVAS_W - 168);
    }
  }

  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  drawGroundDecor();

  if (treeStage > 0 && treeSheets[treeStage]) {
    drawSprite(treeSheets[treeStage], 'sway', frameIndex, treeX, GROUND_Y, false, 0);
  }

  const sheet = sheets[currentStage];
  if (sheet) {
    const resolved = resolveCurrentAnim();
    const row = sheet.meta.rows.find((r) => r.name === resolved.anim);
    const totalFrames = row ? row.frames : 1;
    const fIdx = resolved.reverse ? totalFrames - 1 - (frameIndex % totalFrames) : frameIndex;
    const jitterX = angryTimer > 0 ? Math.round((Math.random() * 2 - 1) * 2) : 0;
    const jitterY = angryTimer > 0 ? Math.round((Math.random() * 2 - 1) * 2) : 0;
    drawSprite(sheet, resolved.anim, fIdx, Math.round(x + jitterX), Math.round(y + jitterY), facing === 'left', resolved.rot);
    if (angryTimer > 0) {
      drawAngryMark(x, y, now / 1000);
    }
  }

  if (partyMode) {
    for (const p of confetti) {
      p.y += p.vy * dt;
      if (p.y > CANVAS_H) {
        p.y = -6;
        p.x = Math.random() * CANVAS_W;
      }
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 4, 4);
    }
  }
}

// --- XP Curve Simulator (exact quadratic calibration from src/main/xp/curve.ts) ---
const TOTAL_XP = 120000;
const ANCHOR_DENOM = 32;
const LEVEL_XP_THRESHOLDS = [
  0, 469, 1055, 1875, 2930, 4219, 5742, 7500, 9492, 11719, 14180, 16875,
  19805, 22969, 26367, 30000, 33867, 37969, 42305, 46875, 51680, 56719,
  61992, 67500, 73242, 79219, 85430, 91875, 98555, 105469, 112617, 120000,
];

function xpForLevel(level) {
  const l = Math.max(1, level);
  if (l <= 1) return 0;
  if (l <= 32) return LEVEL_XP_THRESHOLDS[l - 1];
  return Math.round((TOTAL_XP * l * l) / (ANCHOR_DENOM * ANCHOR_DENOM));
}

function levelForXp(xp) {
  const clamped = Math.max(0, xp);
  for (let i = 1; i < LEVEL_XP_THRESHOLDS.length; i += 1) {
    if (clamped < LEVEL_XP_THRESHOLDS[i]) return i;
  }
  if (clamped <= LEVEL_XP_THRESHOLDS[31]) return 32;
  let lvl = Math.max(32, Math.floor(Math.sqrt(clamped / TOTAL_XP) * ANCHOR_DENOM));
  while (xpForLevel(lvl + 1) <= clamped) {
    lvl += 1;
  }
  return lvl;
}

function stageForLevel(level) {
  if (level <= 4) return 'baby';
  if (level <= 8) return 'young-baby';
  if (level <= 16) return 'teen';
  if (level <= 24) return 'older-teen';
  return 'adult';
}

const xpSlider = document.getElementById('xpSlider');
const simLevelEl = document.getElementById('simLevel');
const simStageEl = document.getElementById('simStage');
const simXpEl = document.getElementById('simXp');
const simUnlockNoteEl = document.getElementById('simUnlockNote');

const STAGE_LABELS = {
  baby: ['Baby Beaver', 'Hatches from lodge · grab & parachute enabled'],
  'young-baby': ['Young Baby Beaver', 'Roam pace boosted to 0.85x'],
  teen: ['Teenager Beaver', 'Teen Era achievement unlocked'],
  'older-teen': ['Older Teen Beaver', 'Fast 1.15x desktop explorer'],
  adult: ['Adult Beaver', 'Full 20-row animation suite + Growing Tree'],
};

function updateXpSim() {
  const xp = Number(xpSlider.value);
  const lvl = levelForXp(xp);
  const stg = stageForLevel(lvl);
  simLevelEl.textContent = `Lv ${lvl}`;
  simStageEl.textContent = STAGE_LABELS[stg][0];
  simXpEl.textContent = `${xp.toLocaleString('en-US')} XP`;
  simUnlockNoteEl.textContent = STAGE_LABELS[stg][1];

  for (const el of document.querySelectorAll('.stage-step')) {
    el.classList.toggle('active', el.dataset.step === stg);
  }
}

xpSlider.addEventListener('input', updateXpSim);
updateXpSim();

// --- OS Detection for Download Highlights ---
function highlightDetectedOs() {
  const ua = navigator.userAgent || '';
  const winCard = document.getElementById('cardWindows');
  const macCard = document.getElementById('cardMac');
  const heroBtn = document.getElementById('heroPrimaryDownload');
  const hintEl = document.getElementById('osDetectedHint');

  if (/Mac/i.test(ua)) {
    macCard.classList.add('recommended');
    heroBtn.textContent = 'Download for macOS';
    hintEl.textContent = 'Detected macOS — native Apple Silicon & Intel (.dmg) installers available.';
  } else if (/Win/i.test(ua)) {
    winCard.classList.add('recommended');
    heroBtn.textContent = 'Download for Windows';
    hintEl.textContent = 'Detected Windows — NSIS installer and portable .exe available.';
  }
}
highlightDetectedOs();

// --- Copy CLI Snippet ---
const copyBtn = document.getElementById('copyCliBtn');
copyBtn.addEventListener('click', async () => {
  const text = document.getElementById('cliSnippet').textContent;
  try {
    await navigator.clipboard.writeText(text);
    copyBtn.textContent = 'Copied';
    setTimeout(() => {
      copyBtn.textContent = 'Copy';
    }, 1800);
  } catch {
    copyBtn.textContent = 'Select & Copy';
  }
});

// --- Secret Website Easter Egg: Konami Code or 5x brand click ---
function activatePartyMode() {
  if (partyMode) return;
  partyMode = true;
  partyBannerEl.hidden = false;
  const palette = ['#38bdf8', '#34d399', '#fbbf24', '#f472b6', '#a78bfa'];
  for (let i = 0; i < 42; i += 1) {
    confetti.push({
      x: Math.random() * CANVAS_W,
      y: Math.random() * CANVAS_H,
      vy: 35 + Math.random() * 55,
      color: palette[i % palette.length],
    });
  }
  showSpeech('wave');
}

const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
let konamiPos = 0;
window.addEventListener('keydown', (e) => {
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (key === KONAMI[konamiPos]) {
    konamiPos += 1;
    if (konamiPos === KONAMI.length) {
      konamiPos = 0;
      activatePartyMode();
    }
  } else {
    konamiPos = key === KONAMI[0] ? 1 : 0;
  }
});

let brandClicks = 0;
document.getElementById('secretLodgeTrigger').addEventListener('click', (e) => {
  brandClicks += 1;
  if (brandClicks >= 5) {
    e.preventDefault();
    brandClicks = 0;
    activatePartyMode();
  }
});

// Boot the interactive playground
ensureStageLoaded('adult')
  .then(() => {
    updateButtons();
    showSpeech('roam');
    requestAnimationFrame(loop);
  })
  .catch((err) => {
    console.error(err);
    statusTextEl.textContent = 'Run npm run website:sync to bundle sprite sheets';
  });
})();
