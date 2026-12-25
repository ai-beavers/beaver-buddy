import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AGENT_EVENTS_DIR_NAME, AgentHookDetector, resolveAggregateState } from './detector';
import type { AgentStateTransition } from './types';

describe('AgentHookDetector', () => {
  let tmpDir: string;
  let clockMs: number;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-hooks-'));
    clockMs = 1_700_000_000_000;
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('starts idle and degrades gracefully when no events directory exists', () => {
    const detector = new AgentHookDetector({ stateDir: tmpDir, now: () => clockMs });
    detector.scanDirectory();
    expect(detector.getSnapshot()).toEqual({
      aggregateState: 'idle',
      sessions: [],
      activeCount: 0,
    });
  });

  it('handles concurrent sessions with priority needs-attention > working > done > idle', () => {
    const transitions: AgentStateTransition[] = [];
    const detector = new AgentHookDetector({ stateDir: tmpDir, now: () => clockMs });
    detector.onTransition((t) => transitions.push(t));

    // Session A starts working -> idle -> working
    detector.ingest({ agent: 'claude', sessionId: 'aaaa1111bbbb2222', state: 'working', timestampMs: clockMs });
    expect(detector.getSnapshot().aggregateState).toBe('working');
    expect(detector.getSnapshot().activeCount).toBe(1);

    // Session B needs attention -> working -> needs-attention
    detector.ingest({ agent: 'claude', sessionId: 'cccc3333dddd4444', state: 'needs-attention', timestampMs: clockMs + 100 });
    expect(detector.getSnapshot().aggregateState).toBe('needs-attention');
    expect(detector.getSnapshot().activeCount).toBe(2);

    // Session B finishes (done), Session A is STILL working -> aggregate returns to working!
    detector.ingest({ agent: 'claude', sessionId: 'cccc3333dddd4444', state: 'done', timestampMs: clockMs + 200 });
    expect(detector.getSnapshot().aggregateState).toBe('working');
    expect(detector.getSnapshot().activeCount).toBe(1);

    // Session A finishes (done) -> aggregate becomes done
    detector.ingest({ agent: 'claude', sessionId: 'aaaa1111bbbb2222', state: 'done', timestampMs: clockMs + 300 });
    expect(detector.getSnapshot().aggregateState).toBe('done');

    expect(transitions.map((t) => `${t.previous}->${t.current}`)).toEqual([
      'idle->working',
      'working->needs-attention',
      'needs-attention->working',
      'working->done',
    ]);
  });

  it('ignores duplicate and out-of-order events for the same session', () => {
    const transitions: AgentStateTransition[] = [];
    const detector = new AgentHookDetector({ stateDir: tmpDir, now: () => clockMs });
    detector.onTransition((t) => transitions.push(t));

    detector.ingest({ agent: 'claude', sessionId: 'aaaa1111bbbb2222', state: 'done', timestampMs: clockMs + 500 });
    // Older working event arrives late -> must be ignored
    detector.ingest({ agent: 'claude', sessionId: 'aaaa1111bbbb2222', state: 'working', timestampMs: clockMs + 100 });
    // Exact duplicate -> must be ignored
    detector.ingest({ agent: 'claude', sessionId: 'aaaa1111bbbb2222', state: 'done', timestampMs: clockMs + 500 });

    expect(detector.getSnapshot().aggregateState).toBe('done');
    expect(transitions).toHaveLength(1);
  });

  it('decays done sessions and expires stale working sessions on sweep', () => {
    const detector = new AgentHookDetector({
      stateDir: tmpDir,
      staleMs: 60_000,
      doneDecayMs: 5_000,
      now: () => clockMs,
    });

    detector.ingest({ agent: 'claude', sessionId: '1111222233334444', state: 'done', timestampMs: clockMs });
    expect(detector.getSnapshot().aggregateState).toBe('done');

    clockMs += 6_000;
    detector.sweep();
    expect(detector.getSnapshot().aggregateState).toBe('idle');

    // Stale working session (e.g. terminal killed without SessionEnd)
    detector.ingest({ agent: 'claude', sessionId: '5555666677778888', state: 'working', timestampMs: clockMs });
    expect(detector.getSnapshot().aggregateState).toBe('working');

    clockMs += 61_000;
    detector.sweep();
    expect(detector.getSnapshot().aggregateState).toBe('idle');
    expect(detector.getSnapshot().sessions).toHaveLength(0);
  });

  it('reads drop-box JSON files safely and ignores malformed files', () => {
    const eventsDir = path.join(tmpDir, AGENT_EVENTS_DIR_NAME);
    fs.mkdirSync(eventsDir, { recursive: true });
    fs.writeFileSync(path.join(eventsDir, 'corrupt.json'), '{bad json', 'utf8');
    fs.writeFileSync(
      path.join(eventsDir, 'claude-aaaabbbbccccdddd.json'),
      JSON.stringify({
        v: 1,
        agent: 'claude',
        sessionId: 'aaaabbbbccccdddd',
        state: 'working',
        timestampMs: clockMs,
      }),
      'utf8',
    );

    const detector = new AgentHookDetector({ stateDir: tmpDir, now: () => clockMs });
    detector.scanDirectory();
    expect(detector.getSnapshot().aggregateState).toBe('working');
    expect(detector.getSnapshot().sessions).toHaveLength(1);
    detector.stop();
  });

  it('resolveAggregateState returns idle/null for empty list', () => {
    expect(resolveAggregateState([])).toEqual({ state: 'idle', agent: null });
  });

  it('does not loop idle->done->idle when rescanning a decayed done drop file on disk', () => {
    const eventsDir = path.join(tmpDir, AGENT_EVENTS_DIR_NAME);
    fs.mkdirSync(eventsDir, { recursive: true });
    const filePath = path.join(eventsDir, 'claude-1111222233334444.json');
    fs.writeFileSync(
      filePath,
      JSON.stringify({
        v: 1,
        agent: 'claude',
        sessionId: '1111222233334444',
        state: 'done',
        timestampMs: clockMs,
      }),
      'utf8',
    );

    const transitions: AgentStateTransition[] = [];
    const detector = new AgentHookDetector({
      stateDir: tmpDir,
      staleMs: 600_000,
      doneDecayMs: 15_000,
      now: () => clockMs,
    });
    detector.onTransition((t) => transitions.push(t));

    // Initial scan: idle -> done
    detector.scanDirectory();
    expect(detector.getSnapshot().aggregateState).toBe('done');

    // Past doneDecayMs (still well within staleMs): done -> idle ONCE
    clockMs += 20_000;
    detector.scanDirectory();
    expect(detector.getSnapshot().aggregateState).toBe('idle');
    expect(fs.existsSync(filePath)).toBe(false);

    // Subsequent scans must stay silent (even if a stale done file reappears)
    clockMs += 3_000;
    detector.scanDirectory();
    detector.ingest({
      agent: 'claude',
      sessionId: '1111222233334444',
      state: 'done',
      timestampMs: clockMs - 23_000,
    });
    expect(detector.getSnapshot().aggregateState).toBe('idle');
    expect(transitions.map((t) => `${t.previous}->${t.current}`)).toEqual(['idle->done', 'done->idle']);
    detector.stop();
  });

  it('does not starve a fresh session behind 70+ stale drop files', () => {
    const eventsDir = path.join(tmpDir, AGENT_EVENTS_DIR_NAME);
    fs.mkdirSync(eventsDir, { recursive: true });

    const staleTimeMs = clockMs - 30 * 60_000;
    for (let i = 0; i < 70; i += 1) {
      const id = i.toString(16).padStart(16, '0');
      const f = path.join(eventsDir, `claude-${id}.json`);
      fs.writeFileSync(
        f,
        JSON.stringify({ v: 1, agent: 'claude', sessionId: id, state: 'working', timestampMs: staleTimeMs }),
        'utf8',
      );
      const staleSec = staleTimeMs / 1000;
      fs.utimesSync(f, staleSec, staleSec);
    }

    // Active session whose filename sorts lexicographically LAST
    const freshFile = path.join(eventsDir, 'claude-ffffffffffffffff.json');
    fs.writeFileSync(
      freshFile,
      JSON.stringify({ v: 1, agent: 'claude', sessionId: 'ffffffffffffffff', state: 'working', timestampMs: clockMs }),
      'utf8',
    );

    const detector = new AgentHookDetector({ stateDir: tmpDir, now: () => clockMs });
    detector.scanDirectory();
    expect(detector.getSnapshot().aggregateState).toBe('working');
    expect(detector.getSnapshot().activeCount).toBe(1);
    expect(fs.existsSync(freshFile)).toBe(true);
    // Stale files were cleaned up
    expect(fs.readdirSync(eventsDir).filter((n) => n.endsWith('.json'))).toHaveLength(1);
    detector.stop();
  }, 15_000);
});
