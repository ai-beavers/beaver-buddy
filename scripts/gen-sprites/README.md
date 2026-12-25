# Sprite & Icon Generation Pipeline (`scripts/gen-sprites`)

## Overview
Pure-Node, zero-external-image-dependency sprite sheet, turnaround, multi-stage animation, contact-sheet, and multi-resolution app/tray icon build pipeline. Implements hand-rolled PNG encoding/decoding (`node:zlib` + CRC32), Windows `.ico` encoding, chroma-keying, area-average downscaling, and byte-preserving row bakers for all 5 beaver life stages and the hatch lodge.

## Interface
- `[png.ts:IndexedImage]`, `[png.ts:encodeIndexedPng]`, `[png.ts:RgbaImage]`, `[png.ts:encodeRgbaPng]`
- `[palette.ts:PaletteChar]`, `[palette.ts:PALETTE]`, `[palette.ts:TRANSPARENT]`, `[palette.ts:PaletteTable]`, `[palette.ts:buildPaletteTable]`
- `[sheet.ts:Frame]`, `[sheet.ts:SheetMeta]`, `[sheet.ts:validateFrame]`, `[sheet.ts:buildSheet]`
- `[ico.ts:IcoImage]`, `[ico.ts:encodeIco]`
- `[font.ts:GLYPH_H]`, `[font.ts:drawText]`, `[font.ts:textWidth]`
- `[contact-sheet.ts:buildContactSheet]`
- `[build.ts]` — CLI entrypoint generating `assets/sprites/lodge.{png,json}` from pixel maps.
- `[build-icons.ts:ICON_SIZES]`, `[build-icons.ts:TRAY_SIZE]`, `[build-icons.ts:extractTile]`, `[build-icons.ts:resizeNearest]`, `[build-icons.ts:buildIcons]`
- `[build-adult-placeholder.ts:SheetMetaJson]`, `[build-adult-placeholder.ts:buildAdultPlaceholder]`, `[build-adult-placeholder.ts:assertSafeToOverwrite]`
- `[build-stage-rows.mjs:STAGE_ROW_CONFIGS]`, `[build-stage-rows.mjs:buildExpandedStageSheet]`
- `[ingest-images.mjs:TILE]`, `[ingest-images.mjs:FPS]`, `[ingest-images.mjs:decodePng]`, `[ingest-images.mjs:removeBackground]`, `[ingest-images.mjs:chromaKeyGreen]`, `[ingest-images.mjs:extractGridCell]`, `[ingest-images.mjs:cropToBbox]`, `[ingest-images.mjs:resizeAreaAverage]`, `[ingest-images.mjs:placeOnTile]`, `[ingest-images.mjs:computeStageScale]`, `[ingest-images.mjs:spliceRow]`, `[ingest-images.mjs:STAGE_SPECS]`, `[ingest-images.mjs:ingestStage]`
- `[ingest-animation-frames.mjs:BABY]`, `[ingest-animation-frames.mjs:ADULT]`, `[ingest-animation-frames.mjs:buildStageSheet]`, `[ingest-animation-frames.mjs:buildBabySheet]`, `[ingest-animation-frames.mjs:buildAdultRowSheet]`, and per-row adult configs/builders (`ADULT_WATERING`, `ADULT_DRINK`, `ADULT_SLEEP`, `ADULT_STRETCH`, `ADULT_SPEAK`, `ADULT_THROW_STICK`, `ADULT_COLLECT_STICKS`, `ADULT_EXERCISE`, `ADULT_BRAINROT`, `ADULT_WAVE`, `ADULT_FLUSH`, `ADULT_TOILET`, `ADULT_TOILET_READ`, `ADULT_SHAKE_DRY`)
- `[ingest-typing.mjs:buildAdultTypeSheet]`
- `[ingest-turnaround.mjs:buildTurnaround]`
- `[ingest-video-frames.mjs:CANVAS]`, `[ingest-video-frames.mjs:SPRITE_SCALE]`, `[ingest-video-frames.mjs:OFFSET]`, `[ingest-video-frames.mjs:sampleArtGrid]`, `[ingest-video-frames.mjs:paletteOf]`, `[ingest-video-frames.mjs:snapToPalette]`, `[ingest-video-frames.mjs:outlineColorOf]`, `[ingest-video-frames.mjs:normalizeOutline]`, `[ingest-video-frames.mjs:groundTile]`, `[ingest-video-frames.mjs:dropGreenFringe]`, `[ingest-video-frames.mjs:buildVideoRowSheet]`
- Subdirectories:
  - [Pixel Maps](./pixel-maps/README.md) — Indexed-palette character grids for the lodge sprite sheet.

## Invariants
- Deterministic output: re-running any baker on identical inputs produces byte-identical PNG and JSON output (verified by `build-stage-rows.test.ts`, `build-icons.test.ts`, `ingest-animation-frames.test.ts`, and `ingest-turnaround.test.ts`).
- Byte-preserving appends: `[build-stage-rows.mjs:buildExpandedStageSheet]` and adult row builders preserve committed `idle`/`walk` rows byte-for-byte; `[build-adult-placeholder.ts:assertSafeToOverwrite]` refuses to clobber multi-row adult sheets.
- Grounding & hard alpha: every generated sprite frame contains non-empty opaque pixels and each animation row touches the tile bottom line.

## Side Effects
- Reads source art from `assets/sprites/` or gitignored `assets-src/` and writes compiled PNG/JSON sheets and `.ico` icon files into `assets/` and `assets/sprites/`.

## Verification
- Run: `npm test -- scripts/gen-sprites/`
