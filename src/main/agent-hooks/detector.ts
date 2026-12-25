// Deep main-process module for Beaver Buddy's local agent-hook detector.
// Knows NOTHING about animations, quips, or the renderer — emits normalized
// AgentStateTransition events only. Purely local (file-drop watcher on
// <userData>/agent-events/), zero network calls, zero Herdr dependency,
// graceful no-op when no hooks are installed.

import fs from 'node:fs';
import path from 'node:path';
import type { UsageSourceId } from '../usage/sources';
import { parseDropFileContent } from './parser';
import type {
  AgentDetectorSnapshot,
  AgentSessionSnapshot,
  AgentState,
  AgentStateTransition,
  NormalizedAgentEvent,
} from './types';

export const AGENT_EVENTS_DIR_NAME = 'agent-events';
export const DEFAULT_SESSION_STALE_MS = 10 * 60 * 1000; // 10 minutes
export const DEFAULT_DONE_DECAY_MS = 15 * 1000; // done -> idle after 15s
export const DEFAULT_SWEEP_INTERVAL_MS = 3000;
const MAX_EVENT_FILES = 64;

// Priority order when multiple concurrent coding-agent sessions exist:
// needs-attention always surfaces above working, which surfaces above done.
const STATE_PRIORITY: Readonly<Record<AgentState, number>> = {
  'needs-attention': 4,
  working: 3,
  done: 2,
  idle: 1,
  unknown: 0,
};

export function resolveAggregateState(sessions: readonly AgentSessionSnapshot[]): {
  readonly state: AgentState;
  readonly agent: UsageSourceId | null;
} {
  if (sessions.length === 0) {
    return { state: 'idle', agent: null };
  }
  let best: AgentSessionSnapshot = sessions[0];
  for (let i = 1; i < sessions.length; i += 1) {
    const candidate = sessions[i];
    const pCandidate = STATE_PRIORITY[candidate.state];
    const pBest = STATE_PRIORITY[best.state];
    if (pCandidate > pBest || (pCandidate === pBest && candidate.updatedAtMs > best.updatedAtMs)) {
      best = candidate;
    }
  }
  return { state: best.state, agent: best.agent };
}

export interface AgentHookDetectorOptions {
  readonly stateDir: string;
  readonly staleMs?: number;
  readonly doneDecayMs?: number;
  readonly sweepIntervalMs?: number;
  readonly now?: () => number;
}

export class AgentHookDetector {
  private readonly eventsDir: string;
  private readonly staleMs: number;
  private readonly doneDecayMs: number;
  private readonly sweepIntervalMs: number;
  private readonly now: () => number;

  private readonly sessions = new Map<string, AgentSessionSnapshot>();
  private readonly listeners = new Set<(transition: AgentStateTransition) => void>();
  private aggregateState: AgentState = 'idle';
  private watcher: fs.FSWatcher | null = null;
  private sweepTimer: ReturnType<typeof setInterval> | null = null;
  private scanScheduled = false;

  constructor(options: AgentHookDetectorOptions) {
    this.eventsDir = path.join(options.stateDir, AGENT_EVENTS_DIR_NAME);
    this.staleMs = options.staleMs ?? DEFAULT_SESSION_STALE_MS;
    this.doneDecayMs = options.doneDecayMs ?? DEFAULT_DONE_DECAY_MS;
    this.sweepIntervalMs = options.sweepIntervalMs ?? DEFAULT_SWEEP_INTERVAL_MS;
    this.now = options.now ?? (() => Date.now());
  }

  getEventsDir(): string {
    return this.eventsDir;
  }

