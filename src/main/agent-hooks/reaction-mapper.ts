// Downstream reaction mapping from normalized agent states -> beaver
// animation + quip triggers. Strictly separated from AgentHookDetector so the
// detector never imports renderer or quip concepts.

import type { QuipTrigger } from '../quips/quips';
import type { AgentStateTransition } from './types';

export type ReactionAnimation =
  | 'work'
  | 'drink'
  | 'sleep'
  | 'stretch'
  | 'exercise'
  | 'stickPlay'
  | 'brainrot'
  | 'watering'
  | 'toilet'
  | 'wave';

export interface AgentReaction {
  readonly animation?: ReactionAnimation;
  readonly quipTrigger?: QuipTrigger;
}

export function mapAgentTransitionToReaction(transition: AgentStateTransition): AgentReaction {
  if (transition.current === transition.previous) {
    return {};
  }
  switch (transition.current) {
    case 'working':
      return { animation: 'work', quipTrigger: 'agentWorking' };
    case 'needs-attention':
      return { animation: 'wave', quipTrigger: 'agentNeedsAttention' };
    case 'done':
      return { animation: 'stretch', quipTrigger: 'agentDone' };
    case 'idle':
    case 'unknown':
      return {};
  }
}
