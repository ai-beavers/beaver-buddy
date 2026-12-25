import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  defaultClaudeSettingsPath,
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

  it('generated hook script handles real-world >4KB and >64KB Claude Code payloads without failing or leaking PII', () => {
    installClaudeHooks(stateDir, settingsPath);
    const script = hookScriptPath(stateDir);

    // 10 KB prompt (> old 4 KB truncation limit)
    const mediumPayload = JSON.stringify({
      session_id: 'large-session-a',
      hook_event_name: 'UserPromptSubmit',
      prompt: 'secret-code-content '.repeat(600),
    });
    execFileSync(process.execPath, [script], { input: mediumPayload, encoding: 'utf8' });

    // 90 KB PreToolUse Write payload (> 64 KB MAX_STDIN_CHARS -> fallback scalar extraction)
    const hugePayload = JSON.stringify({
      session_id: 'large-session-b',
      hook_event_name: 'PermissionRequest',
      tool_input: { content: 'top-secret-file-body '.repeat(4500) },
    });
    execFileSync(process.execPath, [script], { input: hugePayload, encoding: 'utf8' });

    const eventsDir = path.join(stateDir, AGENT_EVENTS_DIR_NAME);
    const files = fs.readdirSync(eventsDir).filter((f) => f.endsWith('.json'));
    expect(files).toHaveLength(2);
    // No leftover .tmp files
    expect(fs.readdirSync(eventsDir).filter((f) => f.endsWith('.tmp'))).toHaveLength(0);

    for (const file of files) {
      const content = fs.readFileSync(path.join(eventsDir, file), 'utf8');
      expect(content).not.toContain('secret');
      expect(content).not.toContain('large-session');
    }

    const detector = new AgentHookDetector({ stateDir });
    detector.scanDirectory();
    expect(detector.getSnapshot().aggregateState).toBe('needs-attention');
    expect(detector.getSnapshot().activeCount).toBe(2);
    detector.stop();
  }, 15_000);

  it('refuses to overwrite an existing invalid-JSON Claude settings file and quotes node paths with spaces', () => {
    const original = '{ "theme": "dark", /* user comment */ }';
    fs.writeFileSync(settingsPath, original, 'utf8');

    expect(() => installClaudeHooks(stateDir, settingsPath)).toThrow(/Refusing to overwrite/);
    expect(fs.readFileSync(settingsPath, 'utf8')).toBe(original);

    expect(() => uninstallClaudeHooks(stateDir, settingsPath)).toThrow(/Refusing to overwrite/);
    expect(fs.readFileSync(settingsPath, 'utf8')).toBe(original);

    // Valid settings with a spaced Windows node path
    const validSettingsPath = path.join(claudeDir, 'valid-settings.json');
    installClaudeHooks(stateDir, validSettingsPath, 'C:\\Program Files\\nodejs\\node.exe');
    const parsed = JSON.parse(fs.readFileSync(validSettingsPath, 'utf8')) as {
      hooks: Record<string, Array<{ hooks: Array<{ command: string }> }>>;
    };
    expect(parsed.hooks.Stop[0].hooks[0].command).toMatch(/^"C:\/Program Files\/nodejs\/node\.exe" "/);
  });

  it('respects CLAUDE_CONFIG_DIR override in defaultClaudeSettingsPath', () => {
    const prev = process.env.CLAUDE_CONFIG_DIR;
    try {
      delete process.env.CLAUDE_CONFIG_DIR;
      expect(defaultClaudeSettingsPath('/fake/home')).toBe(
        path.join('/fake/home', '.claude', 'settings.json'),
      );

      process.env.CLAUDE_CONFIG_DIR = `${claudeDir};/ignored/second`;
      expect(defaultClaudeSettingsPath('/fake/home')).toBe(
        path.join(claudeDir, 'settings.json'),
      );
    } finally {
      if (prev === undefined) delete process.env.CLAUDE_CONFIG_DIR;
      else process.env.CLAUDE_CONFIG_DIR = prev;
    }
  });
});
