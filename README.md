# Beaver Buddy 🦫

A pixel-art desktop beaver for macOS and Windows. It hatches from a lodge on first
launch, then roams your desktop, drops the occasional quip, and **evolves as you
burn AI tokens** — a Tamagotchi for people who build with coding agents.

> Built by **[AI Beavers](https://github.com/ai-beavers)** — a global community of
> builders. Contributors welcome (see [Contributing](#contributing) below).

<p align="center">
  <img src="assets/sprites/beaver-baby.png" alt="Baby beaver sprite sheet" width="200">
  &nbsp;&nbsp;
  <img src="assets/sprites/beaver-teen.png" alt="Teen beaver sprite sheet" width="200">
</p>
<p align="center"><em>baby and teenager preview — the beaver evolves through five life stages as you burn tokens</em></p>

## What it does

- **Lives on your desktop** — a transparent, always-on-top, **click-through** overlay
  (it never steals a click, keystroke, or focus) plus a menu-bar tray icon.
- **Hatches once** — first run plays a Pokémon-style lodge hatch, then the baby beaver
  settles in and starts roaming the screen edges.
- **Talks & emotes** — canned pixel speech-bubble quips (all-lowercase beaver voice)
  with mouth-movement sync (`speak`) fire on events: app start, long coding session,
  daily token-spend tiers (weak / ok / crazy), idle, evolution, live coding-agent
  hooks, achievements, and secret easter eggs (Angry Beaver, Night-Owl, Build Fridays).
  No LLM, no network — the lines are static strings.
- **Full adult animation suite & growing tree** — adult beavers code on a laptop,
  take coffee/boba breaks, nap and do a wake-up yoga stretch, lift dumbbells, throw
  and collect sticks, scroll phone brain-rot, run the toilet+newspaper+wave gag,
  wave hello, and plant/water a 3-stage swaying desktop tree.
- **Live local agent hooks (zero Herdr dependency)** — opt in via Settings to
  register local hooks for Claude Code, Codex, Pi Agent, Kimi Code, or OpenCode
  so the beaver reacts in real time to `working`, `needs-attention` (with a
  pixel `!` alert sign), and `done` states using a strict privacy allowlist
  (SHA-256 hashed session IDs, zero prompts/paths read).
- **Profile, naming & achievements** — give your beaver a custom name, track active
  days and streaks, unlock 8 milestone achievements (including 7-day and 30-day
  badges), and keep durable daily per-model token history across log rotations.
- **Grows on your token burn** — reads supported **local** Claude Code, Codex,
  Pi Agent, Kimi Code and OpenCode usage logs, turns real input/output tokens
  (cache excluded) into model-weighted XP, and evolves through five life stages:
  **baby → young baby → teenager → older teenager → adult**. Reading is read-only,
  offline, and never leaves your machine — only derived token counts, never prompt
  contents. See [Windows usage tracking](#windows-usage-tracking) for discovery details.
- **Optional MRR mode** — instead of tokens, drive XP from Stripe / RevenueCat
  (read-only keys stored in the platform's secure storage). Off by default.
  Available on Windows once a Stripe or RevenueCat key is saved.
- **Respects you** — no telemetry, no auto-update, no phone-home. Pause anytime from
  the tray; animation pauses on display sleep.
- **Single instance** — starting the app a second time does not open another beaver;
  it brings the existing one to the foreground.

Supported on macOS 14+ (Apple Silicon & Intel) and Windows 10/11. Both native
installers are built in CI (`.github/workflows/ci.yml` and `release.yml`).

## Run it

```bash
npm ci      # install exact, locked dependencies
npm start   # build + launch the overlay
```

Requires **Node 24.x** and **macOS 14+** or **Windows 10/11**. To re-play the
hatch after first launch, delete the `onboarding-state.json` file in the app's
user data directory and restart.

## Build & Package

The build pipeline is cross-platform and has been verified on Windows, macOS, and Linux.

```bash
npm run build                       # TypeScript + asset copy (cross-platform)
npx electron-builder --win --publish never   # Windows NSIS installer + portable .exe
npx electron-builder --mac --publish never   # macOS .dmg
```

Windows packaging produces:

- `release/Beaver Buddy Setup 0.1.0.exe` — NSIS installer
- `release/Beaver Buddy 0.1.0.exe` — portable executable

> **Note:** CI and dev builds are self-signed (see
> [docs/code-signing.md](docs/code-signing.md)). Windows Defender SmartScreen
> may still show a warning on first run until a trusted certificate is used.

### Windows overlay & tray behavior

On Windows the beaver lives in a transparent, click-through overlay that is kept
above normal application windows. The overlay is sized to the usable work area of
the primary display so the beaver stays clear of the visible taskbar, regardless
of whether the taskbar is at the bottom, top, left, or right edge of the screen.

The tray icon uses the colored `assets/tray-icon.png` on Windows and the template
image `assets/tray-iconTemplate.png` on macOS.

### State persistence on Windows

State files (onboarding, XP, settings) are written atomically with an
asynchronous retry loop that handles transient Windows file locks (`EPERM`,
`EBUSY`). The temporary file is kept in the target directory so the final rename
stays on the same volume, and the temporary file is cleaned up even on failure.
This makes state saves robust against antivirus scanners, indexers, or other
short-lived locks.

### HiDPI / display scaling (Windows)

The overlay renders at the native device pixel ratio on Windows, so the beaver
stays crisp at 100 %, 125 %, 150 % and 200 % display scaling. Pixel art is drawn
with nearest-neighbor scaling and `imageSmoothingEnabled = false`; at 125 %/
150 % the pixel grid may show minor unevenness, but no bilinear blur. The
renderer keeps logical bounds separate from the physical canvas size, so roaming,
hatch placement and bubble layout are unaffected by DPR.

See the [Phase 4 Windows design-gate verdict](docs/design-reviews/phase-4-windows/verdict.md)
for the full visual evaluation.

### Windows usage tracking

On Windows, Beaver Buddy discovers Claude Code usage logs in **both** the
legacy location `%USERPROFILE%\.claude` and the XDG path `~/.config/claude`
(Union semantics — users who migrated or use WSL toolchains may have data in
either spot).

You can override the search location with the `CLAUDE_CONFIG_DIR` environment
variable. It accepts comma-separated paths on all platforms; on Windows it also
accepts semicolons as separators (e.g. `C:\logs\claude;D:\more-logs`). Colons are
not treated as separators on Windows because they would conflict with drive
letters.

**Codex usage tracking on Windows** uses Union semantics: all existing candidate
paths are scanned and results are merged, deduplicated by relative session path
(earliest candidate wins on collision). The candidates in priority order are:
`CODEX_HOME` (override), `%LOCALAPPDATA%\Codex`, `%APPDATA%\Codex`, and
`~/.codex` (legacy). This handles the common case where the Codex desktop app
creates an empty `%APPDATA%\Codex` folder that would otherwise hide CLI sessions
under `~/.codex`.

**Additional local harnesses** are discovered from their documented session roots:
Pi Agent via `PI_AGENT_DIR` (default `~/.pi/agent/sessions`), Kimi Code via
`KIMI_DATA_DIR` (defaults `~/.kimi` and `~/.kimi-code`), and OpenCode via
`OPENCODE_DATA_DIR` (default `~/.local/share/opencode`). Each override accepts
comma- or semicolon-separated directories. Only enumerated session files and
derived token counts are read.

**MRR mode on Windows** uses `electron.safeStorage` (DPAPI-backed) to store Stripe
and RevenueCat read-only keys locally. Once a key is saved, the tray's Growth menu
and the Settings window let you switch from tokens to MRR.

**WSL-based Claude Code / Codex installations** use Linux-native paths under
`\\wsl$\<distro>\...`, which are invisible to the native Windows process. If you
use Claude Code or Codex inside WSL, set the `CLAUDE_CONFIG_DIR` or `CODEX_HOME`
environment variable to point to the WSL path so Beaver Buddy can discover your
usage logs.

## Project layout

- `src/main/` — Electron main process: overlay window + hardening, tray, usage-log
  parsing + durable daily store, XP/evolution engine, local agent-hook detector,
  local profile & achievements, optional MRR (Stripe/RevenueCat) behind IPC.
- `src/renderer/` — the pet itself: canvas sprite rendering, roaming, adult activity
  routines, growing tree prop, secret easter eggs, quip bubbles, hatch/evolution
  animations (sandboxed, no Node access).
- `website/` — standalone interactive product website (open `website/index.html` or
  deploy to static hosting; refresh bundled sprites via `npm run website:sync`).
- `assets/` — committed PNG sprite sheets + `STYLE.md` (palette/grid rules).
  Every figure is cataloged in [`docs/asset-gallery.md`](docs/asset-gallery.md).
- `scripts/gen-sprites/` — the asset-generation pipeline.
- `tools/puppet-studio/` — dev-time PixiJS authoring studio (ADR 003): rigs
  ComfyUI-generated parts and bakes app-compatible sprite sheets. Never shipped;
  run with `npm run studio` (see `tools/puppet-studio/README.md`).
- `docs/` — ADRs, design reviews, asset gallery, pipeline docs (index:
  [`docs/README.md`](docs/README.md)).
- `scripts/` — build + QA helpers (`build-assets.js`, `usage-cli.js`, CDP
  screenshots, code-signing scripts).
- `.github/` — CI workflows + PR template.
- `.agents/skills/` — vendored PixiJS agent skills (pinned by
  `skills-lock.json`). Flightplan planning/tooling is maintainer-local
  (gitignored `.flightplan/`, `.claude/`).

## Local Interface & Invariants

- `[eslint.config.js]` — Flat ESLint v10 configuration enforcing TypeScript strictness and `no-restricted-imports` so dev-only `pixi.js` can never be imported under `src/`.
- `[vitest.config.ts]` — Vitest unit-test runner configuration targeting `src/**/*.test.ts`, `scripts/**/*.test.ts`, and `tools/**/*.test.ts`.

## Subdirectories & System Boundaries

- [Application Source (`src`)](./src/README.md) — Core Electron main process (`src/main/`) and sandboxed Canvas2D overlay renderer (`src/renderer/`).
- [Build & Asset Scripts (`scripts`)](./scripts/README.md) — Cross-platform asset compilation, website syncing, signing helpers, and pure-Node sprite/icon bakers (`scripts/gen-sprites/`).
- [Developer Tools (`tools`)](./tools/README.md) — Dev-time PixiJS Puppet Studio (`tools/puppet-studio/`, never shipped in runtime).
- [Standalone Website (`website`)](./website/README.md) — Zero-dependency interactive product site, live 5-stage Canvas2D playground, Easter egg demos, and `Dam Jump!` mini-game.
- [Documentation (`docs`)](./docs/README.md) — ADRs, design reviews, asset gallery, agent-hook research, and multi-source dependency audit (`docs/dependency-audit.md`).

## Global Invariants

- **Zero runtime npm dependencies:** `package.json` ships no runtime `"dependencies"`; all shipped logic under `src/` and `website/` is handcrafted on Node.js, Electron, and Web Canvas2D APIs (audited in [`docs/dependency-audit.md`](docs/dependency-audit.md)).
- **Strict Electron process isolation:** every `BrowserWindow` runs with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, plus session/window hardening blocking remote navigation, new windows, downloads, and permission requests.
- **Privacy & zero telemetry:** local usage parsers (`src/main/usage/`) are read-only and enumerated; local multi-agent hooks (`src/main/agent-hooks/`) inspect only structural event names and SHA-256 hash session IDs; prompts, paths, and usernames never hit disk or leave the machine.
- **Click-through & HiDPI pixel discipline:** the desktop overlay defaults to click-through (`hover-forward`), renders nearest-neighbor (`imageSmoothingEnabled = false`) at native DPR, and separates movement dt from the 8 fps sprite clock.
- **Declarative character progression:** `assets/character-map.json`, `src/main/xp/curve.ts`, `src/renderer/stage-capabilities.ts`, and all 5 committed `assets/sprites/beaver-*.json` sheets stay strictly aligned (enforced by `src/main/character-map.test.ts`).

## Global Side Effects

- Persists app state atomically inside a single OS userData directory (`xp-state.json`, `settings-state.json`, `onboarding-state.json`, `pet-profile.json`, `daily-usage-history.json`, and local `agent-events/*.json`).
- Stores optional Stripe / RevenueCat read-only credentials exclusively in macOS Keychain or Windows DPAPI (`electron.safeStorage`).
- When explicitly opted in by the user in Settings, registers local zero-dependency hook scripts/plugins for Claude Code, Codex, Pi Agent, Kimi Code, or OpenCode without modifying unrelated user settings.

## System Verification

- Run: `npm run website:sync && npm run build && npm run typecheck && npm run lint && npm test`

## Troubleshooting

- **Multiple beavers / tray icons appear**

  This happens when earlier Electron processes were not shut down cleanly. Use
  Task Manager to end all `electron.exe` processes from the Beaver Buddy folder,
  then restart the app. Starting Beaver Buddy twice is normally a no-op because
  of the single-instance lock; multiple visible beavers mean stale processes are
  still running.

- **Beaver is hidden behind the Windows taskbar**

  With the taskbar set to **auto-hide**, Electron cannot reliably detect the
  reserved edge from `workArea` alone. The overlay is therefore aligned to the
  full screen bounds, so the beaver may be briefly covered when the taskbar
  slides in. This is a known limitation; a fully robust fix would require the
  native Windows AppBar API (`SHAppBarMessage`). If the beaver stays behind the
  taskbar even when auto-hide is off, the current fallback is to raise the
  always-on-top level to `'pop-up-menu'` in `src/main/overlay-adapter.ts`
  (`configureAlwaysOnTop`). Report back whether `'normal'` or `'pop-up-menu'`
  works on your hardware so the default can be finalized.

- **Tray icon is hard to see on a dark taskbar**

  The Windows tray icon is a colored PNG generated from existing sprite assets.
  On dark taskbar backgrounds it may lack contrast. The Phase 4 design gate
  evaluated it as **CONDITIONAL PASS** — it is recognizable, but a professional
  icon design pass is still planned to replace the temporary asset.

- **Beaver looks slightly uneven at 125 % / 150 % Windows scaling**

  This is expected. The renderer uses nearest-neighbor scaling at the native
  device pixel ratio, which keeps edges sharp and avoids bilinear blur. At
  non-integer DPR values (1.25×, 1.5×) the pixel grid cannot map 1:1 to physical
  pixels, so some source pixels may appear 4 px wide and others 5 px wide during
  slow movement. 200 % scaling (DPR = 2) is perfectly integer and should look
  pixel-perfect.

- **Beaver is not visible in fullscreen apps**

  This is expected behavior. The overlay is meant to stay above normal windows
  without stealing focus or clicks, not to sit above fullscreen games or videos.

- **Animation pauses when the overlay is fully covered (Windows only)**

  Chromium on Windows pauses rendering for fully occluded windows as a
  power-saving optimization. When another window completely covers the beaver,
  the animation stops and resumes once the overlay becomes visible again. This
  is by design and cannot be overridden without battery-life impact.

## Contributing

Contributions are welcome — read the full step-by-step guide in
[`CONTRIBUTING.md`](CONTRIBUTING.md). This repo is executed largely by
autonomous build items, so the guardrails are strict and enforced in review —
please read [`PRD.md`](PRD.md) (the product source of truth) before opening a PR.

The essentials:

- **One branch + PR per change.** Branch `bl-item/<slug>/BL-<i>`, PR title `[BL-<i>] …`
  (or `[chore] …` / `[docs] …` for housekeeping). Never commit to `main`.
- **Conventional commits** — `feat:`, `fix:`, `docs:`, `chore:`.
- **Definition of done** — before you open a PR, all of these pass locally:
  ```bash
  npm ci && npm run typecheck && npm run lint && npm test
  ```
  plus the app launches and your change's acceptance criteria demonstrably hold, and
  the diff contains only your change's scope. "Compiles" is not "verified".
- **New dependencies are a hard sell.** Default answer is no. If you truly need one,
  justify it in the PR body (what it does, why ~50 lines of our own can't, and its
  license — **MIT / Apache-2.0 / BSD only**).
- **Merges are `--merge`** (no squash, no rebase). Only a human merges to `main`.
- **Working with agents?** Install the vendored agent skills once after cloning:
  `npm run skills:install` (copies `skills/` → `.agents/skills/`, which is gitignored).
  Local skill iterations stay untracked; a stable skill is shared by copying it back
  into `skills/` and opening a PR.
- **Security & privacy are non-negotiable** — no secrets in the repo, no telemetry,
  and never log or commit real prompts, repo paths, usernames, or account identifiers.
  See [`SECURITY.md`](SECURITY.md) to report a vulnerability privately.
- **Animation authoring** — see [docs/animation-authoring.md](docs/animation-authoring.md)
  for the ComfyUI + PixiJS puppet studio workflow.

New to the project? Good first areas are quips (`src/main/quips/`) and sprite/animation
polish (`assets/`, `src/renderer/`).

## License

[Apache-2.0](LICENSE).

---

Made with 🦫 by the **[AI Beavers](https://github.com/ai-beavers)** global builder
community.
