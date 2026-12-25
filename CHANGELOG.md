# Changelog

All notable changes to Beaver Buddy are documented in this file.

## [Unreleased / 0.2.0]

### Added
- **Complete Adult Animation Engine (`src/renderer/activity-routine.ts`, `tree-prop.ts`)**:
  - Wired all remaining baked adult sprite animations into the live roaming state machine: Coffee/Boba break (`drink`), Nap + Wake-up Yoga Stretch (`sleep` → `stretch`), Dumbbell Workout (`exercise`), Stick Play (`throw-stick` → `collect-sticks`), Phone Brain-Rot (`brainrot`), Wave (`wave`), Talking Mouth Sync during speech bubbles (`speak`), and Plant & Water Growing Tree (`watering` + animated `tree-stage-1/2/3` desktop prop).
- **Secret Easter Eggs (`src/renderer/easter-eggs.ts`)**:
  - **Angry Beaver**: grabbing the beaver 3 times rapidly triggers shake jitter, comic pixel anger mark, and sassy all-lowercase beaver quips.
  - **Night-Owl Mode (00:00–04:59)**: late-night local clock reactions, floating pixel `z Z` particles during naps, and Night-Owl achievement.
  - **Build Fridays**: Friday local-date quips celebrating AI Beavers Build Fridays.
- **Own Local Agent Hook Detector (`src/main/agent-hooks/`, M3/P1)**:
  - Zero-dependency local file-drop detector reusing Herdr's 1:1 state vocabulary (`working`, `needs-attention`, `done`, `idle`, `unknown`) without bundling or requiring Herdr.
  - Strict privacy allowlist: hashes `session_id` with SHA-256 and discards all prompts, paths, usernames, and tokens before writing to disk.
  - Opt-in idempotent Claude Code hook installer/uninstaller in Settings plus decoupled animation/quip reaction mapper.
- **Local Pet Profile, Custom Naming & Achievements (`src/main/profile/`, M4/P3)**:
  - Custom beaver naming persisted atomically in `<userData>/profile.json` and reflected in the tray tooltip and menu.
  - Active-day tracking, consecutive-day streak counter, and 8 unlockable milestone achievements (including 7-day and 30-day active badges).
- **Durable Daily Per-Model Token Store (`src/main/usage/daily-store.ts`, M4/P1 WAVE-2)**:
  - Persists daily per-model real input/output token aggregates (cache excluded) with high-water-mark merging so log rotation never loses history.
- **Tabbed Settings Window (`src/main/mrr/settings.html`)**:
  - Clean light/dark-aware tabbed UI (Beaver Profile & Achievements, Connect & Live Hooks, Animation Playground, Growth/MRR) inside the pinned 420×713 window with strict CSP.
- **Native Windows + macOS CI & Release Pipeline (M6/P4)**:
  - Added `macos-latest` packaging to CI and a tag-driven `release.yml` workflow building Windows (NSIS + Portable `.exe`) and macOS (`.dmg` + `.zip` for arm64 & x64).
- **Interactive Product Website (`website/`)**:
  - Standalone static landing page with a live Canvas2D interactive beaver playground rendering the real pixel-art sprite sheets, 5-stage evolution preview, animation triggers, grab/parachute + angry easter egg interactions, OS-aware Windows/macOS downloads, and privacy overview.

### Fixed
- Fixed missing `'pi' | 'kimi' | 'opencode'` target union types in `src/main/mrr/settings-preload.ts`.

## [0.1.0]

- Initial transparent, click-through, HiDPI-aware Electron desktop pet overlay for Windows and macOS.
- First-launch lodge hatch sequence, 5 life stages with model-weighted quadratic XP progression, local token usage parsers (Claude Code, Codex, Pi Agent, Kimi Code, OpenCode), optional Stripe/RevenueCat MRR mode, canned quips, grab/parachute drop, typing gag, and toilet+newspaper+recovery routine.
