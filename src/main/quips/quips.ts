// Canned quip pools (CLAUDE.md: "No telemetry. No LLM/OpenAI calls anywhere
// in the MVP. Quips are static strings.") — one array per trigger. No user
// data is interpolated into any of these except the evolution pool, whose
// entries may contain a single `{stage}` placeholder that scheduler.ts fills
// in with the pet's new stage name.
//
// Voice invariant: every line is all-lowercase. The beaver never capitalizes.

export type QuipTrigger =
  | 'appStart'
  | 'codingSession'
  | 'spendWeak'
  | 'spendOk'
  | 'spendCrazy'
  | 'idle'
  | 'evolution'
  | 'agentWorking'
  | 'agentNeedsAttention'
  | 'agentDone'
  | 'angry'
  | 'nightOwl'
  | 'buildFriday'
  | 'morning'
  | 'evening'
  | 'reading'
  | 'achievement';

export const APP_START_QUIPS: readonly string[] = [
  'back already? i was mid-nap.',
  "morning. dam's still standing, don't worry.",
  "you're here. i'm here. let's build something.",
  'booted up. no rebuilding required today.',
  "ready when you are. i've been ready for hours.",
];

export const CODING_SESSION_QUIPS: readonly string[] = [
  'still going? respect the grind.',
  'look at you, chewing through this like timber.',
  'solid session. i timed it. i have nothing else to do.',
  "you've been at this a while. hydrate.",
  'this is a proper work session. i approve.',
];

export const SPEND_WEAK_QUIPS: readonly string[] = [
  'low token burn today, huh?',
  'quiet day. soft launch energy.',
  'barely cooking. cap.',
  'touch grass mode. respect.',
  'chill pace. dam.',
];

export const SPEND_OK_QUIPS: readonly string[] = [
  "yo, you're shipping today.",
  'valid grind. keep going.',
  'main character hours.',
  'built different today.',
  'cooking. no notes.',
];

export const SPEND_CRAZY_QUIPS: readonly string[] = [
  'bro is cooking. dam.',
  "you're shipping hard today.",
  'absolute unit energy.',
  'sending it. no chill.',
  'context window go brrr.',
];

export const IDLE_QUIPS: readonly string[] = [
  "quiet. too quiet. i'll just sit here.",
  "taking a break? i'll hold down the desktop.",
  'no tokens, no problem. i like the silence.',
  'idle hands, idle beaver. we match.',
  "nothing's moving. neither am i. zen.",
];

export const EVOLUTION_QUIPS: readonly string[] = [
  'leveled up to {stage}. wood you look at that.',
  'new stage: {stage}. same beaver energy.',
  'evolved to {stage}. i earned this.',
  'behold: {stage} form. slightly bigger, still smug.',
  '{stage} now. onward and upward.',
];

export const AGENT_WORKING_QUIPS: readonly string[] = [
  'agent is cooking. i got the laptop out too.',
  'tokens flowing. dam looks sturdy.',
  'your agent is locked in. let it cook.',
];

export const AGENT_NEEDS_ATTENTION_QUIPS: readonly string[] = [
  'psst. your coding agent needs you.',
  'hey. terminal is waiting on your call.',
  'approval needed over there. dam.',
];

export const AGENT_DONE_QUIPS: readonly string[] = [
  'agent finished. go check the diff.',
  'all done over there. clean dam work.',
  'run complete. ship it.',
];

export const ANGRY_QUIPS: readonly string[] = [
  'hey. stop dropping me from the sky.',
  'hands off the fur. dam.',
  'do that again and i chew your cables.',
  'not a stress ball. respectfully.',
];

export const NIGHT_OWL_QUIPS: readonly string[] = [
  'late night build? eye bags unlocked.',
  'past midnight. ship it and get some sleep.',
  'even beavers log off eventually. dam.',
];

export const BUILD_FRIDAY_QUIPS: readonly string[] = [
  'happy build friday. what are we shipping.',
  'friday deploy energy. bold move.',
  'build friday mode. dam ready.',
];

export const MORNING_QUIPS: readonly string[] = [
  'fresh coffee, fresh branch. dam good morning.',
  'early bird gets the clean diff.',
  'morning stretch done. ready to chew through tickets.',
];

export const EVENING_QUIPS: readonly string[] = [
  'golden hour coding. wrap up that pr soon.',
  'evening chill mode. one last clean commit.',
  'sun is down, terminals still glowing.',
];

export const READING_QUIPS: readonly string[] = [
  'glasses on. reading the docs like a civilized beaver.',
  'studying architecture patterns. very scholarly.',
  'quiet page turn. zero bugs in this chapter.',
];

export const ACHIEVEMENT_QUIPS: readonly string[] = [
  'new badge unlocked. dam proud.',
  'achievement earned. put it on the lodge wall.',
  'milestone hit. respect the grind.',
];

export const QUIP_POOLS: Readonly<Record<QuipTrigger, readonly string[]>> = {
  appStart: APP_START_QUIPS,
  codingSession: CODING_SESSION_QUIPS,
  spendWeak: SPEND_WEAK_QUIPS,
  spendOk: SPEND_OK_QUIPS,
  spendCrazy: SPEND_CRAZY_QUIPS,
  idle: IDLE_QUIPS,
  evolution: EVOLUTION_QUIPS,
  agentWorking: AGENT_WORKING_QUIPS,
  agentNeedsAttention: AGENT_NEEDS_ATTENTION_QUIPS,
  agentDone: AGENT_DONE_QUIPS,
  angry: ANGRY_QUIPS,
  nightOwl: NIGHT_OWL_QUIPS,
  buildFriday: BUILD_FRIDAY_QUIPS,
  morning: MORNING_QUIPS,
  evening: EVENING_QUIPS,
  reading: READING_QUIPS,
  achievement: ACHIEVEMENT_QUIPS,
};
