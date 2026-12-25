import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { stageForLevel, type Stage } from './xp/curve';
import { capabilities } from '../renderer/stage-capabilities';

const repoRoot = path.resolve(__dirname, '../..');
const mapPath = path.join(repoRoot, 'assets', 'character-map.json');

interface CharacterMapStage {
  stage: Stage;
  displayName: string;
  minLevel: number;
  maxLevel: number | null;
  spriteSheet: string;
  spriteMeta: string;
  capabilities: {
    canGrab: boolean;
    canType: boolean;
    canToiletRoutine: boolean;
    canActivities: boolean;
    canBasicActivities: boolean;
    canSpeak: boolean;
    roamPace: number;
  };
  animations: string[];
}

interface CharacterMap {
  version: number;
  tilePx: number;
  fps: number;
  stages: CharacterMapStage[];
  props: {
    lodge: { spriteSheet: string; spriteMeta: string; tilePx: number; scale: number };
    treeStages: Array<{ stage: number; spriteSheet: string; spriteMeta: string }>;
  };
}

describe('assets/character-map.json (M4/P4 declarative map)', () => {
  it('covers all 5 life stages continuously and agrees with curve.ts and stage-capabilities.ts', () => {
    const map = JSON.parse(fs.readFileSync(mapPath, 'utf8')) as CharacterMap;
    expect(map.version).toBe(1);
    expect(map.tilePx).toBe(96);
    expect(map.stages.map((s) => s.stage)).toEqual([
      'baby',
      'young-baby',
      'teen',
      'older-teen',
      'adult',
    ]);

    for (const entry of map.stages) {
      // Level mapping matches curve.ts
      expect(stageForLevel(entry.minLevel)).toBe(entry.stage);
      if (entry.maxLevel !== null) {
        expect(stageForLevel(entry.maxLevel)).toBe(entry.stage);
      } else {
        expect(stageForLevel(100)).toBe(entry.stage);
      }

      // Capabilities match runtime stage-capabilities.ts
      const runtimeCaps = capabilities(entry.stage);
      expect(entry.capabilities).toEqual({
        canGrab: runtimeCaps.canGrab,
        canType: runtimeCaps.canType,
        canToiletRoutine: runtimeCaps.canToiletRoutine,
        canActivities: runtimeCaps.canActivities,
        canBasicActivities: runtimeCaps.canBasicActivities,
        canSpeak: runtimeCaps.canSpeak,
        roamPace: runtimeCaps.roamPace,
      });

      // Sprite sheet and meta files exist and match listed animation rows exactly
      const sheetFile = path.join(repoRoot, entry.spriteSheet);
      const metaFile = path.join(repoRoot, entry.spriteMeta);
      expect(fs.existsSync(sheetFile), `missing ${entry.spriteSheet}`).toBe(true);
      expect(fs.existsSync(metaFile), `missing ${entry.spriteMeta}`).toBe(true);

      const meta = JSON.parse(fs.readFileSync(metaFile, 'utf8')) as {
        rows: Array<{ name: string; frames: number }>;
      };
      expect(meta.rows.map((r) => r.name)).toEqual(entry.animations);

      // Capability/row consistency invariants
      if (entry.capabilities.canGrab) {
        expect(entry.animations).toContain('struggle');
        expect(entry.animations).toContain('parachute-wind');
        expect(entry.animations).toContain('land');
      }
      if (entry.capabilities.canType) {
        expect(entry.animations).toContain('type');
      }
      if (entry.capabilities.canBasicActivities) {
        expect(entry.animations).toContain('wave');
        expect(entry.animations).toContain('sleep');
        expect(entry.animations).toContain('stretch');
      }
      if (entry.capabilities.canSpeak) {
        expect(entry.animations).toContain('speak');
      }
    }

    // Props exist on disk
    expect(fs.existsSync(path.join(repoRoot, map.props.lodge.spriteSheet))).toBe(true);
    expect(fs.existsSync(path.join(repoRoot, map.props.lodge.spriteMeta))).toBe(true);
    expect(map.props.treeStages).toHaveLength(3);
    for (const tree of map.props.treeStages) {
      expect(fs.existsSync(path.join(repoRoot, tree.spriteSheet))).toBe(true);
      expect(fs.existsSync(path.join(repoRoot, tree.spriteMeta))).toBe(true);
    }
  });
});
