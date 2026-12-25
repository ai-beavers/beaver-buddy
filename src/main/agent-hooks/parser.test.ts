import { describe, expect, it } from 'vitest';
import {
  hashSessionId,
  mapClaudeHookEvent,
  MAX_HOOK_PAYLOAD_BYTES,
  parseClaudeHookPayload,
  parseDropFileContent,
} from './parser';

describe('agent-hooks parser', () => {
  it('maps Claude Code hook events into Herdr state vocabulary 1:1', () => {
    expect(mapClaudeHookEvent('UserPromptSubmit')).toBe('working');
    expect(mapClaudeHookEvent('PreToolUse')).toBe('working');
    expect(mapClaudeHookEvent('PostToolUse')).toBe('working');
    expect(mapClaudeHookEvent('Notification')).toBe('needs-attention');
    expect(mapClaudeHookEvent('PermissionRequest')).toBe('needs-attention');
    expect(mapClaudeHookEvent('Elicitation')).toBe('needs-attention');
    expect(mapClaudeHookEvent('Stop')).toBe('done');
    expect(mapClaudeHookEvent('SubagentStop')).toBe('done');
    expect(mapClaudeHookEvent('SessionEnd')).toBe('idle');
    expect(mapClaudeHookEvent('SomethingFuture')).toBe('unknown');
  });

  it('extracts ONLY allowlisted fields and hashes session_id (never leaks prompts/paths/usernames)', () => {
    const raw = JSON.stringify({
      hook_event_name: 'PermissionRequest',
      session_id: 'secret-user-session-C:\\Users\\alice\\private-repo',
      prompt: 'my super secret prompt text',
      cwd: 'C:\\Users\\alice\\private-repo',
      transcript_path: '/Users/alice/.claude/secret.jsonl',
      tool_input: { command: 'rm -rf /secret' },
    });

    const parsed = parseClaudeHookPayload(raw, 1700000000000);
    expect(parsed).not.toBeNull();
    expect(parsed!.agent).toBe('claude');
    expect(parsed!.state).toBe('needs-attention');
    expect(parsed!.timestampMs).toBe(1700000000000);
    expect(parsed!.sessionId).toBe(hashSessionId('secret-user-session-C:\\Users\\alice\\private-repo'));
    expect(parsed!.sessionId).toMatch(/^[a-f0-9]{16}$/);

    const serialized = JSON.stringify(parsed);
    expect(serialized).not.toContain('alice');
    expect(serialized).not.toContain('secret');
    expect(serialized).not.toContain('private-repo');
    expect(serialized).not.toContain('prompt');
  });

  it('rejects oversized, malformed, or missing-event payloads safely', () => {
    expect(parseClaudeHookPayload('not json')).toBeNull();
    expect(parseClaudeHookPayload('[]')).toBeNull();
    expect(parseClaudeHookPayload('{}')).toBeNull();
    expect(parseClaudeHookPayload(JSON.stringify({ hook_event_name: '   ' }))).toBeNull();
    const oversized = JSON.stringify({ hook_event_name: 'Stop', pad: 'x'.repeat(MAX_HOOK_PAYLOAD_BYTES + 10) });
    expect(parseClaudeHookPayload(oversized)).toBeNull();
  });

  it('validates drop-box event file schema strictly', () => {
    const valid = JSON.stringify({
      v: 1,
      agent: 'claude',
      sessionId: 'abcdef0123456789',
      state: 'working',
      timestampMs: 1700000000000,
      extraIgnored: 'ignored',
    });
    expect(parseDropFileContent(valid)).toEqual({
      agent: 'claude',
      sessionId: 'abcdef0123456789',
      state: 'working',
      timestampMs: 1700000000000,
    });

    // Reject bad version, unknown agent, invalid state, non-hex sessionId, bad timestamp
    expect(parseDropFileContent(JSON.stringify({ v: 2, agent: 'claude', sessionId: 'abcdef0123456789', state: 'working', timestampMs: 100 }))).toBeNull();
    expect(parseDropFileContent(JSON.stringify({ v: 1, agent: 'unknown-cli', sessionId: 'abcdef0123456789', state: 'working', timestampMs: 100 }))).toBeNull();
    expect(parseDropFileContent(JSON.stringify({ v: 1, agent: 'claude', sessionId: 'abcdef0123456789', state: 'dancing', timestampMs: 100 }))).toBeNull();
    expect(parseDropFileContent(JSON.stringify({ v: 1, agent: 'claude', sessionId: '../etc/passwd', state: 'working', timestampMs: 100 }))).toBeNull();
    expect(parseDropFileContent(JSON.stringify({ v: 1, agent: 'claude', sessionId: 'abcdef0123456789', state: 'working', timestampMs: -1 }))).toBeNull();
  });
});
