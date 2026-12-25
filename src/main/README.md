# Electron Main Process

## Overview
Desktop shell entry point (`main.ts`), sandboxed preload bridge (`preload.ts`), single-instance lock, transparent click-through overlay adapter (`overlay-adapter.ts`), Electron session/window security hardening, system tray menu, atomic state file writer, onboarding hatch persistence, and coordination of all main-process subsystems.

## Interface
- `[main.ts]` (Electron app lifecycle entrypoint)
- `[preload.ts]` (sandboxed `contextBridge` exposing `window.beaverBuddy`)
- `[ipc-channels.ts:INPUT_CAPTURE_MODE_CHANNEL]`, `[ipc-channels.ts:PAUSE_CHANGED_CHANNEL]`, `[ipc-channels.ts:PET_CHANGED_CHANNEL]`, `[ipc-channels.ts:HATCH_START_CHANNEL]`, `[ipc-channels.ts:QUIP_CHANGED_CHANNEL]`, `[ipc-channels.ts:BOUNDS_CHANGED_CHANNEL]`, `[ipc-channels.ts:FORCE_WORK_CHANNEL]`, `[ipc-channels.ts:PLAY_ANIMATION_CHANNEL]`, `[ipc-channels.ts:AGENT_ATTENTION_CHANNEL]`, `[ipc-channels.ts:EASTER_EGG_EVENT_CHANNEL]`, and settings invoke channels (`SETTINGS_SAVE_CHANNEL`, `SETTINGS_READ_STATUS_CHANNEL`, `SETTINGS_DISCONNECT_CHANNEL`, `SETTINGS_CONNECT_USAGE_CHANNEL`, `SETTINGS_FORCE_WORK_CHANNEL`, `SETTINGS_PLAY_ANIMATION_CHANNEL`, `SETTINGS_SAVE_PROFILE_CHANNEL`, `SETTINGS_TOGGLE_HOOKS_CHANNEL`)
- `[hardening.ts:applyWindowHardening]`, `[hardening.ts:applySessionHardening]`
- `[overlay-adapter.ts:TaskbarEdge]`, `[overlay-adapter.ts:WorkAreaInfo]`, `[overlay-adapter.ts:CaptureMode]`, `[overlay-adapter.ts:isValidCaptureMode]`, `[overlay-adapter.ts:setCaptureMode]`, `[overlay-adapter.ts:detectTaskbarEdge]`, `[overlay-adapter.ts:effectiveWorkArea]`, `[overlay-adapter.ts:getPrimaryWorkAreaInfo]`, `[overlay-adapter.ts:getOverlayWindowBounds]`, `[overlay-adapter.ts:configureAlwaysOnTop]`, `[overlay-adapter.ts:fitWindowToWorkArea]`, `[overlay-adapter.ts:onWorkAreaChanged]`
- `[tray.ts:TrayCallbacks]`, `[tray.ts:formatPetLabel]`, `[tray.ts:buildMenuTemplate]`, `[tray.ts:TrayHandle]`, `[tray.ts:loadTrayIcon]`, `[tray.ts:createTray]`
- `[pause-state.ts:PauseState]`, `[pause-state.ts:createPauseState]`, `[pause-state.ts:isPaused]`, `[pause-state.ts:toggleManualPause]`, `[pause-state.ts:setSystemPause]`
- `[onboarding.ts:OnboardingState]`, `[onboarding.ts:loadOnboardingState]`, `[onboarding.ts:saveOnboardingState]`
- `[atomic-file.ts:atomicWriteFile]`
- `[flags.ts:INJECT_XP_FLAG_PREFIX]`, `[flags.ts:QUIP_FLAG]`, `[flags.ts:KEYCHAIN_SERVICE_FLAG]`, `[flags.ts:MRR_POLL_NOW_FLAG]`, `[flags.ts:parseQuipFlags]`, `[flags.ts:parseInjectXp]`, `[flags.ts:parseKeychainService]`, `[flags.ts:hasMrrPollNowFlag]`
- `[app-icon.ts:DOCK_OPTICAL_SCALE]`, `[app-icon.ts:appIconSquircleCoverage]`, `[app-icon.ts:applyAppIconSquircleMask]`, `[app-icon.ts:maskWithMacAppIconSquircle]`, `[app-icon.ts:centerBitmapOnTransparentCanvas]`, `[app-icon.ts:fitDockIconOpticalSize]`, `[app-icon.ts:prepareUnpackagedDockIcon]`, `[app-icon.ts:setUnpackagedDockIcon]`
- Subdirectories:
  - [Agent Hooks](./agent-hooks/README.md) — Local multi-agent hook detector, parser, installers, and reaction mapper.
  - [MRR & Settings Window](./mrr/README.md) — Hardened settings window, IPC validators, Keychain/DPAPI secrets, and optional Stripe/RevenueCat MRR polling.
  - [Profile & Achievements](./profile/README.md) — Custom beaver naming, active-day streaks, and 8 milestone achievements.
  - [Quips & Event Detectors](./quips/README.md) — Static lowercase quip pools, spend-tier/session detectors, and cooldown scheduler.
  - [Usage Log Parsers](./usage/README.md) — Read-only local session parsers for 5 coding-agent harnesses and durable daily aggregates.
  - [XP & Evolution Engine](./xp/README.md) — Model-weighted XP accrual, quadratic level curve, and 5-stage evolution state.

## Invariants
- Single-instance lock (`app.requestSingleInstanceLock()` in `[main.ts]`): a second launch exits immediately and focuses the existing instance.
- Electron security baseline: every `BrowserWindow` runs with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, plus `[hardening.ts:applyWindowHardening]` and `[hardening.ts:applySessionHardening]` denying remote navigation, new windows, downloads, and permission requests.
- Hand-synced preload channel literals in `[preload.ts]` and `[mrr/settings-preload.ts]` must match `[ipc-channels.ts]` (enforced by `ipc-channels.test.ts`).
- Click-through overlay discipline: `[overlay-adapter.ts:setCaptureMode]` defaults to `'hover-forward'` and only accepts validated `'hover-forward' | 'full-capture'` payloads.

## Side Effects
- Creates the transparent desktop overlay `BrowserWindow`, native OS system tray (`[tray.ts:createTray]`), and `powerMonitor` suspend/resume listeners.
- Reads and atomically writes JSON state files inside `app.getPath('userData')` via `[atomic-file.ts:atomicWriteFile]` (with Windows `EPERM`/`EBUSY` retry).
- Registers `ipcMain` listeners and handlers bridging main subsystems with sandboxed renderers.

## Verification
- Run: `npm test -- src/main/`
