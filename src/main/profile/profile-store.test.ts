import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  computeActiveStreak,
  DEFAULT_PET_NAME,
  freshProfile,
  loadProfile,
  MAX_PET_NAME_LENGTH,
  recordActiveDate,
  sanitizePetName,
  saveProfile,
} from './profile-store';

describe('profile-store', () => {
  let stateDir: string;

  beforeEach(() => {
    stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-profile-'));
  });

  afterEach(() => {
    fs.rmSync(stateDir, { recursive: true, force: true });
  });

  it('sanitizes pet names safely and rejects empty/whitespace-only inputs', () => {
    expect(sanitizePetName('  Woody  ')).toBe('Woody');
    expect(sanitizePetName('Chomp\n\t\x00Beaver')).toBe('ChompBeaver');
    expect(sanitizePetName('   ')).toBeNull();
    expect(sanitizePetName(123)).toBeNull();
    expect(sanitizePetName('a'.repeat(50))?.length).toBe(MAX_PET_NAME_LENGTH);
  });

  it('persists and reloads profile via atomicWriteFile, recovering cleanly from corrupt files', async () => {
    const now = new Date('2026-08-22T12:00:00Z');
    let profile = freshProfile(now);
    profile = { ...recordActiveDate(profile, '2026-08-21'), petName: 'Damian' };
    await saveProfile(stateDir, profile);

    const loaded = loadProfile(stateDir, now);
    expect(loaded.petName).toBe('Damian');
    expect(loaded.activeDates).toEqual(['2026-08-21', '2026-08-22']);

    fs.writeFileSync(path.join(stateDir, 'profile.json'), '{not-valid-json', 'utf8');
    const recovered = loadProfile(stateDir, now);
    expect(recovered.petName).toBe(DEFAULT_PET_NAME);
  });

  it('computes active day streaks accurately including yesterday grace and gaps', () => {
    expect(computeActiveStreak(['2026-08-20', '2026-08-21', '2026-08-22'], '2026-08-22')).toBe(3);
    // Yesterday active, today not yet logged -> streak still alive
    expect(computeActiveStreak(['2026-08-20', '2026-08-21'], '2026-08-22')).toBe(2);
    // Gap breaks streak
    expect(computeActiveStreak(['2026-08-18', '2026-08-20', '2026-08-22'], '2026-08-22')).toBe(1);
    // Old activity only -> 0
    expect(computeActiveStreak(['2026-08-10'], '2026-08-22')).toBe(0);
  });
});
