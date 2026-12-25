import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  AGENT_ATTENTION_CHANNEL,
  EASTER_EGG_EVENT_CHANNEL,
  HATCH_START_CHANNEL,
  INPUT_CAPTURE_MODE_CHANNEL,
  PAUSE_CHANGED_CHANNEL,
  PET_CHANGED_CHANNEL,
  PLAY_ANIMATION_CHANNEL,
  QUIP_CHANGED_CHANNEL,
  FORCE_WORK_CHANNEL,
  SETTINGS_DISCONNECT_CHANNEL,
  SETTINGS_PLAY_ANIMATION_CHANNEL,
  SETTINGS_READ_STATUS_CHANNEL,
  SETTINGS_SAVE_CHANNEL,
  SETTINGS_SAVE_PROFILE_CHANNEL,
  SETTINGS_TOGGLE_HOOKS_CHANNEL,
  SETTINGS_CONNECT_USAGE_CHANNEL,
  SETTINGS_FORCE_WORK_CHANNEL,
} from './ipc-channels';

// preload.ts runs sandboxed and cannot require sibling modules, so it carries
// a hand-synced copy of each channel literal instead of importing them. The
// preload also can't be imported under vitest (it needs Electron's
// contextBridge), so the honest check is a source-text assertion: this test
// fails if any literal ever drifts.
describe('ipc-channels drift guard', () => {
  const source = readFileSync('src/main/preload.ts', 'utf8');

  it('preload.ts hand-synced channel literal matches PAUSE_CHANGED_CHANNEL', () => {
    const match = source.match(/const PAUSE_CHANGED_CHANNEL = '([^']*)'/);
    expect(match?.[1]).toBe(PAUSE_CHANGED_CHANNEL);
  });

  it('preload.ts hand-synced channel literal matches PET_CHANGED_CHANNEL', () => {
    const match = source.match(/const PET_CHANGED_CHANNEL = '([^']*)'/);
    expect(match?.[1]).toBe(PET_CHANGED_CHANNEL);
  });

  it('preload.ts hand-synced channel literal matches HATCH_START_CHANNEL', () => {
    const match = source.match(/const HATCH_START_CHANNEL = '([^']*)'/);
    expect(match?.[1]).toBe(HATCH_START_CHANNEL);
  });

  it('preload.ts hand-synced channel literal matches INPUT_CAPTURE_MODE_CHANNEL', () => {
    const match = source.match(/const INPUT_CAPTURE_MODE_CHANNEL = '([^']*)'/);
    expect(match?.[1]).toBe(INPUT_CAPTURE_MODE_CHANNEL);
  });

  it('preload.ts hand-synced channel literal matches QUIP_CHANGED_CHANNEL', () => {
    const match = source.match(/const QUIP_CHANGED_CHANNEL = '([^']*)'/);
    expect(match?.[1]).toBe(QUIP_CHANGED_CHANNEL);
  });

  it('preload.ts hand-synced channel literal matches FORCE_WORK_CHANNEL', () => {
    const match = source.match(/const FORCE_WORK_CHANNEL = '([^']*)'/);
    expect(match?.[1]).toBe(FORCE_WORK_CHANNEL);
  });

  it('preload.ts hand-synced channel literal matches PLAY_ANIMATION_CHANNEL', () => {
    const match = source.match(/const PLAY_ANIMATION_CHANNEL = '([^']*)'/);
    expect(match?.[1]).toBe(PLAY_ANIMATION_CHANNEL);
  });

  it('preload.ts hand-synced channel literal matches AGENT_ATTENTION_CHANNEL', () => {
    const match = source.match(/const AGENT_ATTENTION_CHANNEL = '([^']*)'/);
    expect(match?.[1]).toBe(AGENT_ATTENTION_CHANNEL);
  });

  it('preload.ts hand-synced channel literal matches EASTER_EGG_EVENT_CHANNEL', () => {
    const match = source.match(/const EASTER_EGG_EVENT_CHANNEL = '([^']*)'/);
    expect(match?.[1]).toBe(EASTER_EGG_EVENT_CHANNEL);
  });

  // The settings window has its own sandboxed preload (mrr/settings-preload.ts)
  // with its own hand-synced copies — same constraint, same drift risk.
  const settingsSource = readFileSync('src/main/mrr/settings-preload.ts', 'utf8');

  it('settings-preload.ts hand-synced channel literal matches SETTINGS_SAVE_CHANNEL', () => {
    const match = settingsSource.match(/const SETTINGS_SAVE_CHANNEL = '([^']*)'/);
    expect(match?.[1]).toBe(SETTINGS_SAVE_CHANNEL);
  });

  it('settings-preload.ts hand-synced channel literal matches SETTINGS_READ_STATUS_CHANNEL', () => {
    const match = settingsSource.match(/const SETTINGS_READ_STATUS_CHANNEL = '([^']*)'/);
    expect(match?.[1]).toBe(SETTINGS_READ_STATUS_CHANNEL);
  });

  it('settings-preload.ts hand-synced channel literal matches SETTINGS_DISCONNECT_CHANNEL', () => {
    const match = settingsSource.match(/const SETTINGS_DISCONNECT_CHANNEL = '([^']*)'/);
    expect(match?.[1]).toBe(SETTINGS_DISCONNECT_CHANNEL);
  });

  it('settings-preload.ts hand-synced channel literal matches SETTINGS_CONNECT_USAGE_CHANNEL', () => {
    const match = settingsSource.match(/const SETTINGS_CONNECT_USAGE_CHANNEL = '([^']*)'/);
    expect(match?.[1]).toBe(SETTINGS_CONNECT_USAGE_CHANNEL);
  });

  it('settings-preload.ts hand-synced channel literal matches SETTINGS_FORCE_WORK_CHANNEL', () => {
    const match = settingsSource.match(/const SETTINGS_FORCE_WORK_CHANNEL = '([^']*)'/);
    expect(match?.[1]).toBe(SETTINGS_FORCE_WORK_CHANNEL);
  });

  it('settings-preload.ts hand-synced channel literal matches SETTINGS_PLAY_ANIMATION_CHANNEL', () => {
    const match = settingsSource.match(/const SETTINGS_PLAY_ANIMATION_CHANNEL = '([^']*)'/);
    expect(match?.[1]).toBe(SETTINGS_PLAY_ANIMATION_CHANNEL);
  });

  it('settings-preload.ts hand-synced channel literal matches SETTINGS_SAVE_PROFILE_CHANNEL', () => {
    const match = settingsSource.match(/const SETTINGS_SAVE_PROFILE_CHANNEL = '([^']*)'/);
    expect(match?.[1]).toBe(SETTINGS_SAVE_PROFILE_CHANNEL);
  });

  it('settings-preload.ts hand-synced channel literal matches SETTINGS_TOGGLE_HOOKS_CHANNEL', () => {
    const match = settingsSource.match(/const SETTINGS_TOGGLE_HOOKS_CHANNEL = '([^']*)'/);
    expect(match?.[1]).toBe(SETTINGS_TOGGLE_HOOKS_CHANNEL);
  });
});
