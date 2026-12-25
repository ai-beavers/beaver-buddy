// Pure achievement evaluator (M4/P3). Evaluates milestone badges from local
// profile + XP/usage signals without storing raw logs or user content.

import type { Stage } from '../xp/curve';
import type { PetProfile } from './profile-store';

export type AchievementId =
  | 'first-hatch'
  | 'first-spark'
  | 'week-builder'
  | 'month-dam-master'
  | 'teen-era'
  | 'adult-beaver'
  | 'token-furnace'
  | 'night-owl';

export interface AchievementDefinition {
  readonly id: AchievementId;
  readonly title: string;
  readonly description: string;
}

export const ACHIEVEMENTS: readonly AchievementDefinition[] = [
  { id: 'first-hatch', title: 'Hatched', description: 'Emerged from the beaver lodge' },
  { id: 'first-spark', title: 'First Spark', description: 'Burned your first coding-agent tokens' },
  { id: 'week-builder', title: '7 Days Active', description: 'Built with Beaver Buddy on 7 different days' },
  { id: 'month-dam-master', title: '30 Days Active', description: 'Built with Beaver Buddy on 30 different days' },
  { id: 'teen-era', title: 'Teen Era', description: 'Evolved to teenager (Level 9+)' },
  { id: 'adult-beaver', title: 'Full-Grown Dam', description: 'Reached adult beaver stage (Level 25+)' },
  { id: 'token-furnace', title: 'Token Furnace', description: 'Burned 20M+ tokens in a single day' },
  { id: 'night-owl', title: 'Night Owl', description: 'Shipped code past midnight (00:00–04:59)' },
];

export interface AchievementContext {
  readonly hatched: boolean;
  readonly level: number;
  readonly stage: Stage;
  readonly lifetimeTokens: number;
  readonly todayTokens: number;
  readonly now: Date;
}

const TOKEN_FURNACE_THRESHOLD = 20_000_000;

export function evaluateAchievements(
  profile: PetProfile,
  ctx: AchievementContext,
): { readonly profile: PetProfile; readonly newlyUnlocked: readonly AchievementDefinition[] } {
  const hour = ctx.now.getHours();
  const checks: Readonly<Record<AchievementId, boolean>> = {
    'first-hatch': ctx.hatched,
    'first-spark': ctx.lifetimeTokens > 0,
    'week-builder': profile.activeDates.length >= 7,
    'month-dam-master': profile.activeDates.length >= 30,
    'teen-era': ctx.level >= 9 || ctx.stage === 'teen' || ctx.stage === 'older-teen' || ctx.stage === 'adult',
    'adult-beaver': ctx.level >= 25 || ctx.stage === 'adult',
    'token-furnace': ctx.todayTokens >= TOKEN_FURNACE_THRESHOLD,
    'night-owl': hour >= 0 && hour < 5,
  };

  const newlyUnlocked: AchievementDefinition[] = [];
  const nextUnlocked: Record<string, string> = { ...profile.unlockedAchievements };
  const stamp = ctx.now.toISOString();

  for (const def of ACHIEVEMENTS) {
    if (!nextUnlocked[def.id] && checks[def.id]) {
      nextUnlocked[def.id] = stamp;
      newlyUnlocked.push(def);
    }
  }

  if (newlyUnlocked.length === 0) {
    return { profile, newlyUnlocked };
  }

  return {
    profile: {
      ...profile,
      unlockedAchievements: nextUnlocked,
    },
    newlyUnlocked,
  };
}
