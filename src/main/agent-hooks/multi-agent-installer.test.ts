import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AGENT_EVENTS_DIR_NAME, AgentHookDetector } from './detector';
import {
  agentHookScriptPath,
  defaultOpenCodePluginDir,
  getAllAgentHookStatuses,
  installAgentHook,
  uninstallAgentHook,
} from './multi-agent-installer';
import { mapAgentHookEvent, parseGenericAgentHookPayload } from './parser';

describe('multi-agent-installer (M3/P1 WAVE-3)', () => {
  let stateDir: string;
  let homeDir: string;

  beforeEach(() => {
    stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-multi-state-'));
    homeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-multi-home-'));
  });

  afterEach(() => {
    fs.rmSync(stateDir, { recursive: true, force: true });
    fs.rmSync(homeDir, { recursive: true, force: true });
  });

  it('installs, reports status, and uninstalls cleanly for all 5 agents', () => {
    const overrides = {
      homeDir,
      claudeSettingsPath: path.join(homeDir, '.claude', 'settings.json'),
      codexConfigPath: path.join(homeDir, '.codex', 'config.toml'),
      piExtensionsDir: path.join(homeDir, '.pi', 'agent', 'extensions'),
      kimiHooksConfigPath: path.join(homeDir, '.kimi', 'hooks.json'),
      opencodePluginDir: path.join(homeDir, '.config', 'opencode', 'plugin'),
    };

    const initial = getAllAgentHookStatuses(stateDir, overrides);
    expect(Object.values(initial).every((s) => !s.installed)).toBe(true);

    for (const agent of ['claude', 'codex', 'pi', 'kimi', 'opencode'] as const) {
      const first = installAgentHook(agent, stateDir, overrides);
      expect(first.installed).toBe(true);
      // Idempotent second install
      const second = installAgentHook(agent, stateDir, overrides);
      expect(second.installed).toBe(true);
    }

    const allInstalled = getAllAgentHookStatuses(stateDir, overrides);
    expect(Object.values(allInstalled).every((s) => s.installed)).toBe(true);

    for (const agent of ['claude', 'codex', 'pi', 'kimi', 'opencode'] as const) {
      const after = uninstallAgentHook(agent, stateDir, overrides);
      expect(after.installed).toBe(false);
    }
  });

  it('preserves unrelated Codex TOML settings and refuses to overwrite a foreign notify hook', () => {
    const codexConfigPath = path.join(homeDir, '.codex', 'config.toml');
    fs.mkdirSync(path.dirname(codexConfigPath), { recursive: true });
    fs.writeFileSync(codexConfigPath, 'model = "gpt-5"\n\n[analytics]\nenabled = false\n', 'utf8');

    const installed = installAgentHook('codex', stateDir, { codexConfigPath });
    expect(installed.installed).toBe(true);
    const updated = fs.readFileSync(codexConfigPath, 'utf8');
    expect(updated).toContain('model = "gpt-5"');
    expect(updated).toContain('[analytics]');
    expect(updated).toContain('# beaver-buddy-hook');
    // Top-level notify must appear before [analytics] table
    expect(updated.indexOf('notify =')).toBeLessThan(updated.indexOf('[analytics]'));

    uninstallAgentHook('codex', stateDir, { codexConfigPath });
    const cleaned = fs.readFileSync(codexConfigPath, 'utf8');
    expect(cleaned).not.toContain('beaver-buddy-hook');
    expect(cleaned).toContain('model = "gpt-5"');

    // Sub-table `[tui] notify = true` is NOT a root notify conflict and must succeed
    fs.writeFileSync(codexConfigPath, 'model = "gpt-5"\n\n[tui]\nnotify = true\n', 'utf8');
    const withSubTable = installAgentHook('codex', stateDir, { codexConfigPath });
    expect(withSubTable.installed).toBe(true);
    uninstallAgentHook('codex', stateDir, { codexConfigPath });
    expect(fs.existsSync(agentHookScriptPath(stateDir, 'codex'))).toBe(false);

    // Foreign root-level notify must never be overwritten AND must not leave an orphan script
    fs.writeFileSync(codexConfigPath, 'notify = ["echo", "custom-user-tool"]\n', 'utf8');
    expect(() => installAgentHook('codex', stateDir, { codexConfigPath })).toThrow(/refusing to overwrite/i);
    expect(fs.existsSync(agentHookScriptPath(stateDir, 'codex'))).toBe(false);
  });

  it('resolves defaultOpenCodePluginDir from OPENCODE_CONFIG_DIR before XDG_CONFIG_HOME', () => {
    const prevOc = process.env.OPENCODE_CONFIG_DIR;
    const prevXdg = process.env.XDG_CONFIG_HOME;
    try {
      process.env.OPENCODE_CONFIG_DIR = path.join(homeDir, 'custom-opencode');
      process.env.XDG_CONFIG_HOME = path.join(homeDir, 'xdg-cfg');
      expect(defaultOpenCodePluginDir(homeDir)).toBe(path.join(homeDir, 'custom-opencode', 'plugin'));

      delete process.env.OPENCODE_CONFIG_DIR;
      expect(defaultOpenCodePluginDir(homeDir)).toBe(path.join(homeDir, 'xdg-cfg', 'opencode', 'plugin'));

      delete process.env.XDG_CONFIG_HOME;
      expect(defaultOpenCodePluginDir(homeDir)).toBe(path.join(homeDir, '.config', 'opencode', 'plugin'));
    } finally {
      if (prevOc === undefined) delete process.env.OPENCODE_CONFIG_DIR;
      else process.env.OPENCODE_CONFIG_DIR = prevOc;
      if (prevXdg === undefined) delete process.env.XDG_CONFIG_HOME;
      else process.env.XDG_CONFIG_HOME = prevXdg;
    }
  });

  it('generated Codex & Kimi hook scripts execute end-to-end and feed AgentHookDetector without leaking PII', () => {
    const codexConfigPath = path.join(homeDir, '.codex', 'config.toml');
    const kimiHooksConfigPath = path.join(homeDir, '.kimi', 'hooks.json');
    installAgentHook('codex', stateDir, { codexConfigPath });
    installAgentHook('kimi', stateDir, { kimiHooksConfigPath });

    // Codex passes JSON as argv[2]
    const codexPayload = JSON.stringify({
      type: 'approval-requested',
      'thread-id': 'codex-user-secret-thread',
      prompt: 'super-secret-codex-prompt',
    });
    execFileSync(process.execPath, [agentHookScriptPath(stateDir, 'codex'), codexPayload], {
      encoding: 'utf8',
    });

    // Kimi passes JSON via stdin
    const kimiPayload = JSON.stringify({
      event: 'turn_start',
      session_id: 'kimi-user-secret-session',
      message: 'private-kimi-message',
    });
    execFileSync(process.execPath, [agentHookScriptPath(stateDir, 'kimi')], {
      input: kimiPayload,
      encoding: 'utf8',
    });

    const eventsDir = path.join(stateDir, AGENT_EVENTS_DIR_NAME);
    const files = fs.readdirSync(eventsDir).filter((f) => f.endsWith('.json'));
    expect(files).toHaveLength(2);
    for (const file of files) {
      const content = fs.readFileSync(path.join(eventsDir, file), 'utf8');
      expect(content).not.toContain('secret');
      expect(content).not.toContain('private');
      expect(content).not.toContain('prompt');
    }

    const detector = new AgentHookDetector({ stateDir });
    detector.scanDirectory();
    const snap = detector.getSnapshot();
    expect(snap.aggregateState).toBe('needs-attention');
    expect(snap.activeCount).toBe(2);
    detector.stop();
  }, 15_000);

  it('maps and parses generic multi-agent hook payloads strictly while rejecting malformed/oversized inputs', () => {
    expect(mapAgentHookEvent('codex', 'agent-turn-complete')).toBe('done');
    expect(mapAgentHookEvent('pi', 'tool_call')).toBe('working');
    expect(mapAgentHookEvent('kimi', 'approval_request')).toBe('needs-attention');
    expect(mapAgentHookEvent('opencode', 'session.idle')).toBe('done');
    expect(mapAgentHookEvent('opencode', 'mystery.event')).toBe('unknown');

    const parsed = parseGenericAgentHookPayload(
      'codex',
      JSON.stringify({ type: 'agent-turn-complete', 'thread-id': 'abc-123', prompt: 'ignore me' }),
      1234567,
    );
    expect(parsed).not.toBeNull();
    expect(parsed?.agent).toBe('codex');
    expect(parsed?.state).toBe('done');
    expect(parsed?.sessionId).toMatch(/^[a-f0-9]{16}$/);
    expect(parsed?.sessionId).not.toContain('abc-123');

    expect(parseGenericAgentHookPayload('pi', '{bad json')).toBeNull();
    expect(parseGenericAgentHookPayload('kimi', 'x'.repeat(5000))).toBeNull();
  });
});
