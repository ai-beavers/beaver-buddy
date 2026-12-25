# Agent Hook Detection — Architecture & Findings (M3/P1 WAVE-2)

> Implements the 2026-08-22 owner decision: Beaver Buddy ships its **own**
> local hook-based detector reusing Herdr's state vocabulary (`working`,
> `needs-attention`, `done`, `idle`, `unknown`), with **zero** Herdr
> dependency, **zero** new npm dependencies, and **zero** runtime network calls.

## 1. Mechanism & Cross-Platform Transport (Windows + macOS)

Instead of a Unix-only domain socket or a background daemon, Beaver Buddy uses
an atomic local **file-drop directory** inside its single state directory
(`<userData>/agent-events/`):

- Works identically on Windows 10/11 (NTFS) and macOS 14+ (APFS) without
  elevated privileges, firewall prompts, or named-pipe/socket lifecycle bugs.
- Each hook invocation runs a tiny zero-dependency Node script
  (`<userData>/hooks/beaver-claude-hook.mjs`) that reads stdin JSON (bounded at
  64 KB with an allowlisted scalar-prefix fallback for larger tool payloads),
  extracts ONLY `hook_event_name` and `SHA-256(session_id)`, and atomically
  writes `<userData>/agent-events/<agent>-<sessionHash>.json` (strict 4 KB
  drop-file cap) via `writeFileSync(tmp)` followed by `renameSync(tmp, target)`.
- `AgentHookDetector` (`src/main/agent-hooks/detector.ts`) watches the directory
  with `fs.watch` (debounced 50 ms) plus a coalesced `unref()` periodic sweep
  every 3 seconds to expire stale or decayed sessions even if a terminal closes
  abruptly without firing `SessionEnd`.

## 2. Claude Code Event → State Mapping

| Claude Code Hook Event | Normalized State | Notes |
|---|---|---|
| `UserPromptSubmit` | `working` | User submitted a turn; agent starts work |
| `PreToolUse` / `PostToolUse` | `working` | Active tool execution |
| `Notification` | `needs-attention` | Collapsed per owner decision; prompt never read |
| `PermissionRequest` | `needs-attention` | Tool approval prompt |
| `Elicitation` | `needs-attention` | Agent question / decision prompt |
| `Stop` / `SubagentStop` | `done` | Turn finished; decays to `idle` after 15 s |
| `SessionStart` / `SessionEnd` | `idle` | Session boundary |
| Any unrecognized event | `unknown` | Never crashes or misclassifies |

### Multi-Session Priority

When multiple coding-agent terminals run concurrently, each session writes its
own `<agent>-<sessionHash>.json`. `resolveAggregateState()` resolves concurrent
sessions by strict priority:

`needs-attention` (4) > `working` (3) > `done` (2) > `idle` (1) > `unknown` (0)

Stale sessions expire after 10 minutes (`DEFAULT_SESSION_STALE_MS`) so crashed
terminals never pin the beaver in `working` forever.

## 3. Privacy & Security Allowlist

- **Strict allowlist:** `parseClaudeHookPayload()` and `beaver-claude-hook.mjs`
  inspect ONLY `hook_event_name` and `session_id`.
- **Session hashing:** `session_id` is immediately hashed with SHA-256 and
  truncated to 16 hex characters before writing to disk. Raw UUIDs, paths,
  prompts, tool inputs, usernames, and tokens are discarded in memory and never
  logged, persisted, or sent to the renderer.
- **Opt-in installation:** `~/.claude/settings.json` is never modified unless
  the user explicitly enables Claude Code Live Hooks in Settings. Installation
  is idempotent and preserves all existing user settings and third-party hooks;
  uninstall removes only entries tagged with `beaver-claude-hook.mjs`.
- **Graceful no-op:** When hooks are not installed or no agent is running,
  `AgentHookDetector` stays `idle` with near-zero CPU overhead.

## 4. Decoupled Downstream Reactions

`AgentHookDetector` knows nothing about sprites, animations, or quips.
`src/main/agent-hooks/reaction-mapper.ts` maps normalized state transitions
downstream:

- `working` → `work` (typing animation) + `agentWorking` quip
- `needs-attention` → `wave` animation + `agentNeedsAttention` quip
- `done` → `stretch` animation + `agentDone` quip
- `idle` / `unknown` → no reaction

## 5. WAVE-3 Readiness (Codex, Pi Agent, Kimi Code, OpenCode)

WAVE-3 is unblocked and requires **no architectural changes**:
`parseDropFileContent()` already accepts all canonical `UsageSourceId` values
(`claude`, `codex`, `pi`, `kimi`, `opencode`). Each additional coding agent only
needs an installer/adapter writing the same `{ v: 1, agent, sessionId, state, timestampMs }`
schema into `<userData>/agent-events/`.
