# Application Source (`src`)

## Overview
Core runtime source tree for the Beaver Buddy desktop application, strictly partitioned along Electron's process security boundary between the privileged main process (`src/main/`) and the sandboxed Canvas2D overlay renderer (`src/renderer/`).

## Subdirectories & Boundaries
- [Main Process](./main/README.md) — Electron lifecycle, overlay/tray adapters, security hardening, IPC channels, local usage parsers, XP/evolution engine, profile/achievements, quips, local multi-agent hooks, and hardened Settings/MRR window.
- [Sandboxed Renderer](./renderer/README.md) — Plain-Canvas2D pet animation loop, roaming state machine, 5-stage sprite rendering, speech bubbles, growing tree prop, secret Easter eggs, and HiDPI DPR scaling.
