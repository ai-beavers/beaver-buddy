import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  emptyDailyUsageStore,
  loadDailyUsageStore,
  mergeTotalsIntoDailyStore,
  saveDailyUsageStore,
} from './daily-store';
import { aggregate } from './totals';

describe('daily-store (M4/P1 WAVE-2)', () => {
  let stateDir: string;

  beforeEach(() => {
    stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-daily-'));
  });

  afterEach(() => {
    fs.rmSync(stateDir, { recursive: true, force: true });
  });

  it('persists daily per-model real input/output tokens (no cache) and preserves history after log rotation', async () => {
    const day1 = new Date(2026, 7, 20, 10, 0).getTime();
    const day2 = new Date(2026, 7, 21, 15, 0).getTime();

    const firstTotals = aggregate([
      {
        timestampMs: day1,
        inputTokens: 1000,
        outputTokens: 500,
        cacheCreationTokens: 99999,
        cacheReadTokens: 88888,
        model: 'claude-sonnet-4-6',
      },
      {
        timestampMs: day2,
        inputTokens: 2000,
        outputTokens: 800,
        cacheCreationTokens: 0,
        cacheReadTokens: 0,
        model: 'gpt-5',
      },
    ]);

    const merged1 = mergeTotalsIntoDailyStore(emptyDailyUsageStore(), firstTotals);
    expect(merged1.changed).toBe(true);
    await saveDailyUsageStore(stateDir, merged1.store);

    const reloaded = loadDailyUsageStore(stateDir);
    expect(reloaded.byDayByModel['2026-08-20']['claude-sonnet-4-6']).toEqual({
      inputTokens: 1000,
      outputTokens: 500,
    });
    expect(reloaded.byDayByModel['2026-08-21']['gpt-5']).toEqual({
      inputTokens: 2000,
      outputTokens: 800,
    });

    // Simulate log rotation where day1 log disappears and day2 grows
    const afterRotation = aggregate([
      {
        timestampMs: day2,
        inputTokens: 2500,
        outputTokens: 1200,
        cacheCreationTokens: 0,
        cacheReadTokens: 0,
        model: 'gpt-5',
      },
    ]);
    const merged2 = mergeTotalsIntoDailyStore(reloaded, afterRotation);
    expect(merged2.changed).toBe(true);
    expect(merged2.store.byDayByModel['2026-08-20']['claude-sonnet-4-6']).toEqual({
      inputTokens: 1000,
      outputTokens: 500,
    });
    expect(merged2.store.byDayByModel['2026-08-21']['gpt-5']).toEqual({
      inputTokens: 2500,
      outputTokens: 1200,
    });

    // Re-merging identical data reports changed = false
    const merged3 = mergeTotalsIntoDailyStore(merged2.store, afterRotation);
    expect(merged3.changed).toBe(false);
  });

  it('recovers cleanly from corrupt JSON on disk', () => {
    fs.writeFileSync(path.join(stateDir, 'daily-usage.json'), 'corrupt{', 'utf8');
    const loaded = loadDailyUsageStore(stateDir);
    expect(loaded.byDayByModel).toEqual({});
  });
});
