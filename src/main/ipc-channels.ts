// Narrow IPC channels, shared by main and preload so each string literal
// exists in exactly one place (preload carries a hand-synced copy of each —
// see preload.ts's top comment for why it can't import this module).
export const INPUT_CAPTURE_MODE_CHANNEL = 'input:capture-mode';
export const PAUSE_CHANGED_CHANNEL = 'state:paused';
export const PET_CHANGED_CHANNEL = 'state:pet';
// One-way main -> renderer only; no renderer -> main channel exists.
export const HATCH_START_CHANNEL = 'state:hatch';
// One-way main -> renderer only; carries a canned quip line + how long the
// renderer should keep it on screen.
export const QUIP_CHANGED_CHANNEL = 'state:quip';
// One-way main -> renderer only; notifies the renderer of the overlay's
// current work-area bounds so it does not rely on window.innerWidth/Height.
export const BOUNDS_CHANGED_CHANNEL = 'state:bounds';
// One-way main -> renderer only; asks the overlay to start the "sit and type"
// working animation now (manual trigger from the settings button).
export const FORCE_WORK_CHANNEL = 'state:force-work';
// One-way main -> renderer only; asks the overlay to play a specific allowlisted
// animation (triggered from Settings Playground or Agent Hook reactions).
export const PLAY_ANIMATION_CHANNEL = 'state:play-animation';
// One-way main -> renderer only; toggles the pixel-art notification sign (`!`)
// while a coding agent hook reports `needs-attention`.
export const AGENT_ATTENTION_CHANNEL = 'state:agent-attention';
// Narrow renderer -> main event for secret easter eggs (e.g. 'angry').
export const EASTER_EGG_EVENT_CHANNEL = 'input:easter-egg';

// Settings-window-only, renderer -> main invoke/response channels (the
// app's first renderer-originated IPC). Never reachable from the pet
// overlay window/preload — only settings-preload.ts exposes them.
export const SETTINGS_SAVE_CHANNEL = 'settings:save';
export const SETTINGS_READ_STATUS_CHANNEL = 'settings:read-status';
export const SETTINGS_DISCONNECT_CHANNEL = 'settings:disconnect';
// Settings-window-only: re-scan local Claude Code / Codex usage logs
// (booleans only — never paths). "Connect" = detect logs on this machine.
export const SETTINGS_CONNECT_USAGE_CHANNEL = 'settings:connect-usage';
// Settings-window-only, renderer -> main invoke: manually trigger the beaver's
// "sit and type" working animation (a fun/test button; main forwards it to the
// overlay via FORCE_WORK_CHANNEL).
export const SETTINGS_FORCE_WORK_CHANNEL = 'settings:force-work';
// Settings-window-only: trigger any allowlisted animation in the overlay.
export const SETTINGS_PLAY_ANIMATION_CHANNEL = 'settings:play-animation';
// Settings-window-only: update the local beaver profile (custom name).
export const SETTINGS_SAVE_PROFILE_CHANNEL = 'settings:save-profile';
// Settings-window-only: opt-in install/uninstall of local Claude Code hooks.
export const SETTINGS_TOGGLE_HOOKS_CHANNEL = 'settings:toggle-hooks';
