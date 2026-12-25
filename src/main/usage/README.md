# Local Usage Log Parsers & Daily Store

## Overview
Read-only, enumerated local usage-log discovery and streaming parsers for five coding-agent harnesses (Claude Code, Codex, Pi Agent, Kimi Code, OpenCode), plus aggregation and durable daily per-model token storage. Extracts only derived input/output token counts (cache tokens strictly excluded) to feed the XP engine.

## Interface
- `[sources.ts:USAGE_SOURCE_IDS]`, `[sources.ts:UsageSourceId]`, `[sources.ts:USAGE_SOURCE_LABELS]`, `[sources.ts:emptyEnabledSources]`
- `[config.ts:MAX_LINE_BYTES]`, `[config.ts:USAGE_REFRESH_MS]`, `[config.ts:CODEX_REPLAY_SNIFF_BYTES]`
- `[paths.ts:Platform]`, `[paths.ts:DiscoveredPaths]`, `[paths.ts:PathEnv]`, `[paths.ts:discoverPaths]`
- `[read-lines.ts:readBoundedLines]`, `[read-lines.ts:readPrefix]`
- `[claude-parser.ts:parseClaudeFile]`
- `[codex-parser.ts:parseCodexFile]`, `[codex-parser.ts:dedupeCodexEntries]`
- `[generic-parser.ts:parseGenericUsageFile]`
- `[totals.ts:UsageEntry]`, `[totals.ts:ModelTotals]`, `[totals.ts:Totals]`, `[totals.ts:UsageTotals]`, `[totals.ts:localDateKey]`, `[totals.ts:todayTotalTokens]`, `[totals.ts:aggregate]`
- `[daily-store.ts:DailyUsageStore]`, `[daily-store.ts:emptyDailyUsageStore]`, `[daily-store.ts:loadDailyUsageStore]`, `[daily-store.ts:mergeTotalsIntoDailyStore]`, `[daily-store.ts:saveDailyUsageStore]`
- `[tracker.ts:EnabledSources]`, `[tracker.ts:SourceUsageSnapshot]`, `[tracker.ts:UsageSourcesSnapshot]`, `[tracker.ts:UsageTracker]`

## Invariants
- Read-only and enumerated: `[paths.ts:discoverPaths]` scans only documented local session paths for the 5 supported harnesses (respecting `CLAUDE_CONFIG_DIR`, `CODEX_HOME`, `PI_AGENT_DIR`, `KIMI_DATA_DIR`, `OPENCODE_DATA_DIR` overrides) and never modifies any agent log file.
- Bounded parsing: `[read-lines.ts:readBoundedLines]` caps per-line memory at `[config.ts:MAX_LINE_BYTES]`, treats malformed JSON as non-fatal, and discards all prompt/response/path strings immediately.
- Cache tokens are excluded from XP-eligible totals; `[daily-store.ts:mergeTotalsIntoDailyStore]` preserves historical daily maximums across log rotations.
- All usage sources default to opt-in disabled (`[sources.ts:emptyEnabledSources]`).

## Side Effects
- Reads local session log files from configured user home directories (`[tracker.ts:UsageTracker.refresh]`).
- Runs a periodic refresh timer (`[config.ts:USAGE_REFRESH_MS]`) inside `[tracker.ts:UsageTracker.start]`.
- Reads and atomically writes `<stateDir>/daily-usage-history.json` via `[daily-store.ts:loadDailyUsageStore]` / `[daily-store.ts:saveDailyUsageStore]`.

## Verification
- Run: `npm test -- src/main/usage/`
