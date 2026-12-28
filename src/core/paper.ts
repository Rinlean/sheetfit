import type { Orientation, PaperPreset, PaperPresetId, PrintPreset, PrintPresetId, Rotation, SheetStyle } from './types';

export const MM_PER_INCH = 25.4;

export const PAPER_PRESETS: Record<PaperPresetId, PaperPreset> = {
  a4: { id: 'a4', label: 'A4 (210 × 297 mm)', group: 'ISO', widthMm: 210, heightMm: 297 },
  a3: { id: 'a3', label: 'A3 (297 × 420 mm)', group: 'ISO', widthMm: 297, heightMm: 420 },
  a5: { id: 'a5', label: 'A5 (148 × 210 mm)', group: 'ISO', widthMm: 148, heightMm: 210 },
  letter: { id: 'letter', label: 'Letter (8.5 × 11 in)', group: 'US', widthMm: 215.9, heightMm: 279.4 },
  legal: { id: 'legal', label: 'Legal (8.5 × 14 in)', group: 'US', widthMm: 215.9, heightMm: 355.6 },
  '4r': { id: '4r', label: '4R (4 × 6 in)', group: 'Photo', widthMm: 101.6, heightMm: 152.4 },
  '5r': { id: '5r', label: '5R (5 × 7 in)', group: 'Photo', widthMm: 127, heightMm: 177.8 },
  '6r': { id: '6r', label: '6R (6 × 8 in)', group: 'Photo', widthMm: 152.4, heightMm: 203.2 },
  '8r': { id: '8r', label: '8R (8 × 10 in)', group: 'Photo', widthMm: 203.2, heightMm: 254 },
};

export const PAPER_PRESET_LIST: PaperPreset[] = Object.values(PAPER_PRESETS);

export const PRINT_PRESETS: Record<PrintPresetId, PrintPreset> = {
  '1x1': { id: '1x1', label: '1 × 1 in ID (25.4 mm)', shortLabel: '1×1 in', widthMm: 25.4, heightMm: 25.4 },
  '2x2': { id: '2x2', label: '2 × 2 in ID (50.8 mm)', shortLabel: '2×2 in', widthMm: 50.8, heightMm: 50.8 },
  passport: { id: 'passport', label: 'Passport (35 × 45 mm)', shortLabel: 'Passport', widthMm: 35, heightMm: 45 },
  wallet: { id: 'wallet', label: 'Wallet (63.5 × 88.9 mm)', shortLabel: 'Wallet', widthMm: 63.5, heightMm: 88.9 },
  '3r': { id: '3r', label: '3R (89 × 127 mm)', shortLabel: '3R', widthMm: 89, heightMm: 127 },
  '4r': { id: '4r', label: '4R (101.6 × 152.4 mm)', shortLabel: '4R', widthMm: 101.6, heightMm: 152.4 },
  '5r': { id: '5r', label: '5R (127 × 177.8 mm)', shortLabel: '5R', widthMm: 127, heightMm: 177.8 },
};

export const PRINT_PRESET_LIST: PrintPreset[] = Object.values(PRINT_PRESETS);

export function mmToInches(mm: number): number {
  return mm / MM_PER_INCH;
}

export function inchesToMm(inches: number): number {
  return inches * MM_PER_INCH;
}

export function mmToPx(mm: number, dpi: number): number {
  return Math.round((mm / MM_PER_INCH) * dpi);
}

export function pxToMm(px: number, dpi: number): number {
  return (px / dpi) * MM_PER_INCH;
}

export function getSheetDimensionsMm(style: Pick<SheetStyle, 'paperId' | 'customWidthMm' | 'customHeightMm'>, orientation: Orientation): { widthMm: number; heightMm: number } {
  const base =
    style.paperId === 'custom'
      ? { widthMm: Math.max(20, style.customWidthMm), heightMm: Math.max(20, style.customHeightMm) }
      : PAPER_PRESETS[style.paperId];

  const shortSide = Math.min(base.widthMm, base.heightMm);
  const longSide = Math.max(base.widthMm, base.heightMm);

  return orientation === 'landscape'
    ? { widthMm: longSide, heightMm: shortSide }
    : { widthMm: shortSide, heightMm: longSide };
}

export function getRotatedDimensions(width: number, height: number, rotation: Rotation): { width: number; height: number } {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  return rotation === 90 || rotation === 270
    ? { width: safeH, height: safeW }
    : { width: safeW, height: safeH };
}

export function getRotatedAspectRatio(width: number, height: number, rotation: Rotation): number {
  const rotated = getRotatedDimensions(width, height, rotation);
  return rotated.width / rotated.height;
}

/**
 * Matches a locked print preset box orientation to the photo's rotated aspect ratio
 * (e.g. a landscape photo locked to 4R gets 152.4 × 101.6 mm instead of 101.6 × 152.4 mm).
 * Never rotates image pixels.
 */
export function resolvePresetSizeMm(presetId: PrintPresetId, rotatedAspectRatio: number): { widthMm: number; heightMm: number } {
  const preset = PRINT_PRESETS[presetId];
  const shortSide = Math.min(preset.widthMm, preset.heightMm);
  const longSide = Math.max(preset.widthMm, preset.heightMm);

  if (shortSide === longSide) {
    return { widthMm: shortSide, heightMm: longSide };
  }
  return rotatedAspectRatio > 1.02
    ? { widthMm: longSide, heightMm: shortSide }
    : { widthMm: shortSide, heightMm: longSide };
}

export function formatMm(mm: number): string {
  const rounded = Math.round(mm * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(1);
}

export function getPaperShortName(paperId: PaperPresetId | 'custom'): string {
  if (paperId === 'custom') return 'CUSTOM';
  return paperId.toUpperCase();
}
