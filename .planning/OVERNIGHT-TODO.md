# Beaver Buddy — Overnight Autonomous Execution To-Do List

> Master checklist tracking every workstream required to complete the app, multi-stage animations, secret Easter eggs, multi-agent hooks, standalone website, dependency audit, EGM README bootstrap, verification, and remote branch push.

**Branch:** `feat/complete-app-animations-website` (target remote: `origin` = `ai-beavers/beaver-buddy`; never push to `fork`, never push to `main`).
**Strict Dependency Rule:** Zero random community packages. Everything new is handcrafted directly; existing `package.json` devDependencies are audited against multiple independent authoritative sources in `docs/dependency-audit.md`.

---

## Workstream 1 — To-Do Tracking & Multi-Source Dependency Audit
- [x] Create `.planning/OVERNIGHT-TODO.md` tracking all workstreams
- [x] Audit `package.json` (confirm 0 runtime `dependencies`, verify every `devDependency` against ≥2 independent authoritative sources)
- [x] Write `docs/dependency-audit.md`

## Workstream 2 — Multi-Stage Animations (All 5 Life Stages) & Character Map (M4/P4)
- [x] Inspect committed `beaver-young-baby.png`, `beaver-teen.png`, `beaver-older-teen.png` tiles & palettes
- [x] Handcraft pure-Node sprite row builder (`scripts/gen-sprites/build-stage-rows.mjs` + `.d.mts` + `.test.ts`) preserving `idle`/`walk` byte-for-byte while adding `struggle`, `parachute-wind` (128px), `land`, `wave`, `sleep`, `stretch` to `young-baby`, `teen`, `older-teen` + `type` to `teen` & `older-teen`
- [x] Bake updated sheets into `assets/sprites/` and update `assets/STYLE.md` provenance
- [x] Unlock stage-appropriate capabilities in `src/renderer/stage-capabilities.ts` and renderer gating
- [x] Create declarative `assets/character-map.json` linking levels, stages, sprites, animation rows, and capabilities + sync in `scripts/build-assets.js` & `scripts/sync-website-assets.js`
- [x] Add unit tests verifying character-map integrity, sprite determinism, grounding, and capability alignment

## Workstream 3 — Adult Rows (`speak`, `shake-dry`), Notification Sign, Secret Easter Eggs & Mini-Game
- [x] Wire `speak` and `shake-dry` into `activity-routine.ts`, `settings-validate.ts`, and Settings Actions playground
- [x] Handcraft pixel-art Notification Sign (`!`) overlay for `agentNeedsAttention` (M3/P2 + M5/P11) and wire IPC state from `main.ts` -> `preload.ts` -> `renderer.ts`
- [x] Extend Angry Beaver Easter egg to trigger on BOTH rapid clicks AND rapid grabs
- [x] Implement true Sleep-Deprivation look (pixel dark under-eye bags + tired cues during 02:00–04:59 OR extended continuous app uptime)
- [x] Implement Time-of-Day reactive behavior (morning / daytime / evening / late-night quips + autonomous activity preferences)
- [x] Implement Glasses + Book reading mode (`reading` activity + pixel-art glasses & open book overlay)
- [x] Implement Build Fridays visual celebration (pixel-art party hat + pixel confetti on Fridays or secret toggle)
- [x] Handcraft Dino-game-style Beaver Runner mini-game (`Dam Jump!`) playable in desktop Settings window (Actions tab) AND on the website
- [x] Add thorough unit tests for all new Easter eggs, overlays, time-of-day reactions, and mini-game integration

## Workstream 4 — Multi-Agent Local Hook Support (M3/P1 WAVE-3)
- [x] Extend `src/main/agent-hooks/parser.ts` with strict allowlist mappers for Codex, Pi Agent, Kimi Code, and OpenCode
- [x] Build zero-dependency local hook installers/uninstallers (`src/main/agent-hooks/multi-agent-installer.ts`) for Claude Code, Codex, Pi Agent, Kimi Code, and OpenCode (opt-in, idempotent, non-destructive, SHA-256 hashed session IDs, zero network)
- [x] Wire multi-agent hook status & toggles through `main.ts`, `settings-window.ts`, `settings-validate.ts`, `settings-preload.ts`, and `settings.html`
- [x] Write comprehensive unit tests covering install, idempotency, uninstall, PII redaction, and end-to-end drop-file ingestion for all 5 agents

## Workstream 5 — Standalone Website Polish & Completeness
- [x] Sync all updated multi-stage sprite sheets and `character-map.json` into `website/assets/`
- [x] Expose all 5 stages' expanded animations, `speak`, `shake-dry`, and interactive Easter egg demos (Glasses + Book, Sleep-Deprived, Build Fridays, Notification Sign, Angry Beaver) in `website/`
- [x] Embed handcrafted `Dam Jump!` Beaver Mini-Game on `website/` using real pixel beaver sprites
- [x] Fix download links so they point cleanly to the GitHub Releases page (no 404 `/releases/latest`) with clear Windows/macOS and build-from-source guidance
- [x] Verify `file://` and HTTP compatibility, zero external CDN scripts, `node --check website/app.js`, and `website-assets.test.ts`

## Workstream 6 — EGM Peanuts-and-Hay README Bootstrap (`/egm-bootstrap`)
- [x] Bootstrap Peanuts READMEs across all source directories (`src/main/**`, `src/renderer/`, `scripts/gen-sprites/**`, `scripts/`, `tools/puppet-studio/**`, `website/`)
- [x] Bootstrap Intermediate Blueprint READMEs (`src/README.md`, `tools/README.md`)
- [x] Update root `README.md` via Correction & Modification Policy (preserving existing docs while adding EGM Blueprint sections)
- [x] Verify every README against real code symbols and confirm 100% of relative links resolve to existing files

## Workstream 7 — Full Verification, Planning Sync & Push
- [x] Update `.planning/STATE.md`, `.planning/ROADMAP.md`, `.planning/OVERNIGHT-TODO.md`, and `HANDOFF.md`
- [x] Run full verification: `npm run website:sync`, `npm run build`, `npm run typecheck`, `npm run lint`, `npm test` (75/75 files, 793 passed), `node --check website/app.js`, and EGM audit (17 READMEs, 27 links, 515 symbols, 0 errors)
- [x] Keep untracked local files (`.kimi-code/`, `BEAVER BUDDY ANIMATIONS WORKFLOW.json`, `design-assets/`) out of commits
- [x] Push `feat/complete-app-animations-website` to `origin` (`ai-beavers/beaver-buddy`)
