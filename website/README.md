# Beaver Buddy Product Website (`website`)

## Overview
Zero-dependency, standalone static product website (`index.html`, `styles.css`, `app.js`) showcasing Beaver Buddy with a live interactive 5-stage Canvas2D sprite playground, interactive Easter egg overlays (Glasses + Book, Sleep-Deprived, Build Friday Hat, Alert Sign `!`, Angry Beaver), the handcrafted `Dam Jump!` Beaver Runner mini-game, an exact quadratic XP curve simulator, multi-agent hook overview, and Windows/macOS download guidance.

## Interface
- `[index.html]` — Semantic static landing page with `#beaverCanvas` playground, `#damJumpCanvas` mini-game, XP simulator, privacy invariants, and GitHub Releases download links.
- `[styles.css]` — Responsive dark-theme layout and `image-rendering: pixelated` canvas styling (zero external fonts or CDN stylesheets).
- `[app.js]` — Classic `defer` IIFE bundle driving sprite loading (with inline `FALLBACK_META` for offline `file://` compatibility), playground animation/Easter egg rendering, `Dam Jump!` runner loop, calibrated XP simulator (`xpForLevel`, `levelForXp`, `stageForLevel`), OS detection, and Konami/brand-click party mode.
- Bundled local assets under `assets/` (`beaver-buddy-icon.png`, `character-map.json`, `sprites/*.{png,json}`) populated via `npm run website:sync`.

## Invariants
- Zero external CDN scripts, stylesheets, or frameworks (`src/main/website-assets.test.ts`).
- Must work identically when opened directly via `file://` as well as HTTP (`<script defer src="app.js">`, never `type="module"`, with `FALLBACK_META` matching `assets/sprites/*.json`).
- XP simulator level thresholds in `[app.js]` stay calibrated to `src/main/xp/curve.ts` (L2 = 469, L25 = 73,242, L32 = 120,000).
- Download links target GitHub Releases (`/releases`) rather than `/releases/latest` so links never 404 before a release tag exists.

## Side Effects
- Mutates DOM elements and Canvas2D surfaces (`#beaverCanvas`, `#damJumpCanvas`), fetches local relative `assets/sprites/*.json` (gracefully falling back to `FALLBACK_META`), and copies CLI snippets via `navigator.clipboard` on user click.

## Verification
- Run: `npm run website:sync && node --check website/app.js && npm test -- src/main/website-assets.test.ts`
