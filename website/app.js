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
        { name: 'struggle', frames: 8 },
        { name: 'parachute-wind', frames: 8, height: 128 },
        { name: 'land', frames: 8 },
        { name: 'wave', frames: 8 },
        { name: 'sleep', frames: 8 },
        { name: 'stretch', frames: 8 },
      ],
    },
    teen: {
      tile: 96,
      fps: 8,
      rows: [
        { name: 'idle', frames: 1 },
        { name: 'walk', frames: 2 },
        { name: 'struggle', frames: 8 },
        { name: 'parachute-wind', frames: 8, height: 128 },
        { name: 'land', frames: 8 },
        { name: 'wave', frames: 8 },
        { name: 'sleep', frames: 8 },
        { name: 'stretch', frames: 8 },
        { name: 'type', frames: 8 },
      ],
    },
    'older-teen': {
      tile: 96,
      fps: 8,
      rows: [
        { name: 'idle', frames: 1 },
        { name: 'walk', frames: 2 },
        { name: 'struggle', frames: 8 },
        { name: 'parachute-wind', frames: 8, height: 128 },
        { name: 'land', frames: 8 },
        { name: 'wave', frames: 8 },
        { name: 'sleep', frames: 8 },
        { name: 'stretch', frames: 8 },
        { name: 'type', frames: 8 },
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
    stretch: [
      'big yoga stretch. spine aligned.',
      'posture check. dam straight.',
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
    speak: [
      'standup update: dam is 100 percent operational.',
      'talking through the architecture. crisp.',
    ],
    'shake-dry': [
      'splash recovery complete. fur fluffy again.',
      'shook it off. back to shipping.',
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
    reading: [
      'glasses on. reading the docs like a civilized beaver.',
      'quiet page turn. zero bugs in this chapter.',
    ],
    sleepDeprived: [
      'late night build? eye bags unlocked.',
      'past 2am. ship it and get some sleep.',
    ],
    attention: [
      'psst. terminal is waiting on your approval.',
      'hey. coding agent needs your call.',
    ],
    angry: [
      'hey. stop poking and dropping me from the sky.',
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

  // Grab / parachute + Angry Beaver + Secret Easter Egg Overlay states
  let clickCount = 0;
  let clickWindow = 0;
  let rapidClicks = [];
  let grabbed = false;
  let gliding = false;
  let landingTimer = 0;
  let glideBaseX = 220;
  let glideT = 0;
  let recentGrabs = [];
  let angryTimer = 0;

  let readingEgg = false;
  let sleepDeprivedEgg = false;
  let attentionEgg = false;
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
    for (const btn of document.querySelectorAll('#eggButtons .chip')) {
      const egg = btn.dataset.egg;
      const on =
        (egg === 'reading' && readingEgg) ||
        (egg === 'sleepDeprived' && sleepDeprivedEgg) ||
        (egg === 'party' && partyMode) ||
        (egg === 'attention' && attentionEgg) ||
        (egg === 'angry' && angryTimer > 0);
      btn.classList.toggle('active', on);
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

  // Stage + Animation + Easter Egg button wiring
  document.querySelectorAll('#stageButtons .chip').forEach((btn) => {
    btn.addEventListener('click', async () => {
      currentStage = btn.dataset.stage;
      await ensureStageLoaded(currentStage);
      if (currentMode !== 'roam') {
        const supported =
          currentMode === 'parachute'
            ? stageSupportsRow(currentStage, 'parachute-wind')
            : currentMode === 'toilet'
              ? stageSupportsRow(currentStage, 'toilet-read')
              : currentMode === 'stickPlay'
                ? stageSupportsRow(currentStage, 'throw-stick')
                : stageSupportsRow(currentStage, currentMode);
        if (!supported) {
          currentMode = 'roam';
          gliding = false;
          grabbed = false;
          y = GROUND_Y;
        }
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

  function ensureConfetti() {
    if (confetti.length > 0) return;
    const palette = ['#38bdf8', '#34d399', '#fbbf24', '#f472b6', '#a78bfa'];
    for (let i = 0; i < 42; i += 1) {
      confetti.push({
        x: Math.random() * CANVAS_W,
        y: Math.random() * CANVAS_H,
        vy: 35 + Math.random() * 55,
        color: palette[i % palette.length],
      });
    }
  }

  function activatePartyMode(forceOn) {
    partyMode = typeof forceOn === 'boolean' ? forceOn : !partyMode;
    partyBannerEl.hidden = !partyMode;
    if (partyMode) {
      ensureConfetti();
      showSpeech('wave');
    }
    updateButtons();
  }

  document.querySelectorAll('#eggButtons .chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const egg = btn.dataset.egg;
      if (egg === 'reading') {
        readingEgg = !readingEgg;
        if (readingEgg) {
          currentMode = 'roam';
          targetX = x;
          showSpeech('reading');
        }
      } else if (egg === 'sleepDeprived') {
        sleepDeprivedEgg = !sleepDeprivedEgg;
        if (sleepDeprivedEgg) showSpeech('sleepDeprived');
      } else if (egg === 'party') {
        activatePartyMode();
        return;
      } else if (egg === 'attention') {
        attentionEgg = !attentionEgg;
        if (attentionEgg) {
          if (stageSupportsRow(currentStage, 'wave')) currentMode = 'wave';
          showSpeech('attention');
        }
      } else if (egg === 'angry') {
        angryTimer = 3.5;
        showSpeech('angry');
      }
      updateButtons();
    });
  });

  // Canvas pointer interactions (triple-click grab + parachute + rapid-click angry easter egg)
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

    const now = performance.now() / 1000;
    rapidClicks = [...rapidClicks.filter((t) => now - t < 6), now];
    if (rapidClicks.length >= 6) {
      rapidClicks = [];
      angryTimer = 3.5;
      showSpeech('angry');
      updateButtons();
    }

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
      recentGrabs = [...recentGrabs.filter((t) => now - t < 25), now];
      if (recentGrabs.length >= 3) {
        recentGrabs = [];
        angryTimer = 3.5;
        showSpeech('angry');
        updateButtons();
      }
    }
  });

  // Draw helpers
  function drawSprite(targetCtx, sheet, animName, fIdx, drawX, drawY, mirror, rotDeg, scale = PET_SCALE) {
    const { sx, sy, sw, sh } = frameRect(sheet.meta, animName, fIdx);
    const destW = sw * scale;
    const destH = sh * scale;
    const cx = drawX + (sheet.meta.tile * scale) / 2;
    const cy = drawY + sheet.meta.tile * scale - destH / 2;

    targetCtx.save();
    targetCtx.imageSmoothingEnabled = false;
    targetCtx.translate(cx, cy);
    if (rotDeg) {
      targetCtx.rotate((rotDeg * Math.PI) / 180);
    } else if (mirror) {
      targetCtx.scale(-1, 1);
    }
    targetCtx.drawImage(sheet.image, sx, sy, sw, sh, -destW / 2, -destH / 2, destW, destH);
    targetCtx.restore();
  }

  function drawGroundDecor() {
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

  // Calibrated native-96px-tile anchors matching src/renderer/easter-eggs.ts
  const STAGE_OVERLAY_ANCHORS = {
    baby: { leftEyeX: 40, rightEyeX: 56, eyeY: 54, eyeW: 7, eyeH: 6, hatCx: 52, hatBaseY: 40, bookY: 70, headTopY: 36 },
    'young-baby': { leftEyeX: 52, rightEyeX: 66, eyeY: 33, eyeW: 6, eyeH: 5, hatCx: 57, hatBaseY: 23, bookY: 56, headTopY: 20 },
    teen: { leftEyeX: 51, rightEyeX: 67, eyeY: 21, eyeW: 7, eyeH: 6, hatCx: 57, hatBaseY: 8, bookY: 54, headTopY: 4 },
    'older-teen': { leftEyeX: 54, rightEyeX: 70, eyeY: 17, eyeW: 6, eyeH: 5, hatCx: 60, hatBaseY: 6, bookY: 54, headTopY: 2 },
    adult: { leftEyeX: 52, rightEyeX: 69, eyeY: 19, eyeW: 7, eyeH: 6, hatCx: 59, hatBaseY: 5, bookY: 54, headTopY: 0 },
  };

  function getStageAnchor(stage) {
    return STAGE_OVERLAY_ANCHORS[stage] || STAGE_OVERLAY_ANCHORS.adult;
  }

  function mirrorCoord(tileSize, x, width, isLeft) {
    return isLeft ? tileSize - x - width : x;
  }

  function drawAngryMark(px, py, t, stage) {
    const a = getStageAnchor(stage);
    const pulse = Math.floor(t * 6) % 2;
    const cx = Math.round(px + 78);
    const cy = Math.round(py + Math.max(4, a.headTopY - 2) - pulse * 2);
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

  function drawSleepDeprivedBags(px, py, t, isLeft, stage) {
    const a = getStageAnchor(stage);
    const leftEyeX = Math.round(px + mirrorCoord(96, a.leftEyeX, a.eyeW, isLeft));
    const rightEyeX = Math.round(px + mirrorCoord(96, a.rightEyeX, a.eyeW, isLeft));
    const eyeY = Math.round(py + a.eyeY);
    ctx.fillStyle = '#3b2c4a';
    ctx.fillRect(leftEyeX, eyeY + a.eyeH, a.eyeW, 3);
    ctx.fillRect(rightEyeX, eyeY + a.eyeH, a.eyeW, 3);
    ctx.fillStyle = '#5c4670';
    ctx.fillRect(leftEyeX + 1, eyeY + a.eyeH + 1, a.eyeW - 2, 2);
    ctx.fillRect(rightEyeX + 1, eyeY + a.eyeH + 1, a.eyeW - 2, 2);
    ctx.fillStyle = '#2b1714';
    ctx.fillRect(leftEyeX, eyeY, a.eyeW, 2);
    ctx.fillRect(rightEyeX, eyeY, a.eyeW, 2);
    // Floating tired zZ
    const phase = (t * 0.7) % 1;
    ctx.font = 'bold 11px monospace';
    ctx.fillStyle = '#93c5fd';
    ctx.fillText('z', Math.round(px + 76), Math.round(py + a.headTopY + 8 - phase * 12));
  }

  function drawReadingGlassesBook(px, py, t, isLeft, stage) {
    const a = getStageAnchor(stage);
    const frameW = a.eyeW + 4;
    const frameH = a.eyeH + 3;
    const lx = Math.round(px + mirrorCoord(96, a.leftEyeX - 2, frameW, isLeft));
    const rx = Math.round(px + mirrorCoord(96, a.rightEyeX - 2, frameW, isLeft));
    const leftFrame = Math.min(lx, rx);
    const rightFrame = Math.max(lx, rx);
    const bridgeX = leftFrame + frameW;
    const bridgeW = Math.max(1, rightFrame - bridgeX);
    const gy = Math.round(py + a.eyeY - 1);
    ctx.fillStyle = '#1f1410';
    ctx.fillRect(leftFrame, gy, frameW, frameH);
    ctx.fillRect(rightFrame, gy, frameW, frameH);
    ctx.fillRect(bridgeX, gy + Math.floor(frameH / 2) - 1, bridgeW, 2);
    ctx.fillStyle = 'rgba(186, 230, 253, 0.75)';
    ctx.fillRect(leftFrame + 2, gy + 2, frameW - 4, frameH - 4);
    ctx.fillRect(rightFrame + 2, gy + 2, frameW - 4, frameH - 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(leftFrame + 2, gy + 2, 2, 1);
    ctx.fillRect(rightFrame + 2, gy + 2, 2, 1);

    const bx = Math.round(px + mirrorCoord(96, 54, 32, isLeft));
    const by = Math.round(py + a.bookY);
    ctx.fillStyle = '#2b1714';
    ctx.fillRect(bx - 1, by - 1, 34, 22);
    ctx.fillStyle = '#9a3412';
    ctx.fillRect(bx, by + 1, 32, 19);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(bx + 2, by + 1, 13, 16);
    ctx.fillRect(bx + 17, by + 1, 13, 16);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(bx + 15, by + 1, 2, 17);
    ctx.fillStyle = '#64748b';
    for (let r = 0; r < 4; r += 1) {
      ctx.fillRect(bx + 4, by + 4 + r * 3, 9, 1);
      ctx.fillRect(bx + 19, by + 4 + r * 3, 9, 1);
    }
    if (Math.floor(t * 2) % 4 === 2) {
      ctx.fillStyle = '#fffbeb';
      ctx.fillRect(bx + 14, by - 1, 4, 15);
    }
  }

  function drawPartyHat(px, py, isLeft, stage) {
    const a = getStageAnchor(stage);
    const hatCx = Math.round(px + (isLeft ? 96 - a.hatCx : a.hatCx));
    const hatBaseY = Math.round(py + a.hatBaseY);
    for (let row = 0; row < 12; row += 1) {
      const halfW = Math.round((row / 11) * 8);
      const ry = hatBaseY - 12 + row;
      ctx.fillStyle = '#2b1714';
      ctx.fillRect(hatCx - halfW - 1, ry, halfW * 2 + 3, 1);
      if (halfW > 0) {
        ctx.fillStyle = row % 4 < 2 ? '#f59e0b' : '#38bdf8';
        ctx.fillRect(hatCx - halfW, ry, halfW * 2 + 1, 1);
      }
    }
    ctx.fillStyle = '#2b1714';
    ctx.fillRect(hatCx - 2, hatBaseY - 16, 5, 5);
    ctx.fillStyle = '#f472b6';
    ctx.fillRect(hatCx - 1, hatBaseY - 15, 3, 3);
  }

  function drawAttentionSign(px, py, t, stage) {
    const a = getStageAnchor(stage);
    const bob = Math.floor(t * 4) % 2 === 0 ? 0 : -2;
    const sx = Math.round(px + 72);
    const sy = Math.round(py + Math.max(4, a.headTopY) + bob);
    ctx.fillStyle = '#2b1714';
    ctx.fillRect(sx + 8, sy + 18, 4, 22);
    ctx.fillStyle = '#a6542e';
    ctx.fillRect(sx + 9, sy + 18, 2, 21);
    ctx.fillStyle = '#2b1714';
    ctx.fillRect(sx, sy, 20, 19);
    ctx.fillStyle = Math.floor(t * 4) % 2 === 0 ? '#fbbf24' : '#f59e0b';
    ctx.fillRect(sx + 2, sy + 2, 16, 15);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(sx + 3, sy + 3, 14, 13);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(sx + 8, sy + 4, 4, 7);
    ctx.fillRect(sx + 8, sy + 12, 4, 3);
  }

  function resolveCurrentAnim() {
    if (grabbed) return { anim: 'struggle', reverse: false, rot: 0 };
    if (gliding) return { anim: 'parachute-wind', reverse: false, rot: Math.sin(glideT * 2.1) * 10 };
    if (landingTimer > 0) return { anim: 'land', reverse: false, rot: 0 };

    if (currentMode === 'roam') {
      const moving = !readingEgg && Math.abs(targetX - x) > 2;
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
    const wasAngry = angryTimer > 0;
    if (angryTimer > 0) {
      angryTimer = Math.max(0, angryTimer - dt);
      if (wasAngry && angryTimer === 0) updateButtons();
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
    } else if (!grabbed && currentMode === 'roam' && !readingEgg) {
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
      drawSprite(ctx, treeSheets[treeStage], 'sway', frameIndex, treeX, GROUND_Y, false, 0);
    }

    const sheet = sheets[currentStage];
    if (sheet) {
      const resolved = resolveCurrentAnim();
      const row = sheet.meta.rows.find((r) => r.name === resolved.anim);
      const totalFrames = row ? row.frames : 1;
      const fIdx = resolved.reverse ? totalFrames - 1 - (frameIndex % totalFrames) : frameIndex;
      const jitterX = angryTimer > 0 ? Math.round((Math.random() * 2 - 1) * 2) : 0;
      const jitterY = angryTimer > 0 ? Math.round((Math.random() * 2 - 1) * 2) : 0;
      const drawX = Math.round(x + jitterX);
      const drawY = Math.round(y + jitterY);
      const tSec = now / 1000;
      const isLeft = facing === 'left';
      const uprightBody = !gliding && resolved.anim !== 'parachute-wind';
      drawSprite(ctx, sheet, resolved.anim, fIdx, drawX, drawY, isLeft, resolved.rot);
      if (sleepDeprivedEgg && resolved.anim !== 'sleep' && uprightBody) {
        drawSleepDeprivedBags(drawX, drawY, tSec, isLeft, currentStage);
      }
      if (readingEgg && uprightBody) {
        drawReadingGlassesBook(drawX, drawY, tSec, isLeft, currentStage);
      }
      if (partyMode && uprightBody) {
        drawPartyHat(drawX, drawY, isLeft, currentStage);
      }
      if (attentionEgg) {
        drawAttentionSign(drawX, drawY, tSec, currentStage);
      }
      if (angryTimer > 0) {
        drawAngryMark(drawX, drawY, tSec, currentStage);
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

  // --- Handcrafted Dam Jump! Beaver Runner Mini-Game ---
  (function initWebsiteDamJump() {
    const gameCanvas = document.getElementById('damJumpCanvas');
    const scoreBadge = document.getElementById('webGameScore');
    const jumpBtn = document.getElementById('webGameJumpBtn');
    if (!gameCanvas || !gameCanvas.getContext) return;
    const gctx = gameCanvas.getContext('2d');
    const GW = gameCanvas.width;
    const GH = gameCanvas.height;
    const FLOOR = GH - 26;
    const BEAVER_X = 56;
    // Integer 1x native 96px tile so pixel art renders razor-sharp with zero tearing.
    const SPRITE_H = 96;

    let running = false;
    let gameOver = false;
    let score = 0;
    let best = 0;
    let speed = 250;
    let by = FLOOR - SPRITE_H;
    let bvy = 0;
    let obstacles = [];
    let spawnTimer = 1.1;
    let runTime = 0;
    let prevMs = performance.now();

    function startOrReset() {
      running = true;
      gameOver = false;
      score = 0;
      speed = 250;
      by = FLOOR - SPRITE_H;
      bvy = 0;
      obstacles = [];
      spawnTimer = 0.9;
    }

    function triggerJump() {
      if (!running || gameOver) {
        startOrReset();
        return;
      }
      if (by >= FLOOR - SPRITE_H - 2) {
        bvy = -515;
      }
    }

    gameCanvas.addEventListener('click', () => {
      gameCanvas.focus();
      triggerJump();
    });
    if (jumpBtn) {
      jumpBtn.addEventListener('click', () => {
        gameCanvas.focus();
        triggerJump();
      });
    }
    gameCanvas.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.key === 'ArrowUp') {
        e.preventDefault();
        triggerJump();
      }
    });

    function drawTimberObstacle(ob) {
      gctx.fillStyle = '#2b1714';
      gctx.fillRect(ob.x - 2, ob.y - 2, ob.w + 4, ob.h + 4);
      gctx.fillStyle = ob.kind === 'stump' ? '#7a3b27' : '#a6542e';
      gctx.fillRect(ob.x, ob.y, ob.w, ob.h);
      gctx.fillStyle = '#d19a62';
      gctx.fillRect(ob.x + 3, ob.y + 3, ob.w - 6, 4);
      // Bark rings
      gctx.fillStyle = '#45251f';
      gctx.fillRect(ob.x + 4, ob.y + 11, ob.w - 8, 2);
    }

    function gameLoop(now) {
      requestAnimationFrame(gameLoop);
      const dt = Math.min((now - prevMs) / 1000, 0.05);
      prevMs = now;

      if (running && !gameOver) {
        runTime += dt;
        score += dt * 18;
        speed = Math.min(480, 250 + score * 0.45);
        bvy += 1280 * dt;
        by += bvy * dt;
        if (by > FLOOR - SPRITE_H) {
          by = FLOOR - SPRITE_H;
          bvy = 0;
        }
        spawnTimer -= dt;
        if (spawnTimer <= 0) {
          const isStump = Math.random() > 0.5;
          const h = isStump ? 36 : 24;
          const w = isStump ? 22 : 30;
          obstacles.push({ x: GW + 16, y: FLOOR - h, w, h, kind: isStump ? 'stump' : 'log' });
          spawnTimer = Math.max(0.7, 1.45 - score * 0.0018 + Math.random() * 0.55);
        }
        for (const ob of obstacles) {
          ob.x -= speed * dt;
          // Forgiving hitbox centered on the 96px native beaver silhouette
          const hitX1 = BEAVER_X + 26;
          const hitX2 = BEAVER_X + 70;
          const hitY2 = by + SPRITE_H - 6;
          if (ob.x < hitX2 && ob.x + ob.w > hitX1 && hitY2 > ob.y + 4) {
            gameOver = true;
            if (Math.floor(score) > best) best = Math.floor(score);
          }
        }
        obstacles = obstacles.filter((ob) => ob.x + ob.w > -20);
        if (scoreBadge) {
          scoreBadge.textContent = `Score ${Math.floor(score)} · Best ${Math.max(best, Math.floor(score))}`;
        }
      }

      gctx.clearRect(0, 0, GW, GH);
      // Pixel sky stars
      gctx.fillStyle = 'rgba(147, 197, 253, 0.4)';
      for (let i = 0; i < 8; i += 1) {
        const sx = (i * 97 - Math.floor(runTime * 18)) % GW;
        gctx.fillRect(sx < 0 ? sx + GW : sx, 22 + (i % 3) * 16, 2, 2);
      }
      // Ground track
      gctx.fillStyle = '#334155';
      gctx.fillRect(0, FLOOR, GW, 3);
      gctx.fillStyle = '#162438';
      gctx.fillRect(0, FLOOR + 3, GW, GH - FLOOR - 3);
      // Scrolling river dashes
      gctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
      for (let i = 0; i < 12; i += 1) {
        const rx = ((i * 70 - Math.floor(runTime * speed * 0.7)) % GW + GW) % GW;
        gctx.fillRect(rx, FLOOR + 12 + (i % 2) * 8, 18, 2);
      }

      for (const ob of obstacles) drawTimberObstacle(ob);

      const activeSheet = sheets[currentStage] || sheets.adult;
      if (activeSheet) {
        const anim = by < FLOOR - SPRITE_H - 2 ? 'idle' : running && !gameOver ? 'walk' : 'idle';
        drawSprite(gctx, activeSheet, anim, Math.floor(runTime * 10), BEAVER_X, Math.round(by), false, 0, 1);
      } else {
        gctx.fillStyle = '#d9772b';
        gctx.fillRect(BEAVER_X + 22, Math.round(by + 32), 48, 60);
      }

      if (!running || gameOver) {
        gctx.save();
        gctx.fillStyle = '#eef4fb';
        gctx.font = 'bold 16px ui-monospace, monospace';
        gctx.textAlign = 'center';
        const msg = gameOver
          ? 'bonked a log! click or press space to retry'
          : 'press space or click to leap over timber';
        gctx.fillText(msg, Math.round(GW / 2), 54);
        gctx.restore();
      }
    }
    requestAnimationFrame(gameLoop);
  })();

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
    'young-baby': ['Young Baby Beaver', '8 rows: parachute, wave, sleep, stretch + Glasses & Book'],
    teen: ['Teenager Beaver', '9 rows: unlocks laptop coding + Teen Era achievement'],
    'older-teen': ['Older Teen Beaver', '9 rows: emerald canopy + fast 1.15x explorer'],
    adult: ['Adult Beaver', 'Full 20-row animation suite + Growing Tree + Toilet Gag'],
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
      hintEl.textContent = 'Detected macOS — native Apple Silicon & Intel (.dmg) releases available, or build from source.';
    } else if (/Win/i.test(ua)) {
      winCard.classList.add('recommended');
      heroBtn.textContent = 'Download for Windows';
      hintEl.textContent = 'Detected Windows — NSIS installer and portable .exe releases available, or build from source.';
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
  const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  let konamiPos = 0;
  window.addEventListener('keydown', (e) => {
    if (document.activeElement && document.activeElement.id === 'damJumpCanvas') return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (key === KONAMI[konamiPos]) {
      konamiPos += 1;
      if (konamiPos === KONAMI.length) {
        konamiPos = 0;
        activatePartyMode(true);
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
      activatePartyMode(true);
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
