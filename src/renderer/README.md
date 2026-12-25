# Sandboxed Canvas2D Renderer

## Overview
Plain-Canvas2D desktop pet renderer loaded as native ES modules (`index.html` + `renderer.ts`) with zero bundlers and zero third-party UI/sprite libraries. Drives roaming physics, 5-stage sprite sheet rendering, parachute grab/glide, hatch/evolution sequences, idle/adult activity routines, toilet gag, growing tree prop, speech bubbles, secret Easter eggs, and HiDPI DPR scaling with sprite-sized dirty rects.

## Interface
- `[renderer.ts:PlayableAnimation]`, `[renderer.ts:DirtyRect]`, `[renderer.ts:bubbleDirtyRect]`, `[renderer.ts:bounds]`, `[renderer.ts:setStage]`, `[renderer.ts:celebrate]`
- `[pet-config.ts]` — Domain tuning constants (`SPRITE_FPS`, `BEAVER_TILE_PX`, `PET_SCALE`, `LODGE_SCALE`, walk/climb/glide/hatch/evolution/bubble/activity/tree/Easter-egg timing and thresholds)
- `[sprites.ts:Stage]`, `[sprites.ts:SheetRow]`, `[sprites.ts:SheetMeta]`, `[sprites.ts:Sheet]`, `[sprites.ts:loadSheet]`, `[sprites.ts:loadLodgeSheet]`, `[sprites.ts:loadTreeSheet]`, `[sprites.ts:FrameRect]`, `[sprites.ts:frameRect]`, `[sprites.ts:DrawOptions]`, `[sprites.ts:drawFrame]`
- `[stage-capabilities.ts:StageCapabilities]`, `[stage-capabilities.ts:capabilities]`
- `[roam.ts:Bounds]`, `[roam.ts:AnimName]`, `[roam.ts:Facing]`, `[roam.ts:Rng]`, `[roam.ts:RoamState]`, `[roam.ts:RoamInput]`, `[roam.ts:defaultRoamInput]`, `[roam.ts:createSeededRng]`, `[roam.ts:enterWorking]`, `[roam.ts:forceWorking]`, `[roam.ts:enterActivity]`, `[roam.ts:forceActivity]`, `[roam.ts:enterToiletRoutine]`, `[roam.ts:forceToiletRoutine]`, `[roam.ts:clampRoamStateToBounds]`, `[roam.ts:createRoamState]`, `[roam.ts:tick]`
- `[activity-routine.ts:ActivityKind]`, `[activity-routine.ts:ActivityAnim]`, `[activity-routine.ts:ACTIVITY_KINDS]`, `[activity-routine.ts:BASIC_ACTIVITY_KINDS]`, `[activity-routine.ts:isBasicActivity]`, `[activity-routine.ts:ActivityRoutineState]`, `[activity-routine.ts:requiredRowsForActivity]`, `[activity-routine.ts:startActivityRoutine]`, `[activity-routine.ts:currentActivityStep]`, `[activity-routine.ts:activityRoutineAnim]`, `[activity-routine.ts:tickActivityRoutine]`, `[activity-routine.ts:activityRoutineFrameIndex]`
- `[toilet-routine.ts:ToiletRoutineStep]`, `[toilet-routine.ts:ToiletRoutineState]`, `[toilet-routine.ts:ToiletRoutineAnim]`, `[toilet-routine.ts:startToiletRoutine]`, `[toilet-routine.ts:tickToiletRoutine]`, `[toilet-routine.ts:toiletRoutineAnim]`, `[toilet-routine.ts:toiletRoutineFrameIndex]`
- `[tree-prop.ts:TreeStage]`, `[tree-prop.ts:TreePropState]`, `[tree-prop.ts:createTreePropState]`, `[tree-prop.ts:waterTree]`, `[tree-prop.ts:clampTreePropToBounds]`, `[tree-prop.ts:tickTreeProp]`
- `[easter-eggs.ts:TimeOfDayPeriod]`, `[easter-eggs.ts:StageOverlayAnchors]`, `[easter-eggs.ts:stageOverlayAnchors]`, `[easter-eggs.ts:EasterEggState]`, `[easter-eggs.ts:createEasterEggState]`, `[easter-eggs.ts:recordGrabEvent]`, `[easter-eggs.ts:recordClickEvent]`, `[easter-eggs.ts:setAgentAttention]`, `[easter-eggs.ts:togglePartyModeOverride]`, `[easter-eggs.ts:toggleSleepDeprivedOverride]`, `[easter-eggs.ts:tickEasterEggs]`, `[easter-eggs.ts:isAngry]`, `[easter-eggs.ts:angryShakeOffset]`, `[easter-eggs.ts:isNightOwlHour]`, `[easter-eggs.ts:isSleepDeprived]`, `[easter-eggs.ts:isBuildFriday]`, `[easter-eggs.ts:isBuildFridayCelebration]`, `[easter-eggs.ts:timeOfDayPeriod]`, `[easter-eggs.ts:activityPoolForTime]`, `[easter-eggs.ts:drawAngryOverlay]`, `[easter-eggs.ts:drawSleepZzzOverlay]`, `[easter-eggs.ts:drawSleepDeprivedOverlay]`, `[easter-eggs.ts:drawReadingOverlay]`, `[easter-eggs.ts:drawBuildFridayOverlay]`, `[easter-eggs.ts:drawAttentionSignOverlay]`
- `[input-capture.ts:CaptureMode]`, `[input-capture.ts:InputQueue]`, `[input-capture.ts:createInputQueue]`, `[input-capture.ts:updateCursor]`, `[input-capture.ts:recordClickOnPet]`, `[input-capture.ts:recordDoubleClick]`, `[input-capture.ts:consumeInput]`, `[input-capture.ts:isPointOverPet]`, `[input-capture.ts:stageHasInteraction]`, `[input-capture.ts:determineCaptureMode]`
- `[bubble.ts:BubbleBounds]`, `[bubble.ts:BubbleLayout]`, `[bubble.ts:wrapText]`, `[bubble.ts:layoutBubble]`, `[bubble.ts:drawBubble]`
- `[evolution.ts:EvolutionPhase]`, `[evolution.ts:EvolutionState]`, `[evolution.ts:PetChangedPayload]`, `[evolution.ts:startEvolution]`, `[evolution.ts:tickEvolution]`, `[evolution.ts:shakeOffset]`, `[evolution.ts:isFlashVisible]`
- `[hatch.ts:HatchPhase]`, `[hatch.ts:Spark]`, `[hatch.ts:HatchState]`, `[hatch.ts:startHatch]`, `[hatch.ts:shakeJitterPx]`, `[hatch.ts:tickHatch]`, `[hatch.ts:hatchShakeOffset]`, `[hatch.ts:SparkOffset]`, `[hatch.ts:sparkOffsets]`
- `[canvas-dpr.ts:DprConfig]`, `[canvas-dpr.ts:computeCanvasSize]`, `[canvas-dpr.ts:applyDpr]`

