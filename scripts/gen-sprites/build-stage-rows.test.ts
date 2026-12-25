import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { decodePng } from './ingest-images.mjs';
import { buildExpandedStageSheet, STAGE_ROW_CONFIGS } from './build-stage-rows.mjs';

const repoRoot = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));

describe('build-stage-rows (expanded intermediate life-stage sheets)', () => {
  it.each(STAGE_ROW_CONFIGS)('$name: committed PNG and JSON match deterministic build output byte-for-byte', (config) => {
    const pngPath = path.join(repoRoot, 'assets', 'sprites', `${config.name}.png`);
    const metaPath = path.join(repoRoot, 'assets', 'sprites', `${config.name}.json`);
    const committedPng = fs.readFileSync(pngPath);
    const committedMeta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));

    const built = buildExpandedStageSheet(repoRoot, config);
    expect(built.meta).toEqual(committedMeta);
    expect(built.png.equals(committedPng)).toBe(true);

    const decoded = decodePng(committedPng);
    expect(decoded.width).toBe(committedMeta.sheetWidth);
    expect(decoded.height).toBe(committedMeta.sheetHeight);
    expect(committedMeta.sheetWidth).toBe(768);
  });

  it.each(STAGE_ROW_CONFIGS)('$name: every frame has opaque content and every row is grounded', (config) => {
    const pngPath = path.join(repoRoot, 'assets', 'sprites', `${config.name}.png`);
    const metaPath = path.join(repoRoot, 'assets', 'sprites', `${config.name}.json`);
    const decoded = decodePng(fs.readFileSync(pngPath));
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as {
      tile: number;
      rows: { name: string; frames: number; height?: number }[];
    };

    let originY = 0;
    for (const row of meta.rows) {
      const rowH = row.height ?? meta.tile;
      let anyBottomRowOpaque = false;
      for (let frame = 0; frame < row.frames; frame += 1) {
        const originX = frame * meta.tile;
        let opaqueCount = 0;
        for (let y = 0; y < rowH; y += 1) {
          for (let x = 0; x < meta.tile; x += 1) {
            const alpha = decoded.data[((originY + y) * decoded.width + originX + x) * 4 + 3];
            if (alpha > 0) {
              opaqueCount += 1;
              if (y === rowH - 1) anyBottomRowOpaque = true;
            }
          }
        }
        expect(opaqueCount, `${config.name}.${row.name}[${frame}] is empty`).toBeGreaterThan(0);
      }
      expect(anyBottomRowOpaque, `${config.name}.${row.name}: no frame touches tile bottom`).toBe(true);
      originY += rowH;
    }
  });
});
