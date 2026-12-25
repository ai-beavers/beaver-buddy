import { describe, expect, it, vi } from 'vitest';
import type { IpcMainInvokeEvent } from 'electron';
import {
  isValidationError,
  PLAYABLE_ANIMATIONS,
  validatePlayAnimationInput,
  validateSaveProfileInput,
  validateToggleHooksInput,
} from './settings-validate';
import { createSettingsHandlers, type SettingsWindowDeps } from './settings-window';

vi.mock('electron', () => ({
  app: { getAppPath: () => '/app' },
  ipcMain: { handle: vi.fn() },
  screen: { getPrimaryDisplay: () => ({ workAreaSize: { width: 1920, height: 1080 } }) },
  BrowserWindow: vi.fn(),
}));

vi.mock('../hardening', () => ({ applyWindowHardening: vi.fn() }));
vi.mock('./secrets', () => ({
  setSecret: vi.fn().mockResolvedValue(undefined),
  deleteSecret: vi.fn().mockResolvedValue(undefined),
}));

describe('extended settings validators', () => {
  it('accepts every allowlisted animation and rejects unknown ones or extra fields', () => {
    for (const animation of PLAYABLE_ANIMATIONS) {
      expect(validatePlayAnimationInput({ animation })).toEqual({ animation });
    }
    expect(isValidationError(validatePlayAnimationInput({ animation: 'fly-to-moon' }))).toBe(true);
    expect(isValidationError(validatePlayAnimationInput({ animation: 'work', extra: 1 }))).toBe(true);
    expect(isValidationError(validatePlayAnimationInput(null))).toBe(true);
  });

  it('validates petName cleanly and enforces length and non-empty rules', () => {
    expect(validateSaveProfileInput({ petName: '  Sir Chomp  ' })).toEqual({ petName: 'Sir Chomp' });
    expect(isValidationError(validateSaveProfileInput({ petName: '   ' }))).toBe(true);
    expect(isValidationError(validateSaveProfileInput({ petName: 'x'.repeat(25) }))).toBe(true);
    expect(isValidationError(validateSaveProfileInput({ petName: 42 }))).toBe(true);
    expect(isValidationError(validateSaveProfileInput({ petName: 'Ok', extra: true }))).toBe(true);
  });

  it('validates toggleHooks strictly as a boolean with optional supported agent', () => {
    expect(validateToggleHooksInput({ enabled: true })).toEqual({ enabled: true });
    expect(validateToggleHooksInput({ enabled: false })).toEqual({ enabled: false });
    expect(validateToggleHooksInput({ enabled: true, agent: 'codex' })).toEqual({ enabled: true, agent: 'codex' });
    expect(validateToggleHooksInput({ enabled: false, agent: 'opencode' })).toEqual({ enabled: false, agent: 'opencode' });
    expect(isValidationError(validateToggleHooksInput({ enabled: true, agent: 'unknown-cli' }))).toBe(true);
    expect(isValidationError(validateToggleHooksInput({ enabled: 'yes' }))).toBe(true);
    expect(isValidationError(validateToggleHooksInput({ enabled: true, extra: 1 }))).toBe(true);
  });
});

describe('extended settings handlers', () => {
  const fakeEvent = {} as IpcMainInvokeEvent;

  function makeDeps(overrides: Partial<SettingsWindowDeps> = {}): SettingsWindowDeps {
    return {
      stateDir: '/unused',
      keychainService: 'svc',
      getSettings: () => ({
        mode: 'tokens',
        stripeConnected: false,
        revenuecatConnected: false,
        claudeEnabled: false,
        codexEnabled: false,
      }),
      getXpState: () => ({
        xp: 0,
        level: 1,
        stage: 'baby',
        currentLevelXp: 0,
        nextLevelXp: 469,
        lastSeenByModel: {},
      }),
      onSettingsChanged: vi.fn(),
      onForceWork: vi.fn(),
      getUsageSources: () => ({
        claude: { enabled: false, logsFound: false, connected: false, lifetimeTokens: 0, todayTokens: 0 },
        codex: { enabled: false, logsFound: false, connected: false, lifetimeTokens: 0, todayTokens: 0 },
      }),
      onUsageEnabledChanged: vi.fn(),
      ...overrides,
    };
  }

  it('authorizes and forwards playAnimation, saveProfile, and toggleHooks', async () => {
    const onPlayAnimation = vi.fn();
    const onSavePetName = vi.fn();
    const onToggleHooks = vi.fn(() => ({ installed: true, aggregateState: 'idle', activeSessions: 0 }));

    const handlers = createSettingsHandlers(
      makeDeps({ onPlayAnimation, onSavePetName, onToggleHooks }),
      () => true,
    );

    expect(handlers.playAnimation(fakeEvent, { animation: 'watering' })).toEqual({
      ok: true,
      animation: 'watering',
    });
    expect(onPlayAnimation).toHaveBeenCalledWith('watering');

    expect(await handlers.saveProfile(fakeEvent, { petName: 'Timber' })).toEqual({
      ok: true,
      petName: 'Timber',
    });
    expect(onSavePetName).toHaveBeenCalledWith('Timber');

    expect(await handlers.toggleHooks(fakeEvent, { enabled: true })).toEqual({
      ok: true,
      hooks: { installed: true, aggregateState: 'idle', activeSessions: 0 },
    });
    expect(onToggleHooks).toHaveBeenCalledWith(true);
  });

  it('blocks unauthorized callers on all new handlers', async () => {
    const handlers = createSettingsHandlers(makeDeps(), () => false);
    expect(handlers.playAnimation(fakeEvent, { animation: 'drink' })).toEqual({
      ok: false,
      error: 'unauthorized',
    });
    expect(await handlers.saveProfile(fakeEvent, { petName: 'Timber' })).toEqual({
      ok: false,
      error: 'unauthorized',
    });
    expect(await handlers.toggleHooks(fakeEvent, { enabled: true })).toEqual({
      ok: false,
      error: 'unauthorized',
    });
  });
});
