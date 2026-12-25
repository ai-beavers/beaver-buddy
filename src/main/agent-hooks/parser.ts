// Strict allowlist parser for raw hook payloads and persisted event drop files.
// Privacy invariant: raw payloads are treated as untrusted AND sensitive.
// Only allowlisted structural keys (event name, opaque hashed session id,
// timestamp) are extracted; prompts, terminal output, file paths, usernames,
// and tokens are discarded immediately and never returned or logged.

import crypto from 'node:crypto';
import { USAGE_SOURCE_IDS, type UsageSourceId } from '../usage/sources';
import { AGENT_STATES, type AgentState, type NormalizedAgentEvent } from './types';

export const MAX_HOOK_PAYLOAD_BYTES = 4096;

// Claude Code hook event -> normalized Herdr vocabulary mapping.
// Documented in docs/research/agent-hook-detection.md.
const CLAUDE_EVENT_TO_STATE: Readonly<Record<string, AgentState>> = {
  UserPromptSubmit: 'working',
  PreToolUse: 'working',
  PostToolUse: 'working',
  Notification: 'needs-attention',
  PermissionRequest: 'needs-attention',
  Elicitation: 'needs-attention',
  Stop: 'done',
  SubagentStop: 'done',
  SessionStart: 'idle',
  SessionEnd: 'idle',
};

const VALID_AGENTS = new Set<string>(USAGE_SOURCE_IDS);
const VALID_STATES = new Set<string>(AGENT_STATES);

/**
 * Hashes an arbitrary session identifier into a 16-hex-character opaque ID so
 * no raw path, UUID, or username ever persists on disk or reaches logs.
 */
export function hashSessionId(rawSessionId: string): string {
  return crypto.createHash('sha256').update(rawSessionId, 'utf8').digest('hex').slice(0, 16);
}

export function mapClaudeHookEvent(hookEventName: string): AgentState {
  return CLAUDE_EVENT_TO_STATE[hookEventName] ?? 'unknown';
}

/**
 * Parses a raw Claude Code hook stdin payload into a strictly allowlisted
 * NormalizedAgentEvent. Returns null on oversize, malformed JSON, or missing
 * event name.
 */
export function parseClaudeHookPayload(
  rawJson: string,
  nowMs: number = Date.now(),
): NormalizedAgentEvent | null {
  if (typeof rawJson !== 'string' || Buffer.byteLength(rawJson, 'utf8') > MAX_HOOK_PAYLOAD_BYTES) {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return null;
  }
  const obj = parsed as Record<string, unknown>;
  const eventName = typeof obj.hook_event_name === 'string' ? obj.hook_event_name.trim() : '';
  if (!eventName) return null;

  const rawSession =
    typeof obj.session_id === 'string' && obj.session_id.trim().length > 0
      ? obj.session_id.trim()
      : 'default';

  return {
    agent: 'claude',
    sessionId: hashSessionId(rawSession),
    state: mapClaudeHookEvent(eventName),
    timestampMs: Number.isFinite(nowMs) ? Math.floor(nowMs) : Date.now(),
  };
}

/**
 * Parses a local drop-box event file written by our own hook script into a
 * validated NormalizedAgentEvent. Rejects oversized, malformed, or out-of-schema
 * files without throwing.
 */
export function parseDropFileContent(rawJson: string): NormalizedAgentEvent | null {
  if (typeof rawJson !== 'string' || Buffer.byteLength(rawJson, 'utf8') > MAX_HOOK_PAYLOAD_BYTES) {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return null;
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.v !== 1) return null;
  if (typeof obj.agent !== 'string' || !VALID_AGENTS.has(obj.agent)) return null;
  if (typeof obj.state !== 'string' || !VALID_STATES.has(obj.state)) return null;
  if (typeof obj.sessionId !== 'string' || !/^[a-f0-9]{8,32}$/.test(obj.sessionId)) return null;
  if (typeof obj.timestampMs !== 'number' || !Number.isFinite(obj.timestampMs) || obj.timestampMs <= 0) {
    return null;
  }

  return {
    agent: obj.agent as UsageSourceId,
    sessionId: obj.sessionId,
    state: obj.state as AgentState,
    timestampMs: Math.floor(obj.timestampMs),
  };
}
