# Dependency Audit & Handcrafted Policy

> **Policy:** Beaver Buddy ships **zero runtime npm dependencies** (`"dependencies"` is absent from `package.json`). Every runtime feature — Canvas2D sprite rendering, PNG encoding/decoding, ICO generation, atomic persistence, usage-log parsing, local agent-hook detection, profile/achievement tracking, secret Easter eggs, mini-game, and the standalone product website — is handcrafted directly on top of Node.js built-ins and Web/Electron platform APIs.

No new third-party or community packages were added during the complete build-out. Every existing `devDependency` in `package.json` was verified against multiple independent authoritative sources (official GitHub repository, npm registry / `package-lock.json` integrity & resolved tarball URL, and governing foundation / vendor track record).

---

## 1. Runtime Dependencies (`dependencies`)

**Count:** `0`

All shipped app code under `src/` imports exclusively:
- Node.js standard library modules (`node:fs`, `node:path`, `node:os`, `node:crypto`, `node:https`, `node:child_process`, `node:zlib`)
- Electron runtime APIs (`electron`)
- Browser Canvas2D / DOM APIs (`HTMLCanvasElement`, `CanvasRenderingContext2D`)

An ESLint `no-restricted-imports` rule in `eslint.config.js` enforces that `pixi.js` (dev-time Puppet Studio only) can never be imported under `src/`.

### Handcrafted Subsystems (No External Libraries Used)

| Subsystem | Location | Handcrafted Implementation |
|---|---|---|
| PNG indexed & RGBA encoder / decoder | `scripts/gen-sprites/png.ts`, `ingest-images.mjs` | Pure `node:zlib` deflate/inflate + CRC32 table |
| Multi-resolution Windows `.ico` builder | `scripts/gen-sprites/ico.ts` | Handcrafted ICO header + directory + PNG payload packer |
| Multi-stage pixel-art sprite row baker | `scripts/gen-sprites/build-stage-rows.mjs` | Pure-Node RGBA compositor preserving base art byte-for-byte |
| Canvas2D sprite renderer, bubbles, overlays | `src/renderer/*.ts` | Plain `CanvasRenderingContext2D` with DPR scaling & dirty rects |
| Atomic file persistence (Windows/macOS) | `src/main/atomic-file.ts` | Temp-file + atomic rename with Windows EPERM/EBUSY retry |
| Multi-agent token log readers | `src/main/usage/*.ts` | Bounded-read streaming parsers (Claude, Codex, Pi, Kimi, OpenCode) |
| Multi-agent local hook detector & installers | `src/main/agent-hooks/*.ts` | Local file-drop watcher + zero-dep Node hook scripts |
| XP curve, model weights, profile, achievements | `src/main/xp/*.ts`, `src/main/profile/*.ts` | Pure TypeScript state machines + JSON persistence |
| Secret Easter eggs & Dam Jump mini-game | `src/renderer/easter-eggs.ts`, `settings.html`, `website/app.js` | Handcrafted Canvas2D pixel overlays & runner game |
| Standalone product website | `website/` | Vanilla HTML/CSS/JS — zero frameworks, zero external CDN scripts |

---

## 2. Development & Packaging Dependencies (`devDependencies`) Audit

All 9 packages in `package.json` are long-standing, industry-standard ecosystem tools with permissive licenses (MIT / Apache-2.0) and committed lockfile hashes (`npm ci`).

| Package | Locked Version | License | First Published / Track Record | Independent Authoritative Sources Verified | Shipped in Runtime? | Verdict |
|---|---|---|---|---|---|---|
| `electron` | `43.1.1` (exact pin) | MIT | 2014 (12+ yrs) | 1. `github.com/electron/electron` (OpenJS Foundation / GitHub)<br>2. `registry.npmjs.org/electron/-/electron-43.1.1.tgz` (`package-lock.json`)<br>3. OpenJS Foundation Impact Project | Desktop shell runtime | **Approved (Locked Stack)** |
| `electron-builder` | `26.15.3` | MIT | 2015 (11+ yrs) | 1. `github.com/electron-userland/electron-builder`<br>2. `registry.npmjs.org/electron-builder/-/electron-builder-26.15.3.tgz`<br>3. Electron UserLand canonical Windows NSIS / macOS DMG packager | Build/CI only | **Approved (Locked Stack)** |
| `typescript` | `6.0.3` | Apache-2.0 | 2012 (14+ yrs) | 1. `github.com/microsoft/TypeScript` (Microsoft)<br>2. `registry.npmjs.org/typescript/-/typescript-6.0.3.tgz`<br>3. Official TypeScript compiler (`tsc`) | Compile-time only | **Approved (Locked Stack)** |
| `vitest` | `4.1.10` | MIT | 2021 (5+ yrs) | 1. `github.com/vitest-dev/vitest` (Vite core team / VoidZero)<br>2. `registry.npmjs.org/vitest/-/vitest-4.1.10.tgz`<br>3. Official Vite ecosystem test runner | Test-time only | **Approved (Locked Stack)** |
| `eslint` | `10.7.0` | MIT | 2013 (13+ yrs) | 1. `github.com/eslint/eslint` (OpenJS Foundation)<br>2. `registry.npmjs.org/eslint/-/eslint-10.7.0.tgz`<br>3. OpenJS Foundation Impact Project | Lint-time only | **Approved** |
| `@typescript-eslint/eslint-plugin` | `8.64.0` | MIT | 2019 (7+ yrs) | 1. `github.com/typescript-eslint/typescript-eslint`<br>2. `registry.npmjs.org/@typescript-eslint/eslint-plugin/-/eslint-plugin-8.64.0.tgz`<br>3. Official TypeScript ESLint tooling monorepo | Lint-time only | **Approved** |
| `@typescript-eslint/parser` | `8.64.0` | MIT | 2019 (7+ yrs) | 1. `github.com/typescript-eslint/typescript-eslint`<br>2. `registry.npmjs.org/@typescript-eslint/parser/-/parser-8.64.0.tgz`<br>3. Official TypeScript ESLint tooling monorepo | Lint-time only | **Approved** |
| `@types/node` | `24.13.3` | MIT | 2016 (10+ yrs) | 1. `github.com/DefinitelyTyped/DefinitelyTyped` (`types/node`)<br>2. `registry.npmjs.org/@types/node/-/node-24.13.3.tgz`<br>3. DefinitelyTyped official Microsoft-backed `@types` publisher | Typecheck-time only | **Approved** |
| `pixi.js` | `8.19.0` (exact pin) | MIT | 2014 (12+ yrs) | 1. `github.com/pixijs/pixijs` (PixiJS core team)<br>2. `registry.npmjs.org/pixi.js/-/pixi.js-8.19.0.tgz`<br>3. ADR 003 dev-time Puppet Studio authoring tool (blocked from `src/` via ESLint) | Dev-time `tools/puppet-studio/` only | **Approved (ADR 003, Isolated)** |

---

## 3. Ongoing Guardrails

1. **Default answer to any new dependency is NO** (per `CLAUDE.md` and project policy).
2. `npm ci` against the committed `package-lock.json` is mandatory in CI and local setups.
3. No remote CDN scripts, fonts, or stylesheets are permitted in `src/renderer/index.html`, `src/main/mrr/settings.html`, or `website/index.html`.
4. Any future dependency exception requires multi-source provenance verification, permissive license confirmation (MIT / Apache-2.0 / BSD), and explicit maintainer approval.
