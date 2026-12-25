# MRR & Settings Window

## Overview
Optional MRR growth integration (Stripe and RevenueCat read-only polling) and the hardened Electron Settings window (`settings.html` + sandboxed `settings-preload.ts`), handling strict IPC input validation, platform secure secret storage (macOS Keychain / Windows DPAPI), secret redaction, and growth/profile/hook configuration.

## Interface
- `[mrr-config.ts:MRR_POLL_MS]`, `[mrr-config.ts:MRR_XP_PER_DOLLAR]`, `[mrr-config.ts:MRR_MAX_DOLLARS]`, `[mrr-config.ts:DEFAULT_KEYCHAIN_SERVICE]`, `[mrr-config.ts:STRIPE_KEY_ACCOUNT]`, `[mrr-config.ts:REVENUECAT_KEY_ACCOUNT]`, `[mrr-config.ts:REVENUECAT_PROJECT_ACCOUNT]`
- `[https-allowlist.ts:FetchResponseLike]`, `[https-allowlist.ts:FetchLike]`, `[https-allowlist.ts:allowlistedFetch]`
- `[keychain.ts:isValidKeychainService]`, `[keychain.ts:setKeychainSecret]`, `[keychain.ts:getKeychainSecret]`, `[keychain.ts:deleteKeychainSecret]`
- `[secrets.ts:setSecret]`, `[secrets.ts:getSecret]`, `[secrets.ts:deleteSecret]`
- `[redact.ts:redactSecret]`, `[redact.ts:logRedacted]`
- `[stripe.ts:StripeMrrOptions]`, `[stripe.ts:getStripeMrr]`
- `[revenuecat.ts:RevenueCatMrrOptions]`, `[revenuecat.ts:getRevenueCatMrr]`
- `[mrr-engine.ts:MrrEngineDeps]`, `[mrr-engine.ts:MrrEngine]`
- `[settings-store.ts:Mode]`, `[settings-store.ts:SettingsState]`, `[settings-store.ts:freshState]`, `[settings-store.ts:loadSettingsState]`, `[settings-store.ts:saveSettingsState]`
- `[settings-validate.ts:MAX_FIELD_LEN]`, `[settings-validate.ts:ValidationError]`, `[settings-validate.ts:ValidatedSave]`, `[settings-validate.ts:ValidatedDisconnect]`, `[settings-validate.ts:isValidationError]`, `[settings-validate.ts:validateSaveInput]`, `[settings-validate.ts:validateDisconnectInput]`, `[settings-validate.ts:ValidatedConnectUsage]`, `[settings-validate.ts:validateConnectUsageInput]`, `[settings-validate.ts:PLAYABLE_ANIMATIONS]`, `[settings-validate.ts:PlayableAnimationId]`, `[settings-validate.ts:validatePlayAnimationInput]`, `[settings-validate.ts:validateSaveProfileInput]`, `[settings-validate.ts:validateToggleHooksInput]`
- `[settings-window.ts:XpStatusPayload]`, `[settings-window.ts:ProfileStatusPayload]`, `[settings-window.ts:HookStatusPayload]`, `[settings-window.ts:SettingsWindowDeps]`, `[settings-window.ts:nextModeAfterSave]`, `[settings-window.ts:nextModeAfterDisconnect]`, `[settings-window.ts:SettingsHandlers]`, `[settings-window.ts:createSettingsHandlers]`, `[settings-window.ts:openSettingsWindow]`
- `[settings-preload.ts:SaveSettingsPayload]` (exposes `window.beaverBuddySettings` via `contextBridge`)
- `settings.html`: 4-tab hardened settings UI (Beaver, Connect, Actions + Dam Jump mini-game, Growth) with `default-src 'none'` CSP.

## Invariants
- Every settings IPC handler in `[settings-window.ts:createSettingsHandlers]` verifies sender-frame authorization and re-validates every payload via `[settings-validate.ts:*]`; renderer state is never trusted.
- API keys never persist in `settings-store.ts` JSON and never return to the renderer; `[secrets.ts:setSecret]` stores keys exclusively in macOS Keychain (`[keychain.ts:*]`) or Windows `electron.safeStorage` DPAPI blobs.
- `[https-allowlist.ts:allowlistedFetch]` restricts outbound MRR HTTPS calls strictly to Stripe (`api.stripe.com`) and RevenueCat (`api.revenuecat.com`) hosts; MRR polling is off unless the user saves a key and selects `mode === 'mrr'`.
- Disconnecting the last MRR provider (`[settings-window.ts:nextModeAfterDisconnect]`) always falls back `mode` to `'tokens'`.

## Side Effects
- Persists non-secret booleans/mode atomically to `<stateDir>/settings-state.json` via `[settings-store.ts:saveSettingsState]`.
- Reads/writes encrypted credentials in OS Keychain / DPAPI (`[secrets.ts:*]`).
- Performs HTTPS requests exclusively when MRR mode is explicitly active (`[mrr-engine.ts:MrrEngine]`).
- Opens an Electron `BrowserWindow` with `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false` (`[settings-window.ts:openSettingsWindow]`).

## Verification
- Run: `npm test -- src/main/mrr/`
