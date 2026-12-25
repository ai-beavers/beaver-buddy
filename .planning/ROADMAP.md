# Roadmap — Beaver Buddy

> The route: milestones and their phases. `[ ]` open · `[x]` done.
> Waves live in each phase's `Planning/Milestone-N/Phase-N/Waves/WAVE-X.md`.
> Item-Specs #1–#64: `.flightplan/Reference/windows-native-flight-plan.md` ·
> Meeting source Cycle 1: `.flightplan/Meetings/2026-07-21-planung/`

## 🎯 Cycle 1 (defined 2026-07-21)

**Exit criteria:** ① downloadable app (installer via release pipeline) ② 100 downloads ③ 7 contributors (currently 3)
**Horizon:** ~6–8 weeks with parallel work (M3 ∥ M4 ∥ M5 assets)

**Team & agents (binding):**
| Person | Role | Agent |
|---|---|---|
| Rodgi (Owner) | State-logic definition, features, review, owner decisions | **pi (Rodgi only)** |
| Vlady | Sprite animations | **Claude Code** |
| Jurij | Event logic, hard tech | **Claude Code** |

Rule: exactly **one accountable per phase**; agents work only for the phase owner.

## Milestones

### M1 — Windows-native app ✅ · Z1 (done, Rodgi)
- [x] Phase 1 — Windows infrastructure (#1–#6)
- [x] Phase 2 — Round 2 parity & polish (#46–#62)

### M2 — Asset pipeline & animations ✅
- [x] Phase 1 — PixiJS Puppet Studio (BL-14)
- [x] Phase 2 — ComfyUI “PixelArt Builder"
- [x] Phase 3 — Parachute drop (all 5 life stages ship `struggle`/`parachute-wind`/`land` and unlock `canGrab`)

### M3 — Recording Agent & notifications ✅
- [x] Phase 1 — Event detection via **own agent-CLI hooks** · WAVE-1 ✅ Herdr evaluation · WAVE-2 ✅ Claude Code tracer bullet · WAVE-3 ✅ multi-agent local hook installers (Claude Code, Codex, Pi Agent, Kimi Code, OpenCode) with zero Herdr dependency and zero runtime network
- [x] Phase 2 — Notification display (speech bubble + handcrafted pixel-art `!` wooden alert sign overlay on `needs-attention`)
- [x] Phase 3 — Security gate & event↔animation hardening (SHA-256 hashed session IDs, strict payload allowlists, non-destructive opt-in config updates)

### M4 — Level, XP & profile system ✅
- [x] Phase 1 — Token tracking & aggregation (daily, per model, no cache; #24/#25) · WAVE-1 reader/aggregation ✅ · WAVE-2 durable daily storage ✅ (`src/main/usage/daily-store.ts`)
- [x] Phase 2 — XP/level model + level table 1–32 (quadratic curve, 5 stages, model-weighted XP, uncapped past L32)
- [x] Phase 3 — Persistence & profile (custom naming, active-day streaks, 8 achievements — `src/main/profile/`)
- [x] Phase 4 — Character-map JSON (`assets/character-map.json` verified by `src/main/character-map.test.ts`)

### M5 — Animations & Secret Easter Eggs ✅
- [x] P1–P8 — Adult animations wired in runtime (`activity-routine.ts`, `tree-prop.ts`, `renderer.ts`) including `drink`, `sleep`+`stretch`, `exercise`, `stickPlay`, `watering` + 3-stage swaying tree, `wave`, `speak`, `shake-dry`
- [x] P9 Toilet — WAVE-1 assets ✅ · WAVE-2 runtime ✅ (`src/renderer/toilet-routine.ts`)
- [x] P10 Phone/Brain Rot — WAVE-1 assets ✅ · WAVE-2 runtime ✅
- [x] P11 Meeting/Speech & Alert Sign — `speak` row + pixel-art `!` notification sign wired
- [x] P12 Stage art package — `beaver-young-baby`, `beaver-teen`, and `beaver-older-teen` expanded via `scripts/gen-sprites/build-stage-rows.mjs` + `assets/character-map.json`
- [x] Secret Easter Eggs — Angry Beaver (rapid clicks & rapid grabs), Sleep-Deprived under-eye bags (02:00–04:59 or extended uptime), Time-of-Day reactive quips & activities, Glasses + Book reading mode, Build Fridays party hat + confetti, handcrafted `Dam Jump!` Beaver Runner mini-game

### M6 — Contribution readiness, website & release · Z1 exit
- [x] Phase 1 — Contributor/API/asset-builder docs + EGM Peanuts-and-Hay READMEs across all source directories + `docs/dependency-audit.md`
- [x] Phase 2 — Settings & tray (#33–#36): 4-tab hardened Settings UI (Beaver, Connect, Actions + mini-game, Growth)
- [ ] Phase 3 — Human Windows/macOS visual QA sign-off on packaged installers
- [x] Phase 4 — Release pipeline & distribution (Windows + macOS CI/release workflows + standalone interactive website under `website/`)

### Post-Cycle 1
Auth/account linking · Prestige system · Cosmetic monetization · MRR #26/#27 ·
Overlay & window behavior #28–#32 · Quips/state-machine extensions #19–#23 ·
M5 P6–P12 · Owner decisions #3/#4b/#63/#64 · Hidden easter eggs (NOTE.md)

## 🔗 Dependency overview

| Phase | Blocked by | Reason |
|---|---|---|
| M3/P1, M4/P1, M6/P2, M6/P4 | **none** | can be started in parallel immediately |
| M5 assets (all phases) | M2/P1–P2 ✅ | already fulfilled → assets can start immediately |
| M3/P2, M3/P3 | M3/P1 | display/security need event model |
| M4/P2 | M4/P1 | XP model needs token data basis |
| M4/P3 | M4/P2 | profile/achievements need level model |
| M4/P4 | M2/P1–P2 ✅ | character map uses bake format |
| M5 runtime (level-trigger) | M4/P2 | unlock from ~level 8 |
| Future event animations (new M5 phases, e.g. holding up a sign) | M3/P2 | display contract from Recording Agent |
| M6/P1 | M3, M4 | docs document their architecture |
| M6/P3 | M5 P1–P5 | QA/design gates need Z1 animation scope |

**Long version:** `Blocked by:` field in every `PHASE.md`, `Dependencies` section in every `MILESTONE.md`.
