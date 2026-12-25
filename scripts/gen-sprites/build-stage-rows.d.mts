export interface StageRowConfig {
  readonly name: string;
  readonly includeType: boolean;
  readonly canopyAccent: readonly [number, number, number];
  readonly eyeBandY: readonly [number, number];
  readonly eyeBandX: readonly [number, number];
}

export interface ExpandedSheetMeta {
  readonly tile: number;
  readonly fps: number;
  readonly sheetWidth: number;
  readonly sheetHeight: number;
  readonly rows: readonly {
    readonly name: string;
    readonly frames: number;
    readonly height?: number;
  }[];
}

export declare const STAGE_ROW_CONFIGS: readonly StageRowConfig[];

export declare function buildExpandedStageSheet(
  repoRoot: string,
  config: StageRowConfig,
): { readonly png: Buffer; readonly meta: ExpandedSheetMeta };
