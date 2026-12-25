// Stage-capabilities mapping: what each life stage can do. This is the
// single source of truth for stage-dependent behaviour — mirrored declaratively
// by assets/character-map.json (M4/P4) and verified by character-map.test.ts.
//
// The module is pure data (no canvas/DOM); the renderer queries it at
// runtime instead of hard-coding stage names.

import type { Stage } from './sprites.js';

export interface StageCapabilities {
  readonly stage: Stage;
  // Can the user grab the beaver and trigger the parachute-drop interaction?
  readonly canGrab: boolean;
  // Does this stage have a 'type' animation row (coding/working)?
  readonly canType: boolean;
  // Does this stage have the toilet+newspaper+recovery gag rows?
  readonly canToiletRoutine: boolean;
  // Does this stage have the full extended adult idle activity rows (drink,
  // exercise, stickPlay, brainrot, watering, speak, shakeDry)?
  readonly canActivities: boolean;
  // Does this stage have basic idle activity rows (wave, sleep, stretch)?
  readonly canBasicActivities: boolean;
  // Does this stage have a 'speak' row to animate mouth movement during quips?
  readonly canSpeak: boolean;
  // Movement pace multiplier (1.0 = normal). baby moves slower, older-teen / adult faster.
  readonly roamPace: number;
}

const CAPABILITIES: Record<Stage, StageCapabilities> = {
  baby:         { stage: 'baby',        canGrab: true, canType: false, canToiletRoutine: false, canActivities: false, canBasicActivities: false, canSpeak: false, roamPace: 0.7 },
  'young-baby': { stage: 'young-baby',  canGrab: true, canType: false, canToiletRoutine: false, canActivities: false, canBasicActivities: true,  canSpeak: false, roamPace: 0.85 },
  teen:         { stage: 'teen',        canGrab: true, canType: true,  canToiletRoutine: false, canActivities: false, canBasicActivities: true,  canSpeak: false, roamPace: 1.0 },
  'older-teen': { stage: 'older-teen',  canGrab: true, canType: true,  canToiletRoutine: false, canActivities: false, canBasicActivities: true,  canSpeak: false, roamPace: 1.15 },
  adult:        { stage: 'adult',       canGrab: true, canType: true,  canToiletRoutine: true,  canActivities: true,  canBasicActivities: true,  canSpeak: true,  roamPace: 1.25 },
};

export function capabilities(stage: Stage): StageCapabilities {
  return CAPABILITIES[stage];
}
