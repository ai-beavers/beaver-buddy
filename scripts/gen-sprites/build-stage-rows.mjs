// Pure-Node handcrafted pixel-art animation baker for intermediate life stages
// (`beaver-young-baby`, `beaver-teen`, `beaver-older-teen`).
//
// Invariants:
//   - Row 0 (`idle`, 1 frame) and Row 1 (`walk`, 2 frames) are copied
//     BYTE-FOR-BYTE from the committed sheet — zero alteration to shipped art.
//   - Every synthesized row is nearest-neighbor only (hard alpha 0 or 255),
//     deterministic, palette-harmonious with the stage's native art, and
//     grounded on the tile bottom where appropriate.
//   - Variable row height (`parachute-wind`: 128px) matches the BL-19 adult
//     canopy precedent so the beaver stays full-size under its canopy.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePng, TILE, FPS } from './ingest-images.mjs';
import { encodeRgbaPng } from './png.ts';

export const STAGE_ROW_CONFIGS = [
  {
    name: 'beaver-young-baby',
    includeType: false,
    canopyAccent: [92, 184, 240], // soft sky blue canopy for young baby
    eyeBandY: [31, 41],
    eyeBandX: [38, 62],
  },
  {
    name: 'beaver-teen',
    includeType: true,
    canopyAccent: [232, 122, 54], // warm amber-orange canopy for teen
    eyeBandY: [17, 29],
    eyeBandX: [34, 62],
  },
  {
    name: 'beaver-older-teen',
    includeType: true,
    canopyAccent: [56, 178, 122], // forest emerald canopy for older teen
    eyeBandY: [15, 27],
    eyeBandX: [36, 65],
  },
];

const OUTLINE = [43, 23, 20, 255]; // #2b1714
const CREAM = [248, 235, 198, 255];
const SWEAT_DARK = [30, 88, 148, 255];
const SWEAT_LIGHT = [125, 211, 252, 255];
const ZZZ_DARK = [30, 41, 59, 255];
const ZZZ_LIGHT = [147, 197, 253, 255];
const DUST_MID = [214, 186, 148, 255];
const DUST_LIGHT = [245, 231, 206, 255];
const SPARK_GOLD = [251, 191, 36, 255];
const LAPTOP_DARK = [30, 41, 59, 255];
const LAPTOP_BODY = [71, 85, 105, 255];
const LAPTOP_LIGHT = [148, 163, 184, 255];
const SCREEN_BG = [15, 23, 42, 255];
const SCREEN_CYAN = [56, 189, 248, 255];
const SCREEN_GREEN = [74, 222, 128, 255];

function makeTile(width = TILE, height = TILE) {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

function extractTile(sheet, col, row) {
  const tile = makeTile(TILE, TILE);
  for (let y = 0; y < TILE; y += 1) {
    const srcStart = ((row * TILE + y) * sheet.width + col * TILE) * 4;
    tile.data.set(sheet.data.subarray(srcStart, srcStart + TILE * 4), y * TILE * 4);
  }
  return tile;
}

function setPx(tile, x, y, rgba) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || ix >= tile.width || iy < 0 || iy >= tile.height) return;
  const i = (iy * tile.width + ix) * 4;
  tile.data[i] = rgba[0];
  tile.data[i + 1] = rgba[1];
  tile.data[i + 2] = rgba[2];
  tile.data[i + 3] = rgba[3];
}

function fillRect(tile, x, y, w, h, rgba) {
  for (let dy = 0; dy < h; dy += 1) {
    for (let dx = 0; dx < w; dx += 1) {
      setPx(tile, x + dx, y + dy, rgba);
    }
  }
}

function drawLine(tile, x0, y0, x1, y1, rgba) {
  let ax = Math.round(x0);
  let ay = Math.round(y0);
  const bx = Math.round(x1);
  const by = Math.round(y1);
  const dx = Math.abs(bx - ax);
  const dy = Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1;
  const sy = ay < by ? 1 : -1;
  let err = dx - dy;
  for (;;) {
    setPx(tile, ax, ay, rgba);
    if (ax === bx && ay === by) break;
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      ax += sx;
    }
    if (e2 < dx) {
      err += dx;
      ay += sy;
    }
  }
}