  onTransition(callback: (transition: AgentStateTransition) => void): () => void {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  getSnapshot(): AgentDetectorSnapshot {
    const list = Array.from(this.sessions.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    const activeCount = list.filter((s) => s.state === 'working' || s.state === 'needs-attention').length;
    return {
      aggregateState: this.aggregateState,
      sessions: list,
      activeCount,
    };
  }

  /**
   * Ingests a single normalized event (used by both the file-drop scanner and
   * direct unit tests). Rejects stale/out-of-order timestamps for the same
   * session and emits a transition only when the aggregate state changes.
   */
  ingest(event: NormalizedAgentEvent): void {
    const key = `${event.agent}:${event.sessionId}`;
    const existing = this.sessions.get(key);
    if (existing && event.timestampMs < existing.updatedAtMs) {
      return; // Ignore out-of-order older event
    }
    if (existing && event.timestampMs === existing.updatedAtMs && event.state === existing.state) {
      return; // Duplicate event
    }

    const nowMs = this.now();
    const age = nowMs - event.timestampMs;
    if (age > this.staleMs) {
      return; // Already stale on arrival
    }
    if (event.state === 'done' && age > this.doneDecayMs) {
      // A `done` drop file older than doneDecayMs has already decayed;
      // re-ingesting it would re-trigger `idle -> done -> idle` on every sweep.
      if (existing && existing.state === 'done') {
        this.sessions.delete(key);
        this.recomputeAndNotify(nowMs);
      }
      return;
    }

    if (event.state === 'idle') {
      this.sessions.delete(key);
    } else {
      this.sessions.set(key, {
        agent: event.agent,
        sessionId: event.sessionId,
        state: event.state,
        updatedAtMs: event.timestampMs,
      });
    }

    this.recomputeAndNotify(nowMs);
  }

  /** Expires sessions whose last event is older than staleMs (or decayed done). */
  sweep(): void {
    const nowMs = this.now();
    let changed = false;
    for (const [key, session] of this.sessions.entries()) {
      const age = nowMs - session.updatedAtMs;
      if (age > this.staleMs || (session.state === 'done' && age > this.doneDecayMs)) {
        this.sessions.delete(key);
        changed = true;
      }
    }
    if (changed) {
      this.recomputeAndNotify(nowMs);
    }
  }

  /** Scans <userData>/agent-events/*.json safely (no-op if directory absent). */
  scanDirectory(): void {
    let entries: string[];
    try {
      entries = fs.readdirSync(this.eventsDir);
    } catch {
      return; // Directory does not exist yet — graceful no-op
    }

    // Sort newest-mtime-first so active sessions are never starved behind old
    // files if many sessions accumulate.
    const candidates = entries
      .filter((name) => name.endsWith('.json'))
      .map((name) => {
        const fullPath = path.join(this.eventsDir, name);
        let mtimeMs = 0;
        try {
          mtimeMs = fs.statSync(fullPath).mtimeMs;
        } catch {
          mtimeMs = -1;
        }
        return { fullPath, mtimeMs };
      })
      .filter((item) => item.mtimeMs >= 0)
      .sort((a, b) => b.mtimeMs - a.mtimeMs);

    const nowMs = this.now();
    const toProcess = candidates.slice(0, MAX_EVENT_FILES);
    for (const { fullPath } of toProcess) {
      let content: string;
      try {
        content = fs.readFileSync(fullPath, 'utf8');
      } catch {
        continue; // File vanished or locked mid-atomic-rename
      }
      const event = parseDropFileContent(content);
      if (!event) {
        continue;
      }
      const age = nowMs - event.timestampMs;
      const expired =
        age > this.staleMs ||
        ((event.state === 'done' || event.state === 'idle') && age > this.doneDecayMs);
      if (expired) {
        try {
          fs.rmSync(fullPath, { force: true });
        } catch {
          // Best-effort cleanup; ingest() still refuses expired events
        }
      }
      this.ingest(event);
    }

    // Evict any overflow files beyond MAX_EVENT_FILES (oldest first) if expired.
    for (const { fullPath } of candidates.slice(MAX_EVENT_FILES)) {
      try {
        const content = fs.readFileSync(fullPath, 'utf8');
        const event = parseDropFileContent(content);
        if (!event || nowMs - event.timestampMs > this.staleMs) {
          fs.rmSync(fullPath, { force: true });
        }
      } catch {
        // ignore
      }
    }

    this.sweep();
  }

  start(): void {
    if (this.sweepTimer) return;
    try {
      fs.mkdirSync(this.eventsDir, { recursive: true });
    } catch {
      // Non-fatal: scanner stays a graceful no-op if directory cannot be created
    }

    this.scanDirectory();

    try {
      this.watcher = fs.watch(this.eventsDir, () => {
        if (this.scanScheduled) return;
        this.scanScheduled = true;
        setTimeout(() => {
          this.scanScheduled = false;
          this.scanDirectory();
        }, 50);
      });
      this.watcher.on('error', () => {
        // Ignore transient watcher errors; periodic sweep keeps state fresh
      });
    } catch {
      this.watcher = null;
    }

    this.sweepTimer = setInterval(() => {
      this.scanDirectory();
    }, this.sweepIntervalMs);
    this.sweepTimer.unref?.();
  }

  stop(): void {
    if (this.watcher) {
      try {
        this.watcher.close();
      } catch {
        // ignore close error
      }
      this.watcher = null;
    }
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
  }

  private recomputeAndNotify(nowMs: number): void {
    const resolved = resolveAggregateState(Array.from(this.sessions.values()));
    if (resolved.state === this.aggregateState) return;
    const transition: AgentStateTransition = {
      previous: this.aggregateState,
      current: resolved.state,
      agent: resolved.agent,
      timestampMs: nowMs,
    };
    this.aggregateState = resolved.state;
    for (const listener of this.listeners) {
      try {
        listener(transition);
      } catch (error: unknown) {
        console.error('AgentHookDetector listener failed:', error);
      }
    }
  }
}
