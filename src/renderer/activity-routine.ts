// Pure tick sequencer for the adult idle-activity routines (M5 P1–P8, P10).
// Mirrors toilet-routine.ts: each activity defines an ordered sequence of
// sprite-sheet steps with explicit durations. Multi-step routines (sleep ->
// stretch, throw-stick -> collect-sticks) chain smoothly without needing
// extra top-level roam phases.

import {
  ACTIVITY_BRAINROT_DURATION_S,
  ACTIVITY_COLLECT_STICKS_DURATION_S,
  ACTIVITY_DRINK_DURATION_S,
  ACTIVITY_EXERCISE_DURATION_S,
  ACTIVITY_SLEEP_DURATION_S,
  ACTIVITY_STRETCH_DURATION_S,
  ACTIVITY_THROW_STICK_DURATION_S,
  ACTIVITY_WATERING_DURATION_S,
  ACTIVITY_WAVE_DURATION_S,
} from './pet-config.js';

export type ActivityKind =
  | 'drink'
  | 'sleep'
  | 'stretch'
  | 'exercise'
  | 'stickPlay'
  | 'brainrot'
  | 'watering'
  | 'wave';

export type ActivityAnim =
  | 'drink'
  | 'sleep'
  | 'stretch'
  | 'exercise'
  | 'throw-stick'
  | 'collect-sticks'
  | 'brainrot'
  | 'watering'
  | 'wave';

interface ActivityStep {
  readonly anim: ActivityAnim;
  readonly durationS: number;
  readonly loop: boolean;
}

const ACTIVITY_STEPS: Readonly<Record<ActivityKind, readonly ActivityStep[]>> = {
  drink: [{ anim: 'drink', durationS: ACTIVITY_DRINK_DURATION_S, loop: true }],
  sleep: [
    { anim: 'sleep', durationS: ACTIVITY_SLEEP_DURATION_S, loop: true },
    { anim: 'stretch', durationS: ACTIVITY_STRETCH_DURATION_S, loop: false },
  ],
  stretch: [{ anim: 'stretch', durationS: ACTIVITY_STRETCH_DURATION_S, loop: false }],
  exercise: [{ anim: 'exercise', durationS: ACTIVITY_EXERCISE_DURATION_S, loop: true }],
  stickPlay: [
    { anim: 'throw-stick', durationS: ACTIVITY_THROW_STICK_DURATION_S, loop: false },
    { anim: 'collect-sticks', durationS: ACTIVITY_COLLECT_STICKS_DURATION_S, loop: true },
  ],
  brainrot: [{ anim: 'brainrot', durationS: ACTIVITY_BRAINROT_DURATION_S, loop: true }],
  watering: [{ anim: 'watering', durationS: ACTIVITY_WATERING_DURATION_S, loop: true }],
  wave: [{ anim: 'wave', durationS: ACTIVITY_WAVE_DURATION_S, loop: false }],
};

export const ACTIVITY_KINDS: readonly ActivityKind[] = [
  'drink',
  'sleep',
  'stretch',
  'exercise',
  'stickPlay',
  'brainrot',
  'watering',
  'wave',
];

export interface ActivityRoutineState {
  readonly kind: ActivityKind;
  readonly stepIndex: number;
  readonly elapsedS: number;
  readonly done: boolean;
}

export function requiredRowsForActivity(kind: ActivityKind): readonly ActivityAnim[] {
  return ACTIVITY_STEPS[kind].map((step) => step.anim);
}

export function startActivityRoutine(kind: ActivityKind): ActivityRoutineState {
  return { kind, stepIndex: 0, elapsedS: 0, done: false };
}

export function currentActivityStep(state: ActivityRoutineState): ActivityStep | null {
  if (state.done) return null;
  const steps = ACTIVITY_STEPS[state.kind];
  return steps[state.stepIndex] ?? null;
}

export function activityRoutineAnim(state: ActivityRoutineState): ActivityAnim | null {
  return currentActivityStep(state)?.anim ?? null;
}

export function tickActivityRoutine(state: ActivityRoutineState, dtSeconds: number): ActivityRoutineState {
  if (state.done) return state;
  const step = currentActivityStep(state);
  if (!step) {
    return { ...state, done: true };
  }
  const elapsedS = state.elapsedS + Math.max(0, dtSeconds);
  // Epsilon mirrors toilet-routine.ts so 0.1s slices summing to 0.9999999999
  // advance on the expected tick instead of stalling one frame.
  if (elapsedS + 1e-6 >= step.durationS) {
    const nextIndex = state.stepIndex + 1;
    const steps = ACTIVITY_STEPS[state.kind];
    if (nextIndex >= steps.length) {
      return { ...state, stepIndex: steps.length, elapsedS: 0, done: true };
    }
    return { ...state, stepIndex: nextIndex, elapsedS: 0, done: false };
  }
  return { ...state, elapsedS };
}

/** Frame index for the current activity step (looping or clamped one-shot). */
export function activityRoutineFrameIndex(
  state: ActivityRoutineState,
  fps: number,
  frames: number,
): number {
  if (frames <= 0) return 0;
  const step = currentActivityStep(state);
  if (!step) return 0;
  const raw = Math.floor(state.elapsedS * fps);
  if (step.loop) {
    return ((raw % frames) + frames) % frames;
  }
  return Math.min(Math.max(raw, 0), frames - 1);
}
