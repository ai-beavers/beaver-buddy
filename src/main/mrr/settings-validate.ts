// Strict validation for the settings:save / settings:disconnect renderer ->
// main IPC (the app's first renderer-originated channel): a closed field
// set, length caps, and charset sanity. Runs in main regardless of what the
// renderer UI already disables — the renderer is never trusted.

import { USAGE_SOURCE_IDS, type UsageSourceId } from '../usage/sources';

export const MAX_FIELD_LEN = 200;
const PRINTABLE_ASCII = /^[\x20-\x7E]*$/;

export interface ValidationError {
  readonly error: string;
}

export interface ValidatedSave {
  readonly stripeKey: string | null;
  readonly revenuecatKey: string | null;
  readonly revenuecatProjectId: string | null;
  readonly mode: 'tokens' | 'mrr' | null;
}

export interface ValidatedDisconnect {
  readonly target: 'stripe' | 'revenuecat' | UsageSourceId;
}

export function isValidationError(value: unknown): value is ValidationError {
  return typeof value === 'object' && value !== null && 'error' in value;
}

// Empty string is treated the same as "field not provided" — an untouched
// input never overwrites an already-connected key.
function readField(obj: Record<string, unknown>, name: string): string | null | ValidationError {
  const value = obj[name];
  if (value === undefined) return null;
  if (typeof value !== 'string') return { error: `${name} must be a string` };
  if (value.length > MAX_FIELD_LEN) return { error: `${name} exceeds ${MAX_FIELD_LEN} characters` };
  if (!PRINTABLE_ASCII.test(value)) return { error: `${name} contains invalid characters` };
  return value.length > 0 ? value : null;
}

const SAVE_FIELDS: readonly string[] = ['stripeKey', 'revenuecatKey', 'revenuecatProjectId', 'mode'];

export function validateSaveInput(input: unknown): ValidatedSave | ValidationError {
  if (typeof input !== 'object' || input === null) return { error: 'payload must be an object' };
  const obj = input as Record<string, unknown>;

  for (const key of Object.keys(obj)) {
    if (!SAVE_FIELDS.includes(key)) return { error: `unexpected field: ${key}` };
  }

  const stripeKey = readField(obj, 'stripeKey');
  if (isValidationError(stripeKey)) return stripeKey;
  const revenuecatKey = readField(obj, 'revenuecatKey');
  if (isValidationError(revenuecatKey)) return revenuecatKey;
  const revenuecatProjectId = readField(obj, 'revenuecatProjectId');
  if (isValidationError(revenuecatProjectId)) return revenuecatProjectId;

  if (Boolean(revenuecatKey) !== Boolean(revenuecatProjectId)) {
    return { error: 'revenuecat requires both an API key and a project id' };
  }

  const modeRaw = obj.mode;
  let mode: 'tokens' | 'mrr' | null = null;
  if (modeRaw !== undefined) {
    if (modeRaw !== 'tokens' && modeRaw !== 'mrr') return { error: 'mode must be "tokens" or "mrr"' };
    mode = modeRaw;
  }

  return { stripeKey, revenuecatKey, revenuecatProjectId, mode };
}

export function validateDisconnectInput(input: unknown): ValidatedDisconnect | ValidationError {
  if (typeof input !== 'object' || input === null) return { error: 'payload must be an object' };
  const target = (input as Record<string, unknown>).target;
  if (target === 'stripe' || target === 'revenuecat' || USAGE_SOURCE_IDS.includes(target as UsageSourceId)) {
    return { target: target as ValidatedDisconnect['target'] };
  }
  return { error: 'target must be a supported connection target' };
}

export interface ValidatedConnectUsage {
  readonly target: UsageSourceId;
}

export function validateConnectUsageInput(input: unknown): ValidatedConnectUsage | ValidationError {
  if (typeof input !== 'object' || input === null) return { error: 'payload must be an object' };
  const obj = input as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (key !== 'target') return { error: `unexpected field: ${key}` };
  }
  const target = obj.target;
  if (!USAGE_SOURCE_IDS.includes(target as UsageSourceId)) return { error: 'target must be a supported usage source' };
  return { target: target as UsageSourceId };
}

export const PLAYABLE_ANIMATIONS = [
  'work',
  'drink',
  'sleep',
  'stretch',
  'exercise',
  'stickPlay',
  'brainrot',
  'watering',
  'toilet',
  'wave',
  'speak',
  'shakeDry',
  'reading',
  'party',
  'sleepDeprived',
  'attentionSign',
] as const;

export type PlayableAnimationId = (typeof PLAYABLE_ANIMATIONS)[number];

export function validatePlayAnimationInput(
  input: unknown,
): { readonly animation: PlayableAnimationId } | ValidationError {
  if (typeof input !== 'object' || input === null) return { error: 'payload must be an object' };
  const obj = input as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (key !== 'animation') return { error: `unexpected field: ${key}` };
  }
  const anim = obj.animation;
  if (typeof anim !== 'string' || !PLAYABLE_ANIMATIONS.includes(anim as PlayableAnimationId)) {
    return { error: 'animation must be a supported animation id' };
  }
  return { animation: anim as PlayableAnimationId };
}

export function validateSaveProfileInput(
  input: unknown,
): { readonly petName: string } | ValidationError {
  if (typeof input !== 'object' || input === null) return { error: 'payload must be an object' };
  const obj = input as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (key !== 'petName') return { error: `unexpected field: ${key}` };
  }
  if (typeof obj.petName !== 'string') return { error: 'petName must be a string' };
  const cleaned = obj.petName.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (cleaned.length === 0) return { error: 'petName must not be empty' };
  if (cleaned.length > 24) return { error: 'petName must be at most 24 characters' };
  return { petName: cleaned };
}

export function validateToggleHooksInput(
  input: unknown,
): { readonly enabled: boolean; readonly agent?: UsageSourceId } | ValidationError {
  if (typeof input !== 'object' || input === null) return { error: 'payload must be an object' };
  const obj = input as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (key !== 'enabled' && key !== 'agent') return { error: `unexpected field: ${key}` };
  }
  if (typeof obj.enabled !== 'boolean') return { error: 'enabled must be a boolean' };
  if (obj.agent !== undefined) {
    if (typeof obj.agent !== 'string' || !USAGE_SOURCE_IDS.includes(obj.agent as UsageSourceId)) {
      return { error: 'agent must be a supported coding agent id' };
    }
    return { enabled: obj.enabled, agent: obj.agent as UsageSourceId };
  }
  return { enabled: obj.enabled };
}
