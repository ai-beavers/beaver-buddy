// Durable daily per-model token aggregate store (M4/P1 WAVE-2).
// Persists ONLY date -> model -> { inputTokens, outputTokens } counts in
// <userData>/daily-usage.json via atomicWriteFile. Strictly excludes cache
// tokens, file paths, prompts, and raw log lines. Uses high-water-mark merging
// per (date, model) so log rotation or deletion never loses historical days.

import fs from 'node:fs';
import path from 'node:path';
import { atomicWriteFile } from '../atomic-file';
import type { ModelTotals, UsageTotals } from './totals';

const DAILY_STORE_FILE = 'daily-usage.json';
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface DailyUsageStore {
  readonly schemaVersion: 1;
  readonly updatedAtIso: string;
  readonly byDayByModel: Readonly<Record<string, Readonly<Record<string, ModelTotals>>>>;
}

export function emptyDailyUsageStore(now: Date = new Date()): DailyUsageStore {
  return {
    schemaVersion: 1,
    updatedAtIso: now.toISOString(),
    byDayByModel: {},
  };
}

function isValidModelTotals(value: unknown): value is ModelTotals {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const b = value as Record<string, unknown>;
  return (
    typeof b.inputTokens === 'number' &&
    Number.isFinite(b.inputTokens) &&
    b.inputTokens >= 0 &&
    typeof b.outputTokens === 'number' &&
    Number.isFinite(b.outputTokens) &&
    b.outputTokens >= 0
  );
}

export function loadDailyUsageStore(stateDir: string, now: Date = new Date()): DailyUsageStore {
  const filePath = path.join(stateDir, DAILY_STORE_FILE);
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return emptyDailyUsageStore(now);
    }
    const obj = parsed as Record<string, unknown>;
    const rawDays = obj.byDayByModel;
    if (typeof rawDays !== 'object' || rawDays === null || Array.isArray(rawDays)) {
      return emptyDailyUsageStore(now);
    }

    const byDayByModel: Record<string, Record<string, ModelTotals>> = {};
    for (const [day, models] of Object.entries(rawDays as Record<string, unknown>)) {
      if (!DATE_KEY_RE.test(day) || typeof models !== 'object' || models === null || Array.isArray(models)) {
        continue;
      }
      const cleanModels: Record<string, ModelTotals> = {};
      for (const [model, bucket] of Object.entries(models as Record<string, unknown>)) {
        if (typeof model === 'string' && model.length > 0 && isValidModelTotals(bucket)) {
          cleanModels[model] = {
            inputTokens: Math.floor(bucket.inputTokens),
            outputTokens: Math.floor(bucket.outputTokens),
          };
        }
      }
      if (Object.keys(cleanModels).length > 0) {
        byDayByModel[day] = cleanModels;
      }
    }

    return {
      schemaVersion: 1,
      updatedAtIso: typeof obj.updatedAtIso === 'string' ? obj.updatedAtIso : now.toISOString(),
      byDayByModel,
    };
  } catch {
    return emptyDailyUsageStore(now);
  }
}

/**
 * Merges live UsageTotals into the durable daily store using per-(day, model)
 * high-water marks so rotated/deleted logs never lose historical totals.
 */
export function mergeTotalsIntoDailyStore(
  store: DailyUsageStore,
  totals: UsageTotals,
  now: Date = new Date(),
): { readonly store: DailyUsageStore; readonly changed: boolean } {
  const nextDays: Record<string, Record<string, ModelTotals>> = {};
  for (const [day, models] of Object.entries(store.byDayByModel)) {
    nextDays[day] = { ...models };
  }

  let changed = false;

  if (!totals.dailyByModel) {
    return { store, changed: false };
  }

  for (const [day, modelMap] of totals.dailyByModel.entries()) {
    if (!DATE_KEY_RE.test(day)) continue;
    const existingDay = nextDays[day] ? { ...nextDays[day] } : {};
    let dayChanged = false;

    for (const [model, liveBucket] of modelMap.entries()) {
      const prev = existingDay[model] ?? { inputTokens: 0, outputTokens: 0 };
      const inputTokens = Math.max(prev.inputTokens, Math.floor(liveBucket.inputTokens));
      const outputTokens = Math.max(prev.outputTokens, Math.floor(liveBucket.outputTokens));
      if (inputTokens !== prev.inputTokens || outputTokens !== prev.outputTokens) {
        existingDay[model] = { inputTokens, outputTokens };
        dayChanged = true;
      }
    }

    if (dayChanged) {
      nextDays[day] = existingDay;
      changed = true;
    }
  }

  if (!changed) {
    return { store, changed: false };
  }

  return {
    store: {
      schemaVersion: 1,
      updatedAtIso: now.toISOString(),
      byDayByModel: nextDays,
    },
    changed: true,
  };
}

export async function saveDailyUsageStore(stateDir: string, store: DailyUsageStore): Promise<void> {
  await atomicWriteFile(stateDir, DAILY_STORE_FILE, JSON.stringify(store, null, 2));
}