## Invariants
- Two independent clocks: movement advances on clamped real rAF `dt` (`[pet-config.ts:MAX_DT_S]`) while sprite frame indices advance strictly on `[pet-config.ts:SPRITE_FPS]` (8 fps); rendering skips work completely when `document.hidden` is true.
- Nearest-neighbor pixel discipline: `[canvas-dpr.ts:applyDpr]` keeps `imageSmoothingEnabled = false` and maps logical bounds onto physical backing pixels by `devicePixelRatio`; `[sprites.ts:drawFrame]` bottom-anchors variable-height rows (`128px`) to the base `96px` ground line.
- No Node, Electron, or `pixi.js` imports are allowed under `src/renderer/` (ESLint `no-restricted-imports` + strict sandbox). All IPC flows through `window.beaverBuddy`.
- Stage gating flows exclusively through `[stage-capabilities.ts:capabilities]` and runtime sheet-row presence checks rather than hardcoded stage checks.

## Side Effects
- Mutates the `#stage` `<canvas>` DOM element via `CanvasRenderingContext2D`, fetches local `assets/sprites/*.{png,json}` relative to `index.html`, registers pointer/resize listeners, and sends narrow capture-mode and `'angry'` Easter-egg signals to main via `window.beaverBuddy`.

## Verification
- Run: `npm test -- src/renderer/`
