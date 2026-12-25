// Local pet profile persistence (M4/P3): stores custom beaver name, active
// local date history (YYYY-MM-DD strings only — no raw paths or logs), and
// unlocked achievement timestamps in <userData>/profile.json via atomic writes.
// Missing or corrupt file falls back cleanly to a fresh profile without
// crashing the app.

import fs from 'node:fs';
import path from 'node:path';
import { atomicWriteFile } from '../atomic-file';

export const DEFAULT_PET_NAME = 'Beaver Buddy';
export const MAX_PET_NAME_LENGTH = 24;
const PROFILE_FILE_NAME = 'profile.json';
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface PetProfile {
  readonly schemaVersion: 1;
  readonly petName: string;
  readonly createdAtIso: string;
  /** Unique sorted YYYY-MM-DD local dates the user was active. */
  readonly activeDates: readonly string[];
  /** Map of achievementId -> ISO unlock timestamp. */
  readonly unlockedAchievements: Readonly<Record<string, string>>;
}

export function formatLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Sanitizes a user-provided pet name: strips control characters, collapses
 * surrounding whitespace, enforces length bounds. Returns null if empty.
 */
export function sanitizePetName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (cleaned.length === 0) return null;
  return cleaned.slice(0, MAX_PET_NAME_LENGTH);
}

export function freshProfile(now: Date = new Date()): PetProfile {
  return {
    schemaVersion: 1,
    petName: DEFAULT_PET_NAME,
    createdAtIso: now.toISOString(),
    activeDates: [formatLocalDateKey(now)],
    unlockedAchievements: {},
  };
}

export function recordActiveDate(profile: PetProfile, dateKey: string): PetProfile {
  if (!DATE_KEY_RE.test(dateKey)) return profile;
  if (profile.activeDates.includes(dateKey)) return profile;
  const activeDates = [...profile.activeDates, dateKey].sort();
  return { ...profile, activeDates };
}

/** Computes consecutive-day streak ending at `referenceDateKey` (or yesterday). */
export function computeActiveStreak(activeDates: readonly string[], referenceDateKey: string): number {
  const valid = new Set(activeDates.filter((d) => DATE_KEY_RE.test(d)));
  if (valid.size === 0 || !DATE_KEY_RE.test(referenceDateKey)) return 0;

  const parseKey = (key: string): Date => {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  };
  const toKey = (date: Date): string => {
    const y = date.getUTCFullYear();
    const m = String(date.getUTCMonth() + 1).padStart(2, '0');
    const d = String(date.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  let cursor = parseKey(referenceDateKey);
  if (!valid.has(toKey(cursor))) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    if (!valid.has(toKey(cursor))) return 0;
  }

  let streak = 0;
  while (valid.has(toKey(cursor))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}

function parseProfile(value: unknown, now: Date): PetProfile {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return freshProfile(now);
  }
  const obj = value as Record<string, unknown>;
  const petName = sanitizePetName(obj.petName) ?? DEFAULT_PET_NAME;
  const createdAtIso =
    typeof obj.createdAtIso === 'string' && !Number.isNaN(Date.parse(obj.createdAtIso))
      ? obj.createdAtIso
      : now.toISOString();

  const rawDates = Array.isArray(obj.activeDates) ? obj.activeDates : [];
  const activeDates = Array.from(
    new Set(rawDates.filter((d): d is string => typeof d === 'string' && DATE_KEY_RE.test(d))),
  ).sort();

  const unlockedAchievements: Record<string, string> = {};
  if (
    typeof obj.unlockedAchievements === 'object' &&
    obj.unlockedAchievements !== null &&
    !Array.isArray(obj.unlockedAchievements)
  ) {
    for (const [key, val] of Object.entries(obj.unlockedAchievements as Record<string, unknown>)) {
      if (typeof key === 'string' && key.length > 0 && typeof val === 'string') {
        unlockedAchievements[key] = val;
      }
    }
  }

  return {
    schemaVersion: 1,
    petName,
    createdAtIso,
    activeDates,
    unlockedAchievements,
  };
}

export function loadProfile(stateDir: string, now: Date = new Date()): PetProfile {
  const filePath = path.join(stateDir, PROFILE_FILE_NAME);
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return parseProfile(parsed, now);
  } catch {
    return freshProfile(now);
  }
}

export async function saveProfile(stateDir: string, profile: PetProfile): Promise<void> {
  await atomicWriteFile(stateDir, PROFILE_FILE_NAME, JSON.stringify(profile, null, 2));
}
