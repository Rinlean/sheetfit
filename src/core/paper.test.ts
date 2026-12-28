import { describe, expect, it } from 'vitest';
import {
  getRotatedAspectRatio,
  getSheetDimensionsMm,
  inchesToMm,
  mmToInches,
  mmToPx,
  resolvePresetSizeMm,
} from './paper';

describe('paper math', () => {
  it('converts mm, inches, and px at 300 DPI', () => {
    expect(mmToInches(25.4)).toBeCloseTo(1);
    expect(inchesToMm(1)).toBeCloseTo(25.4);
    expect(mmToPx(25.4, 300)).toBe(300);
    expect(mmToPx(25.4, 150)).toBe(150);
  });

  it('swaps sheet dimensions for landscape orientation', () => {
    expect(getSheetDimensionsMm({ paperId: 'a4', customWidthMm: 210, customHeightMm: 297 }, 'portrait')).toEqual({
      widthMm: 210,
      heightMm: 297,
    });
    expect(getSheetDimensionsMm({ paperId: 'a4', customWidthMm: 210, customHeightMm: 297 }, 'landscape')).toEqual({
      widthMm: 297,
      heightMm: 210,
    });
  });

  it('matches preset box orientation to photo aspect ratio without rotating image', () => {
    expect(resolvePresetSizeMm('4r', 1.5)).toEqual({ widthMm: 152.4, heightMm: 101.6 });
    expect(resolvePresetSizeMm('4r', 0.67)).toEqual({ widthMm: 101.6, heightMm: 152.4 });
    expect(resolvePresetSizeMm('2x2', 1.5)).toEqual({ widthMm: 50.8, heightMm: 50.8 });
  });

  it('swaps aspect ratio on 90 and 270 degree rotations', () => {
    expect(getRotatedAspectRatio(4000, 2000, 0)).toBeCloseTo(2);
    expect(getRotatedAspectRatio(4000, 2000, 90)).toBeCloseTo(0.5);
    expect(getRotatedAspectRatio(4000, 2000, 180)).toBeCloseTo(2);
    expect(getRotatedAspectRatio(4000, 2000, 270)).toBeCloseTo(0.5);
  });
});
