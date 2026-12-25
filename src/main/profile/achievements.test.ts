import { describe, expect, it } from 'vitest';
import { evaluateAchievements } from './achievements';
import { freshProfile, recordActiveDate } from './profile-store';

describe('achievements evaluator', () => {
  it('unlocks milestone badges once and does not re-emit already unlocked badges', () => {
    let profile = freshProfile(new Date('2026-08-22T02:30:00'));
    for (let day = 1; day <= 7; day += 1) {
      profile = recordActiveDate(profile, `2026-08-${String(day).padStart(2, '0')}`);
    }

    const first = evaluateAchievements(profile, {
      hatched: true,
      level: 10,
      stage: 'teen',
      lifetimeTokens: 500_000,
      todayTokens: 25_000_000,
      now: new Date(2026, 7, 22, 2, 30),
    });

    const ids = first.newlyUnlocked.map((a) => a.id);
    expect(ids).toContain('first-hatch');
    expect(ids).toContain('first-spark');
    expect(ids).toContain('week-builder');
    expect(ids).toContain('teen-era');
    expect(ids).toContain('token-furnace');
    expect(ids).toContain('night-owl');
    expect(ids).not.toContain('month-dam-master');
    expect(ids).not.toContain('adult-beaver');

    // Second pass with same context produces zero duplicates
    const second = evaluateAchievements(first.profile, {
      hatched: true,
      level: 10,
      stage: 'teen',
      lifetimeTokens: 500_000,
      todayTokens: 25_000_000,
      now: new Date(2026, 7, 22, 2, 35),
    });
    expect(second.newlyUnlocked).toHaveLength(0);
  });

  it('unlocks 30-day and adult badges when thresholds are crossed', () => {
    let profile = freshProfile(new Date(2026, 7, 22, 14, 0));
    for (let day = 1; day <= 30; day += 1) {
      profile = recordActiveDate(profile, `2026-07-${String(day).padStart(2, '0')}`);
    }
    const result = evaluateAchievements(profile, {
      hatched: true,
      level: 25,
      stage: 'adult',
      lifetimeTokens: 100_000_000,
      todayTokens: 1_000,
      now: new Date(2026, 7, 22, 14, 0),
    });
    const ids = result.newlyUnlocked.map((a) => a.id);
    expect(ids).toContain('month-dam-master');
    expect(ids).toContain('adult-beaver');
    expect(ids).not.toContain('night-owl');
    expect(ids).not.toContain('token-furnace');
  });
});
