import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  getClaudeHookStatus,
  hookScriptPath,
  installClaudeHooks,
  uninstallClaudeHooks,
} from './claude-hook-installer';
import { AGENT_EVENTS_DIR_NAME, AgentHookDetector } from './detector';

describe('claude-hook-installer', () => {
  let stateDir: string;
  let claudeDir: string;
  let settingsPath: string;

  beforeEach(() => {
    stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-hook-state-'));
    claudeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-hook-claude-'));
    settingsPath = path.join(claudeDir, 'settings.json');
  });

  afterEach(() => {
    fs.rmSync(stateDir, { recursive: true, force: true });
    fs.rmSync(claudeDir, { recursive: true, force: true });
  });

  it('installs idempotently while preserving unrelated settings and third-party hooks', () => {
    fs.writeFileSync(
      settingsPath,
      JSON.stringify({
        theme: 'dark',
        hooks: {
          Stop: [{ matcher: '', hooks: [{ type: 'command', command: 'echo custom-user-hook' }] }],
        },
      }),
      'utf8',
    );

    expect(getClaudeHookStatus(stateDir, settingsPath).installed).toBe(false);

    const first = installClaudeHooks(stateDir, settingsPath);
    expect(first.installed).toBe(true);
    expect(fs.existsSync(hookScriptPath(stateDir))).toBe(true);

    // Calling install twice must not duplicate Beaver Buddy entries
    const second = installClaudeHooks(stateDir, settingsPath);
    expect(second.installed).toBe(true);

    const parsed = JSON.parse(fs.readFileSync(settingsPath, 'utf8')) as {
      theme: string;
      hooks: Record<string, Array<{ hooks: Array<{ command: string }> }>>;
    };
    expect(parsed.theme).toBe('dark');
    expect(parsed.hooks.Stop).toHaveLength(2);
    expect(parsed.hooks.Stop[0].hooks[0].command).toBe('echo custom-user-hook');
    expect(parsed.hooks.Stop[1].hooks[0].command).toContain('beaver-claude-hook.mjs');

    // Uninstall removes ONLY Beaver Buddy entries and leaves custom hook + theme intact
    const afterUninstall = uninstallClaudeHooks(stateDir, settingsPath);
    expect(afterUninstall.installed).toBe(false);
    expect(fs.existsSync(hookScriptPath(stateDir))).toBe(false);

    const cleaned = JSON.parse(fs.readFileSync(settingsPath, 'utf8')) as {
      theme: string;
      hooks: Record<string, Array<{ hooks: Array<{ command: string }> }>>;
    };
    expect(cleaned.theme).toBe('dark');
    expect(cleaned.hooks.Stop).toHaveLength(1);
    expect(cleaned.hooks.Stop[0].hooks[0].command).toBe('echo custom-user-hook');
  });

  it('generated hook script executes end-to-end with Node and feeds AgentHookDetector without leaking PII', () => {
    installClaudeHooks(stateDir, settingsPath);
    const script = hookScriptPath(stateDir);

    const payload = JSON.stringify({
      hook_event_name: 'UserPromptSubmit',
      session_id: 'alice-private-session-123',
      prompt: 'secret prompt text that must never hit disk',
      cwd: 'C:\\Users\\alice\\top-secret-repo',
    });

    execFileSync(process.execPath, [script], { input: payload, encoding: 'utf8' });

    const eventsDir = path.join(stateDir, AGENT_EVENTS_DIR_NAME);
    const files = fs.readdirSync(eventsDir).filter((f) => f.endsWith('.json'));
    expect(files).toHaveLength(1);

    const written = fs.readFileSync(path.join(eventsDir, files[0]), 'utf8');
    expect(written).not.toContain('alice');
    expect(written).not.toContain('secret');
    expect(written).not.toContain('prompt');

    const detector = new AgentHookDetector({ stateDir });
    detector.scanDirectory();
    expect(detector.getSnapshot().aggregateState).toBe('working');
    detector.stop();
  });
});
