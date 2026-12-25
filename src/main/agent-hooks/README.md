# Agent Hooks

## Overview
Local, zero-dependency coding-agent hook detector and opt-in multi-agent hook installers (Claude Code, Codex, Pi Agent, Kimi Code, OpenCode). Translates local CLI hook drop files into Herdr's 1:1 state vocabulary (`working`, `needs-attention`, `done`, `idle`, `unknown`) and maps state transitions downstream to pet animations and quips without ever contacting the network or bundling Herdr.

## Interface
- `[types.ts:AgentState]`, `[types.ts:AGENT_STATES]`, `[types.ts:NormalizedAgentEvent]`, `[types.ts:AgentSessionSnapshot]`, `[types.ts:AgentDetectorSnapshot]`, `[types.ts:AgentStateTransition]`
- `[parser.ts:MAX_HOOK_PAYLOAD_BYTES]`, `[parser.ts:hashSessionId]`, `[parser.ts:mapClaudeHookEvent]`, `[parser.ts:mapAgentHookEvent]`, `[parser.ts:parseClaudeHookPayload]`, `[parser.ts:parseGenericAgentHookPayload]`, `[parser.ts:parseDropFileContent]`
- `[detector.ts:AGENT_EVENTS_DIR_NAME]`, `[detector.ts:DEFAULT_SESSION_STALE_MS]`, `[detector.ts:DEFAULT_DONE_DECAY_MS]`, `[detector.ts:DEFAULT_SWEEP_INTERVAL_MS]`, `[detector.ts:resolveAggregateState]`, `[detector.ts:AgentHookDetectorOptions]`, `[detector.ts:AgentHookDetector]`
- `[claude-hook-installer.ts:ClaudeHookInstallStatus]`, `[claude-hook-installer.ts:hookScriptPath]`, `[claude-hook-installer.ts:defaultClaudeSettingsPath]`, `[claude-hook-installer.ts:renderClaudeHookScript]`, `[claude-hook-installer.ts:getClaudeHookStatus]`, `[claude-hook-installer.ts:installClaudeHooks]`, `[claude-hook-installer.ts:uninstallClaudeHooks]`
- `[multi-agent-installer.ts:AgentHookInstallStatus]`, `[multi-agent-installer.ts:AgentInstallPathOverrides]`, `[multi-agent-installer.ts:defaultCodexConfigPath]`, `[multi-agent-installer.ts:defaultPiExtensionsDir]`, `[multi-agent-installer.ts:defaultKimiHooksConfigPath]`, `[multi-agent-installer.ts:defaultOpenCodePluginDir]`, `[multi-agent-installer.ts:agentHookScriptPath]`, `[multi-agent-installer.ts:renderCliAgentHookScript]`, `[multi-agent-installer.ts:renderPiExtensionScript]`, `[multi-agent-installer.ts:renderOpenCodePluginScript]`, `[multi-agent-installer.ts:getAgentHookStatus]`, `[multi-agent-installer.ts:getAllAgentHookStatuses]`, `[multi-agent-installer.ts:installAgentHook]`, `[multi-agent-installer.ts:uninstallAgentHook]`
- `[reaction-mapper.ts:ReactionAnimation]`, `[reaction-mapper.ts:AgentReaction]`, `[reaction-mapper.ts:mapAgentTransitionToReaction]`

## Invariants
- `[detector.ts:AgentHookDetector]` is strictly decoupled from renderer, sprite, and quip modules; downstream mapping lives exclusively in `[reaction-mapper.ts:mapAgentTransitionToReaction]`.
- Privacy allowlist: `[parser.ts:parseClaudeHookPayload]`, `[parser.ts:parseGenericAgentHookPayload]`, and generated hook scripts inspect only structural event names and immediately SHA-256 hash session IDs (`[parser.ts:hashSessionId]`); prompts, file paths, and usernames never persist to disk.
- Multi-session aggregation in `[detector.ts:resolveAggregateState]` strictly prioritizes `needs-attention` > `working` > `done` > `idle` > `unknown`, and expires stale/decayed drop files so abandoned sessions never pin state.
- Installers (`[claude-hook-installer.ts:installClaudeHooks]`, `[multi-agent-installer.ts:installAgentHook]`) are strictly opt-in, idempotent, and refuse to overwrite invalid JSON configs or foreign Codex `notify` hooks.

## Side Effects
- Reads and watches `<stateDir>/agent-events/*.json` (`[detector.ts:AgentHookDetector.start]`) and evicts expired drop files on disk.
- When explicitly invoked by the user, writes helper hook/plugin scripts under `<stateDir>/hooks/` or agent extension directories and atomically updates `~/.claude/settings.json`, `${CODEX_HOME:-~/.codex}/config.toml`, `${KIMI_DATA_DIR:-~/.kimi}/hooks.json`, Pi extensions, or OpenCode plugins.
- Zero runtime network calls.

## Verification
- Run: `npm test -- src/main/agent-hooks/`
