// Own minimal preload for the settings window ONLY — the pet overlay
// window keeps using ../preload.ts, untouched. Runs sandboxed
// (contextIsolation + sandbox): can only reach the renderer through
// contextBridge, exposes exactly the settings calls, nothing
// filesystem/network/IPC-generic. Same "can't require sibling files under
// sandbox" constraint as ../preload.ts documents — channel literals are
// hand-synced here instead of imported (see ../ipc-channels.test.ts's
// drift guard, extended to cover this file too).

import { contextBridge, ipcRenderer } from 'electron';

const SETTINGS_SAVE_CHANNEL = 'settings:save'; // must match src/main/ipc-channels.ts
const SETTINGS_READ_STATUS_CHANNEL = 'settings:read-status'; // must match src/main/ipc-channels.ts
const SETTINGS_DISCONNECT_CHANNEL = 'settings:disconnect'; // must match src/main/ipc-channels.ts
const SETTINGS_CONNECT_USAGE_CHANNEL = 'settings:connect-usage'; // must match src/main/ipc-channels.ts
const SETTINGS_FORCE_WORK_CHANNEL = 'settings:force-work'; // must match src/main/ipc-channels.ts
const SETTINGS_PLAY_ANIMATION_CHANNEL = 'settings:play-animation'; // must match src/main/ipc-channels.ts
const SETTINGS_SAVE_PROFILE_CHANNEL = 'settings:save-profile'; // must match src/main/ipc-channels.ts
const SETTINGS_TOGGLE_HOOKS_CHANNEL = 'settings:toggle-hooks'; // must match src/main/ipc-channels.ts

export interface SaveSettingsPayload {
  stripeKey?: string;
  revenuecatKey?: string;
  revenuecatProjectId?: string;
  mode?: 'tokens' | 'mrr';
}

type UsageTarget = 'claude' | 'codex' | 'pi' | 'kimi' | 'opencode';

contextBridge.exposeInMainWorld('beaverBuddySettings', {
  save: (payload: SaveSettingsPayload): Promise<unknown> => ipcRenderer.invoke(SETTINGS_SAVE_CHANNEL, payload),
  readStatus: (): Promise<unknown> => ipcRenderer.invoke(SETTINGS_READ_STATUS_CHANNEL),
  disconnect: (target: 'stripe' | 'revenuecat' | UsageTarget): Promise<unknown> =>
    ipcRenderer.invoke(SETTINGS_DISCONNECT_CHANNEL, { target }),
  forceWork: (): Promise<unknown> => ipcRenderer.invoke(SETTINGS_FORCE_WORK_CHANNEL),
  connectUsage: (target: UsageTarget): Promise<unknown> =>
    ipcRenderer.invoke(SETTINGS_CONNECT_USAGE_CHANNEL, { target }),
  playAnimation: (animation: string): Promise<unknown> =>
    ipcRenderer.invoke(SETTINGS_PLAY_ANIMATION_CHANNEL, { animation }),
  saveProfile: (petName: string): Promise<unknown> =>
    ipcRenderer.invoke(SETTINGS_SAVE_PROFILE_CHANNEL, { petName }),
  toggleHooks: (enabled: boolean, agent?: UsageTarget): Promise<unknown> =>
    ipcRenderer.invoke(SETTINGS_TOGGLE_HOOKS_CHANNEL, agent ? { enabled, agent } : { enabled }),
});
