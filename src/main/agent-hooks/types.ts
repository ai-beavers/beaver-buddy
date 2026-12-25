// Canonical types for Beaver Buddy's own local agent-hook detector (M3/P1).
// Reuses the canonical coding-agent IDs from src/main/usage/sources.ts so
// this codebase never develops two diverging agent lists.
//
// State vocabulary matches Herdr 1:1 (owner decision 2026-08-22):
//   working | needs-attention | done | idle | unknown
// Question, approval request and decision prompt all collapse into
// `needs-attention`; prompt content is never read or inferred.

import type { UsageSourceId } from '../usage/sources';

export type AgentState = 'working' | 'needs-attention' | 'done' | 'idle' | 'unknown';

export const AGENT_STATES: readonly AgentState[] = [
  'working',
  'needs-attention',
  'done',
  'idle',
  'unknown',
];

export interface NormalizedAgentEvent {
  readonly agent: UsageSourceId;
  /** Opaque, SHA-256-derived session identifier (never raw path/UUID/username). */
  readonly sessionId: string;
  readonly state: AgentState;
  readonly timestampMs: number;
}

export interface AgentSessionSnapshot {
  readonly agent: UsageSourceId;
  readonly sessionId: string;
  readonly state: AgentState;
  readonly updatedAtMs: number;
}

export interface AgentDetectorSnapshot {
  readonly aggregateState: AgentState;
  readonly sessions: readonly AgentSessionSnapshot[];
  readonly activeCount: number;
}

export interface AgentStateTransition {
  readonly previous: AgentState;
  readonly current: AgentState;
  readonly agent: UsageSourceId | null;
  readonly timestampMs: number;
}
