// Preload runs with contextIsolation + sandbox on: it can only reach the
// renderer through contextBridge, and exposes exactly one narrow API —
// nothing filesystem/network/IPC-generic is reachable from renderer JS.
//
// A sandboxed preload's require() only resolves Node/Electron built-ins,
// not sibling project files (confirmed empirically: requiring
// `./ipc-channels` here throws "module not found" at preload load time,
// which previously left `window.beaverBuddy` undefined and crashed the
// renderer before it could draw anything). So the channel name is inlined
// here instead of imported — keep it in sync with ipc-channels.ts by hand.

import { contextBridge, ipcRenderer } from 'electron';

const INPUT_CAPTURE_MODE_CHANNEL = 'input:capture-mode'; // must match src/main/ipc-channels.ts
const PAUSE_CHANGED_CHANNEL = 'state:paused'; // must match src/main/ipc-channels.ts
const PET_CHANGED_CHANNEL = 'state:pet'; // must match src/main/ipc-channels.ts
const HATCH_START_CHANNEL = 'state:hatch'; // must match src/main/ipc-channels.ts
const QUIP_CHANGED_CHANNEL = 'state:quip'; // must match src/main/ipc-channels.ts
const BOUNDS_CHANGED_CHANNEL = 'state:bounds'; // must match src/main/ipc-channels.ts
const FORCE_WORK_CHANNEL = 'state:force-work'; // must match src/main/ipc-channels.ts
const PLAY_ANIMATION_CHANNEL = 'state:play-animation'; // must match src/main/ipc-channels.ts
const AGENT_ATTENTION_CHANNEL = 'state:agent-attention'; // must match src/main/ipc-channels.ts
const EASTER_EGG_EVENT_CHANNEL = 'input:easter-egg'; // must match src/main/ipc-channels.ts

interface PetChangedPayload {
  level: number;
  stage: 'baby' | 'young-baby' | 'teen' | 'older-teen' | 'adult';
  evolvingTo?: 'baby' | 'young-baby' | 'teen' | 'older-teen' | 'adult';
}

interface QuipChangedPayload {
  text: string;
  durationMs: number;
}

interface BoundsChangedPayload {
  width: number;
  height: number;
}

contextBridge.exposeInMainWorld('beaverBuddy', {
  requestCaptureMode: (mode: 'hover-forward' | 'full-capture'): void => {
    if (mode !== 'hover-forward' && mode !== 'full-capture') {
      throw new TypeError(`Invalid capture mode: ${String(mode)}`);
    }
    ipcRenderer.send(INPUT_CAPTURE_MODE_CHANNEL, mode);
  },
  onPausedChanged: (callback: (paused: boolean) => void): void => {
    ipcRenderer.on(PAUSE_CHANGED_CHANNEL, (_event, paused: boolean) => {
      callback(paused);
    });
  },
  onPetChanged: (callback: (pet: PetChangedPayload) => void): void => {
    ipcRenderer.on(PET_CHANGED_CHANNEL, (_event, pet: PetChangedPayload) => {
      callback(pet);
    });
  },
  // One-way main -> renderer only; nothing renderer -> main is exposed here.
  onHatchStart: (callback: () => void): void => {
    ipcRenderer.on(HATCH_START_CHANNEL, () => {
      callback();
    });
  },
  // One-way main -> renderer only; nothing renderer -> main is exposed here.
  onQuip: (callback: (quip: QuipChangedPayload) => void): void => {
    ipcRenderer.on(QUIP_CHANGED_CHANNEL, (_event, quip: QuipChangedPayload) => {
      callback(quip);
    });
  },
  // One-way main -> renderer only; notifies the renderer of the overlay's
  // current work-area bounds so it does not rely on window.innerWidth/Height.
  onBoundsChanged: (callback: (bounds: BoundsChangedPayload) => void): void => {
    ipcRenderer.on(BOUNDS_CHANGED_CHANNEL, (_event, bounds: BoundsChangedPayload) => {
      callback(bounds);
    });
  },
  // One-way main -> renderer only; fires when the settings "make the beaver
  // work" button is clicked.
  onForceWork: (callback: () => void): void => {
    ipcRenderer.on(FORCE_WORK_CHANNEL, () => {
      callback();
    });
  },
  // One-way main -> renderer only; fires for allowlisted animations from
  // Settings Playground or Agent Hook reactions.
  onPlayAnimation: (callback: (anim: string) => void): void => {
    ipcRenderer.on(PLAY_ANIMATION_CHANNEL, (_event, anim: string) => {
      callback(anim);
    });
  },
  // One-way main -> renderer only; toggles the agent needs-attention sign.
  onAgentAttention: (callback: (active: boolean) => void): void => {
    ipcRenderer.on(AGENT_ATTENTION_CHANNEL, (_event, active: boolean) => {
      callback(Boolean(active));
    });
  },
  // Narrow renderer -> main signal for secret easter eggs (strictly allowlisted).
  notifyEasterEgg: (kind: 'angry'): void => {
    if (kind !== 'angry') {
      throw new TypeError(`Invalid easter egg kind: ${String(kind)}`);
    }
    ipcRenderer.send(EASTER_EGG_EVENT_CHANNEL, kind);
  },
});
