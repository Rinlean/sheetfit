export type Orientation = 'portrait' | 'landscape';
export type FitMode = 'contain' | 'cover';
export type CutMarkMode = 'off' | 'ticks' | 'dashed';
export type CaptionMode = 'off' | 'filename' | 'date' | 'both';
export type Rotation = 0 | 90 | 180 | 270;
export type DpiOption = 150 | 300;
export type Unit = 'mm' | 'in';

export type PaperPresetId =
  | 'a4'
  | 'a3'
  | 'a5'
  | 'letter'
  | 'legal'
  | '4r'
  | '5r'
  | '6r'
  | '8r';

export type PrintPresetId =
  | '1x1'
  | '2x2'
  | 'passport'
  | 'wallet'
  | '3r'
  | '4r'
  | '5r';

export interface PaperPreset {
  id: PaperPresetId;
  label: string;
  group: 'ISO' | 'US' | 'Photo';
  widthMm: number;
  heightMm: number;
}

export interface PrintPreset {
  id: PrintPresetId;
  label: string;
  shortLabel: string;
  widthMm: number;
  heightMm: number;
}

export interface PhotoItem {
  id: string;
  /** Shared key into IndexedDB / memory blob caches for duplicated photos. Defaults to `id`. */
  blobKey?: string;
  source: 'local' | 'immich';
  immichAssetId?: string;
  filename: string;
  capturedAt?: string;
  naturalWidth: number;
  naturalHeight: number;
  sizeMode: 'auto' | 'preset';
  sizeWeight: number;
  printPreset?: PrintPresetId;
  fitMode: FitMode;
  cropPan: { x: number; y: number };
  cropZoom: number;
  rotation: Rotation;
  /** Optional fine straighten angle in degrees (-15 to +15). */
  straightenDeg?: number;
  /** Mirror horizontally in slot space. */
  flipH?: boolean;
  /** Mirror vertically in slot space. */
  flipV?: boolean;
  caption?: string;
}

export interface SheetStyle {
  paperId: PaperPresetId | 'custom';
  customWidthMm: number;
  customHeightMm: number;
  defaultOrientation: Orientation;
  dpi: DpiOption;
  marginMm: number;
  gapMm: number;
  backgroundColor: string;
  cornerRadiusMm: number;
  borderWidthMm: number;
  borderColor: string;
  cutMarks: CutMarkMode;
  captions: CaptionMode;
}

export interface CollageDocument {
  style: SheetStyle;
  photos: PhotoItem[];
  pageOrientations: Record<number, Orientation>;
}

export interface Placement {
  photoId: string;
  pageIndex: number;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  isPreset: boolean;
  oversized: boolean;
}

export interface PageLayout {
  pageIndex: number;
  orientation: Orientation;
  sheetWidthMm: number;
  sheetHeightMm: number;
  marginMm: number;
  placements: Placement[];
}

export type WarningKind = 'oversized-preset' | 'low-dpi';

export interface LayoutWarning {
  id: string;
  kind: WarningKind;
  photoId: string;
  pageIndex: number;
  message: string;
  canRotateToFit?: boolean;
  effectiveDpi?: number;
}

export interface PackResult {
  pages: PageLayout[];
  warnings: LayoutWarning[];
}

export const DEFAULT_SHEET_STYLE: SheetStyle = {
  paperId: 'a4',
  customWidthMm: 210,
  customHeightMm: 297,
  defaultOrientation: 'portrait',
  dpi: 300,
  marginMm: 8,
  gapMm: 4,
  backgroundColor: '#FFFFFF',
  cornerRadiusMm: 0,
  borderWidthMm: 0,
  borderColor: '#DDD7C9',
  cutMarks: 'off',
  captions: 'off',
};

export const INITIAL_DOCUMENT: CollageDocument = {
  style: DEFAULT_SHEET_STYLE,
  photos: [],
  pageOrientations: {},
};