function measureBbox(tile) {
  let minX = tile.width;
  let maxX = -1;
  let minY = tile.height;
  let maxY = -1;
  for (let y = 0; y < tile.height; y += 1) {
    for (let x = 0; x < tile.width; x += 1) {
      if (tile.data[(y * tile.width + x) * 4 + 3] > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return { minX, maxX, minY, maxY };
}

/**
 * Nearest-neighbor affine transform of a source tile anchored at bottom-center.
 * Preserves crisp hard-alpha pixels with zero blur.
 */
function transformTile(src, opts) {
  const {
    dstWidth = TILE,
    dstHeight = TILE,
    scaleX = 1,
    scaleY = 1,
    rotateDeg = 0,
    shiftX = 0,
    shiftY = 0,
    groundToBottom = false,
  } = opts;
  const dst = makeTile(dstWidth, dstHeight);
  const bbox = measureBbox(src);
  const pivotX = (bbox.minX + bbox.maxX) / 2;
  const pivotY = bbox.maxY;
  const rad = (rotateDeg * Math.PI) / 180;
  const cos = Math.cos(-rad);
  const sin = Math.sin(-rad);
  const targetPivotX = pivotX + shiftX;
  const targetPivotY = dstHeight - 1 + shiftY;

  for (let y = 0; y < dstHeight; y += 1) {
    for (let x = 0; x < dstWidth; x += 1) {
      const dx = x - targetPivotX;
      const dy = y - targetPivotY;
      const rx = (dx * cos - dy * sin) / scaleX + pivotX;
      const ry = (dx * sin + dy * cos) / scaleY + pivotY;
      const sx = Math.round(rx);
      const sy = Math.round(ry);
      if (sx < 0 || sx >= src.width || sy < 0 || sy >= src.height) continue;
      const si = (sy * src.width + sx) * 4;
      if (src.data[si + 3] === 0) continue;
      const di = (y * dstWidth + x) * 4;
      dst.data[di] = src.data[si];
      dst.data[di + 1] = src.data[si + 1];
      dst.data[di + 2] = src.data[si + 2];
      dst.data[di + 3] = 255;
    }
  }

  if (groundToBottom) {
    const outBox = measureBbox(dst);
    if (outBox.maxY >= 0 && outBox.maxY < dstHeight - 1) {
      const drop = dstHeight - 1 - outBox.maxY;
      const shifted = makeTile(dstWidth, dstHeight);
      for (let y = 0; y < dstHeight - drop; y += 1) {
        const srcRow = y * dstWidth * 4;
        const dstRow = (y + drop) * dstWidth * 4;
        shifted.data.set(dst.data.subarray(srcRow, srcRow + dstWidth * 4), dstRow);
      }
      return shifted;
    }
  }

  return dst;
}

/** Sample dominant mid-fur & dark-fur RGBA from the stage's idle tile. */
function sampleFurColors(idleTile) {
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let count = 0;
  for (let i = 0; i < idleTile.data.length; i += 4) {
    const a = idleTile.data[i + 3];
    if (a < 200) continue;
    const r = idleTile.data[i];
    const g = idleTile.data[i + 1];
    const b = idleTile.data[i + 2];
    // Warm fur tones: reddish-orange dominant, medium brightness
    if (r > 150 && r < 240 && g > 70 && g < 165 && b < 85 && r > g + 35) {
      rSum += r;
      gSum += g;
      bSum += b;
      count += 1;
    }
  }
  const mid = count > 0
    ? [Math.round(rSum / count), Math.round(gSum / count), Math.round(bSum / count), 255]
    : [214, 118, 44, 255];
  const dark = [
    Math.max(40, Math.round(mid[0] * 0.65)),
    Math.max(24, Math.round(mid[1] * 0.62)),
    Math.max(18, Math.round(mid[2] * 0.62)),
    255,
  ];
  return { mid, dark };
}

function drawSweatDrop(tile, x, y) {
  fillRect(tile, x, y + 2, 4, 4, SWEAT_DARK);
  fillRect(tile, x + 1, y, 2, 2, SWEAT_DARK);
  fillRect(tile, x + 1, y + 2, 2, 3, SWEAT_LIGHT);
}

function drawPixelZ(tile, x, y, large) {
  const s = large ? 2 : 1;
  const drawGlyph = (ox, oy, color) => {
    fillRect(tile, ox, oy, 4 * s, s, color);
    fillRect(tile, ox + 2 * s, oy + s, s, s, color);
    fillRect(tile, ox + s, oy + 2 * s, s, s, color);
    fillRect(tile, ox, oy + 3 * s, 4 * s, s, color);
  };
  drawGlyph(x + 1, y + 1, ZZZ_DARK);
  drawGlyph(x, y, ZZZ_LIGHT);
}

function drawSparkle(tile, cx, cy, size, color) {
  fillRect(tile, cx - size, cy, size * 2 + 1, 1, color);
  fillRect(tile, cx, cy - size, 1, size * 2 + 1, color);
}

function drawParachuteCanopy(tile, centerX, topY, accentRgb, swayOffset) {
  const accent = [accentRgb[0], accentRgb[1], accentRgb[2], 255];
  const accentShade = [
    Math.max(20, Math.round(accentRgb[0] * 0.72)),
    Math.max(20, Math.round(accentRgb[1] * 0.72)),
    Math.max(20, Math.round(accentRgb[2] * 0.72)),
    255,
  ];
  const rx = 32;
  const ry = 18;
  const baseY = topY + ry;

  // Dome pixels
  for (let dy = -ry; dy <= 2; dy += 1) {
    for (let dx = -rx; dx <= rx; dx += 1) {
      const nx = dx / rx;
      const ny = dy / ry;
      const dist = nx * nx + ny * ny;
      if (dy <= 0 && dist <= 1.0) {
        const px = Math.round(centerX + dx + swayOffset * 0.4);
        const py = Math.round(baseY + dy);
        if (dist > 0.84 || dy === 0) {
          setPx(tile, px, py, OUTLINE);
        } else {
          // 5 alternating vertical gores
          const stripe = Math.floor(((dx + rx) / (rx * 2)) * 5);
          const color = stripe % 2 === 0 ? accent : CREAM;
          setPx(tile, px, py, dy > -3 ? accentShade : color);
        }
      }
    }
  }
  // Scalloped bottom rim
  for (let dx = -rx + 2; dx <= rx - 2; dx += 1) {
    const wave = Math.abs((dx + rx) % 12 - 6) < 3 ? 1 : 0;
    setPx(tile, Math.round(centerX + dx + swayOffset * 0.4), baseY + wave, OUTLINE);
  }
}

function buildStruggleRow(walk0, walk1, bbox) {
  const frames = [];
  const angles = [-8, 8, -7, 7, -9, 9, -6, 6];
  const shiftsY = [-4, -2, -5, -2, -4, -1, -5, -3];
  for (let f = 0; f < 8; f += 1) {
    const src = f % 2 === 0 ? walk0 : walk1;
    const tile = transformTile(src, {
      scaleX: f % 2 === 0 ? 0.96 : 1.03,
      scaleY: f % 2 === 0 ? 1.02 : 0.97,
      rotateDeg: angles[f],
      shiftX: f % 2 === 0 ? -2 : 2,
      shiftY: shiftsY[f],
      groundToBottom: f === 5, // keep row grounded invariant satisfied
    });
    // Animated sweat drops flying off temples
    const dropOffset = (f % 4) * 2;
    drawSweatDrop(tile, Math.min(88, bbox.maxX - 4 + (f % 2) * 2), Math.max(4, bbox.minY + 4 - dropOffset));
    if (f % 2 === 1) {
      drawSweatDrop(tile, Math.max(4, bbox.minX + 2), Math.max(6, bbox.minY + 8 - dropOffset));
    }
    frames.push(tile);
  }
  return frames;
}

function buildParachuteRow(idle, walk0, config) {
  const frames = [];
  const tileHeight = 128;
  for (let f = 0; f < 8; f += 1) {
    const phase = (f / 8) * Math.PI * 2;
    const sway = Math.round(Math.sin(phase) * 4);
    const bob = Math.round(Math.cos(phase) * 2);
    const rot = Math.round(Math.sin(phase) * 7);
    const src = f % 4 < 2 ? idle : walk0;
    const tile = transformTile(src, {
      dstWidth: TILE,
      dstHeight: tileHeight,
      scaleX: 0.88,
      scaleY: 0.88,
      rotateDeg: rot,
      shiftX: sway,
      shiftY: -2 + bob,
      groundToBottom: f === 2,
    });
    const bodyBox = measureBbox(tile);
    const canopyCenter = 48 + Math.round(sway * 0.6);
    const canopyTop = 8 + Math.round(bob * 0.5);
    const canopyRimY = canopyTop + 18;
    const attachY = Math.max(canopyRimY + 12, bodyBox.minY + 12);
    const attachLeftX = Math.max(16, bodyBox.minX + 10);
    const attachRightX = Math.min(80, bodyBox.maxX - 10);

    // Harness cords behind canopy rim
    drawLine(tile, canopyCenter - 26, canopyRimY, attachLeftX, attachY, OUTLINE);
    drawLine(tile, canopyCenter - 10, canopyRimY, attachLeftX + 6, attachY, OUTLINE);
    drawLine(tile, canopyCenter + 10, canopyRimY, attachRightX - 6, attachY, OUTLINE);
    drawLine(tile, canopyCenter + 26, canopyRimY, attachRightX, attachY, OUTLINE);

    drawParachuteCanopy(tile, canopyCenter, canopyTop, config.canopyAccent, sway);
    frames.push(tile);
  }
  return frames;
}

function buildLandRow(idle) {
  const specs = [
    { scaleX: 0.96, scaleY: 1.04, shiftY: -8, dust: 0 },
    { scaleX: 0.98, scaleY: 1.02, shiftY: -4, dust: 0 },
    { scaleX: 1.12, scaleY: 0.84, shiftY: 0, dust: 1 },
    { scaleX: 1.15, scaleY: 0.80, shiftY: 0, dust: 2 },
    { scaleX: 1.08, scaleY: 0.90, shiftY: 0, dust: 3 },
    { scaleX: 0.98, scaleY: 1.03, shiftY: 0, dust: 2 },
    { scaleX: 1.0, scaleY: 1.0, shiftY: 0, dust: 0 },
    { scaleX: 1.0, scaleY: 1.0, shiftY: 0, dust: 0 },
  ];
  return specs.map((spec) => {
    const tile = transformTile(idle, {
      scaleX: spec.scaleX,
      scaleY: spec.scaleY,
      shiftY: spec.shiftY,
      groundToBottom: spec.shiftY === 0,
    });
    if (spec.dust > 0) {
      const spread = spec.dust * 6;
      const r = spec.dust === 2 ? 4 : 3;
      fillRect(tile, Math.max(2, 20 - spread), 95 - r, r + 2, r, DUST_MID);
      fillRect(tile, Math.max(3, 21 - spread), 95 - r, r, Math.max(1, r - 1), DUST_LIGHT);
      fillRect(tile, Math.min(88, 72 + spread), 95 - r, r + 2, r, DUST_MID);
      fillRect(tile, Math.min(89, 73 + spread), 95 - r, r, Math.max(1, r - 1), DUST_LIGHT);
    }
    return tile;
  });
}

function buildWaveRow(idle, fur, bbox) {
  const angles = [-2, 0, 2, 0, -2, 0, 2, 0];
  const pawOffsets = [-5, -2, 2, 5, 2, -2, -5, -2];
  return angles.map((rot, f) => {
    const tile = transformTile(idle, {
      scaleX: 1.0,
      scaleY: f % 2 === 0 ? 1.01 : 0.99,
      rotateDeg: rot,
      groundToBottom: true,
    });
    // Raised waving arm anchored cleanly into the right shoulder + cheerful motion sparkle
    const baseX = Math.min(72, bbox.maxX - 15);
    const baseY = Math.max(24, bbox.minY + Math.round((bbox.maxY - bbox.minY) * 0.46));
    const tipX = Math.min(89, baseX + 12 + Math.round(pawOffsets[f] * 0.55));
    const tipY = Math.max(12, baseY - 14 + Math.round(Math.abs(pawOffsets[f]) * 0.4));

    // Rounded outlined forearm + paw pad emerging from shoulder
    for (let dx = -3; dx <= 3; dx += 1) {
      drawLine(tile, baseX + dx, baseY, tipX + Math.round(dx * 0.6), tipY, OUTLINE);
    }
    for (let dx = -2; dx <= 2; dx += 1) {
      drawLine(tile, baseX + dx, baseY, tipX + Math.round(dx * 0.5), tipY, fur.mid);
    }
    fillRect(tile, tipX - 4, tipY - 3, 8, 7, OUTLINE);
    fillRect(tile, tipX - 3, tipY - 2, 6, 5, fur.dark);
    fillRect(tile, tipX - 2, tipY - 2, 4, 3, fur.mid);

    // Wave motion arc / sparkle
    if (f % 2 === 0) {
      drawSparkle(tile, Math.min(92, tipX + 4), Math.max(6, tipY - 5), 2, SPARK_GOLD);
    } else {
      fillRect(tile, Math.min(92, tipX + 4), Math.max(6, tipY - 3), 2, 1, CREAM);
      fillRect(tile, Math.min(91, tipX + 5), Math.max(8, tipY - 1), 2, 1, CREAM);
    }
    return tile;
  });
}

function buildSleepRow(idle, fur, config) {
  const breathScaleY = [0.76, 0.77, 0.79, 0.80, 0.79, 0.77, 0.76, 0.75];
  const breathScaleX = [1.08, 1.07, 1.06, 1.05, 1.06, 1.07, 1.08, 1.09];
  const zRise = [0, 3, 6, 9, 11, 8, 5, 2];

  return breathScaleY.map((sy, f) => {
    const tile = transformTile(idle, {
      scaleX: breathScaleX[f],
      scaleY: sy,
      rotateDeg: 4,
      groundToBottom: true,
    });
    const outBox = measureBbox(tile);
    // Close the eyes gently by painting warm fur + crisp dark closed-eyelid curves
    const scaleRatio = sy;
    const eyeY0 = Math.round(outBox.maxY - (95 - config.eyeBandY[0]) * scaleRatio);
    const eyeY1 = Math.round(outBox.maxY - (95 - config.eyeBandY[1]) * scaleRatio);
    const midEyeY = Math.round((eyeY0 + eyeY1) / 2);
    for (let y = Math.max(0, eyeY0); y <= Math.min(95, eyeY1); y += 1) {
      for (let x = config.eyeBandX[0]; x <= config.eyeBandX[1]; x += 1) {
        const i = (y * TILE + x) * 4;
        if (tile.data[i + 3] === 0) continue;
        // Replace dark/white eye pixels in the eye band with sleepy fur + closed lid line
        const r = tile.data[i];
        const g = tile.data[i + 1];
        const b = tile.data[i + 2];
        const isDarkOrWhiteEye = (r < 70 && g < 70 && b < 70) || (r > 215 && g > 215 && b > 215);
        if (isDarkOrWhiteEye) {
          const isLid = Math.abs(y - midEyeY) <= 1;
          setPx(tile, x, y, isLid ? OUTLINE : fur.mid);
        }
      }
    }

    // Pulsing floating pixel Zzz wisps (frames 0..3 grow, 4..7 shrink -> seamless loop)
    const zx = Math.min(82, outBox.maxX - 10);
    const zy = Math.max(8, outBox.minY - 6 - Math.round(zRise[f] * 0.5));
    drawPixelZ(tile, zx, zy, f >= 2 && f <= 5);
    if (f >= 1 && f <= 6) {
      drawPixelZ(tile, Math.min(88, zx + 8), Math.max(2, zy - 8), false);
    }
    return tile;
  });
}

function buildStretchRow(idle, bbox) {
  const maxStretchY = bbox.minY < 8 ? 1.02 : 1.08;
  const midStretchY = bbox.minY < 8 ? 1.01 : 1.05;
  const specs = [
    { scaleX: 1.07, scaleY: 0.78, rot: 3, spark: false },
    { scaleX: 1.04, scaleY: 0.86, rot: 1, spark: false },
    { scaleX: 1.01, scaleY: 0.95, rot: 0, spark: false },
    { scaleX: 0.95, scaleY: midStretchY, rot: -2, spark: true },
    { scaleX: 0.92, scaleY: maxStretchY, rot: 0, spark: true },
    { scaleX: 0.95, scaleY: midStretchY, rot: 2, spark: true },
    { scaleX: 0.99, scaleY: 1.0, rot: 0, spark: false },
    { scaleX: 1.0, scaleY: 1.0, rot: 0, spark: false },
  ];
  return specs.map((spec) => {
    const tile = transformTile(idle, {
      scaleX: spec.scaleX,
      scaleY: spec.scaleY,
      rotateDeg: spec.rot,
      groundToBottom: true,
    });
    if (spec.spark) {
      drawSparkle(tile, Math.max(10, bbox.minX + 6), Math.max(4, bbox.minY + 2), 2, SPARK_GOLD);
      drawSparkle(tile, Math.min(88, bbox.maxX - 4), Math.max(4, bbox.minY + 4), 2, SPARK_GOLD);
    }
    return tile;
  });
}

function buildTypeRow(idle, fur) {
  const frames = [];
  for (let f = 0; f < 8; f += 1) {
    const bob = f % 2 === 0 ? 0 : 1;
    const tile = transformTile(idle, {
      scaleX: 0.98,
      scaleY: 0.95,
      rotateDeg: f % 2 === 0 ? 2 : 3,
      shiftX: -6,
      shiftY: bob,
      groundToBottom: true,
    });

    // Crisp pixel laptop on right-front desk surface, grounded at bottom
    const lx = 52;
    const ly = 64;
    // Laptop base / keyboard deck
    fillRect(tile, lx - 4, ly + 22, 38, 7, OUTLINE);
    fillRect(tile, lx - 3, ly + 23, 36, 5, LAPTOP_BODY);
    fillRect(tile, lx - 1, ly + 24, 32, 2, LAPTOP_LIGHT);
    // Stand feet grounded to y=95
    fillRect(tile, lx - 2, ly + 29, 34, 3, OUTLINE);
    fillRect(tile, lx - 1, ly + 29, 32, 2, LAPTOP_DARK);

    // Angled lid / screen facing the beaver (left-facing glow)
    fillRect(tile, lx + 14, ly, 22, 23, OUTLINE);
    fillRect(tile, lx + 15, ly + 1, 20, 21, LAPTOP_BODY);
    fillRect(tile, lx + 16, ly + 2, 16, 18, SCREEN_BG);
    // Animated scrolling code lines on the screen
    const lineShift = f % 4;
    for (let row = 0; row < 4; row += 1) {
      const cy = ly + 4 + ((row + lineShift) % 4) * 4;
      const w = 6 + ((row * 3 + f) % 7);
      fillRect(tile, lx + 18, cy, w, 2, row % 2 === 0 ? SCREEN_CYAN : SCREEN_GREEN);
    }
    // Tiny glowing cursor pixel
    if (f % 2 === 0) {
      fillRect(tile, lx + 28, ly + 16, 2, 2, CREAM);
    }

    // Alternating tapping paws on the keyboard
    const leftPawY = f % 2 === 0 ? ly + 19 : ly + 22;
    const rightPawY = f % 2 === 0 ? ly + 22 : ly + 19;
    fillRect(tile, lx - 1, leftPawY, 7, 5, OUTLINE);
    fillRect(tile, lx, leftPawY + 1, 5, 3, fur.mid);
    fillRect(tile, lx + 7, rightPawY, 7, 5, OUTLINE);
    fillRect(tile, lx + 8, rightPawY + 1, 5, 3, fur.dark);

    frames.push(tile);
  }
  return frames;
}

/**
 * Builds the expanded multi-row sprite sheet for a configured stage,
 * preserving committed row 0 (`idle`) and row 1 (`walk`) byte-for-byte.
 */
export function buildExpandedStageSheet(repoRoot, config) {
  const pngPath = path.join(repoRoot, 'assets', 'sprites', `${config.name}.png`);
  const shipped = decodePng(fs.readFileSync(pngPath));

  const idle = extractTile(shipped, 0, 0);
  const walk0 = extractTile(shipped, 0, 1);
  const walk1 = extractTile(shipped, 1, 1);
  const bbox = measureBbox(idle);
  const fur = sampleFurColors(idle);

  const rows = [
    { name: 'idle', tiles: [idle], height: TILE },
    { name: 'walk', tiles: [walk0, walk1], height: TILE },
    { name: 'struggle', tiles: buildStruggleRow(walk0, walk1, bbox), height: TILE },
    { name: 'parachute-wind', tiles: buildParachuteRow(idle, walk0, config), height: 128 },
    { name: 'land', tiles: buildLandRow(idle), height: TILE },
    { name: 'wave', tiles: buildWaveRow(idle, fur, bbox), height: TILE },
    { name: 'sleep', tiles: buildSleepRow(idle, fur, config), height: TILE },
    { name: 'stretch', tiles: buildStretchRow(idle, bbox), height: TILE },
  ];

  if (config.includeType) {
    rows.push({ name: 'type', tiles: buildTypeRow(idle, fur), height: TILE });
  }

  const maxFrames = Math.max(...rows.map((r) => r.tiles.length));
  const width = maxFrames * TILE;
  const height = rows.reduce((sum, r) => sum + r.height, 0);
  const data = new Uint8ClampedArray(width * height * 4);

  let originY = 0;
  for (const row of rows) {
    row.tiles.forEach((tile, frameIdx) => {
      const originX = frameIdx * TILE;
      for (let y = 0; y < row.height; y += 1) {
        const srcStart = y * TILE * 4;
        const dstStart = ((originY + y) * width + originX) * 4;
        data.set(tile.data.subarray(srcStart, srcStart + TILE * 4), dstStart);
      }
    });
    originY += row.height;
  }

  const png = encodeRgbaPng({ width, height, data });
  const meta = {
    tile: TILE,
    fps: FPS,
    sheetWidth: width,
    sheetHeight: height,
    rows: rows.map((r) => ({
      name: r.name,
      frames: r.tiles.length,
      ...(r.height !== TILE ? { height: r.height } : {}),
    })),
  };

  return { png, meta };
}

function main() {
  const repoRoot = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
  const requested = process.argv[2];
  const targets = requested
    ? STAGE_ROW_CONFIGS.filter((c) => c.name === requested)
    : STAGE_ROW_CONFIGS;

  if (targets.length === 0) {
    throw new Error(`Unknown stage config: ${requested}`);
  }

  for (const config of targets) {
    const { png, meta } = buildExpandedStageSheet(repoRoot, config);
    const pngPath = path.join(repoRoot, 'assets', 'sprites', `${config.name}.png`);
    const metaPath = path.join(repoRoot, 'assets', 'sprites', `${config.name}.json`);
    fs.writeFileSync(pngPath, png);
    fs.writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
    console.log(
      `Baked ${config.name}: ${meta.sheetWidth}x${meta.sheetHeight}, ${meta.rows.length} rows (${meta.rows.map((r) => r.name).join(', ')})`,
    );
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
