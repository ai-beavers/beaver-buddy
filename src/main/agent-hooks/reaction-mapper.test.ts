import { describe, expect, it } from 'vitest';
import { mapAgentTransitionToReaction } from './reaction-mapper';

describe('mapAgentTransitionToReaction', () => {
  it('maps working, needs-attention, and done to decoupled animation + quip triggers', () => {
    expect(
      mapAgentTransitionToReaction({ previous: 'idle', current: 'working', agent: 'claude', timestampMs: 1 }),
    ).toEqual({ animation: 'work', quipTrigger: 'agentWorking' });

    expect(
      mapAgentTransitionToReaction({ previous: 'working', current: 'needs-attention', agent: 'claude', timestampMs: 2 }),
    ).toEqual({ animation: 'wave', quipTrigger: 'agentNeedsAttention' });

    expect(
      mapAgentTransitionToReaction({ previous: 'working', current: 'done', agent: 'claude', timestampMs: 3 }),
    ).toEqual({ animation: 'stretch', quipTrigger: 'agentDone' });
  });

  it('returns empty reaction for idle, unknown, or no-op transitions', () => {
    expect(
      mapAgentTransitionToReaction({ previous: 'done', current: 'idle', agent: null, timestampMs: 4 }),
    ).toEqual({});
    expect(
      mapAgentTransitionToReaction({ previous: 'idle', current: 'unknown', agent: 'claude', timestampMs: 5 }),
    ).toEqual({});
    expect(
      mapAgentTransitionToReaction({ previous: 'working', current: 'working', agent: 'claude', timestampMs: 6 }),
    ).toEqual({});
  });
});
