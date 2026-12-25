# Build, Sync, Signing & QA Scripts (`scripts`)

## Overview
Cross-platform Node and PowerShell helper scripts supporting asset compilation (`build-assets.js`), website sprite syncing (`sync-website-assets.js`), local token usage inspection (`usage-cli.js`), agent skill installation (`install-skills.mjs`), CDP screenshot capture (`cdp-screenshot.mjs`), and Windows Authenticode dev certificate signing/verification.

## Interface
- `[build-assets.js]` — Copies static HTML (`src/renderer/index.html`, `src/main/mrr/settings.html`), `assets/sprites/`, `assets/character-map.json`, and `src/main/xp/model-weights.json` into `dist/`.
- `[sync-website-assets.js]` — Mirrors `assets/sprites/`, `assets/beaver-buddy-icon.png`, and `assets/character-map.json` into `website/assets/`.
- `[usage-cli.js]` — CLI utility inspecting discovered local usage logs and aggregated totals via compiled `dist/main/usage/`.
- `[install-skills.mjs]` — Copies committed `skills/` into local gitignored `.agents/skills/`.
- `[cdp-screenshot.mjs]` — Captures clean desktop/renderer screenshots via Chrome DevTools Protocol for design-gate reviews.
- `[new-dev-signing-cert.ps1]` — Generates a self-signed Windows Authenticode development certificate.
- `[verify-signatures.ps1]` — Verifies Authenticode signatures on packaged Windows release artifacts.
- Subdirectories:
  - [Sprite & Icon Pipeline](./gen-sprites/README.md) — Pure-Node PNG/ICO encoders, sprite ingesters, and multi-stage animation row bakers.

## Invariants
- `[build-assets.js]` and `[sync-website-assets.js]` are idempotent: they clean and recreate target sprite folders on every run so removed assets never linger.
- Zero external npm dependencies are required by any script under `scripts/`.

## Side Effects
- Reads repository assets and writes build/bundle outputs to `dist/`, `website/assets/`, `.agents/skills/`, or Windows certificate stores (when invoking `new-dev-signing-cert.ps1`).

## Verification
- Run: `npm run build && npm run website:sync && npm test -- scripts/`
