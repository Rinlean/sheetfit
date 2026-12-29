import { describe, expect, it } from 'vitest';
import {
  computeFillSheetAddCount,
  createPhotoDuplicates,
  estimatePresetCopiesPerSheet,
  getPhotoBlobKey,
} from './duplicate';
import { DEFAULT_SHEET_STYLE, type PhotoItem } from './types';

function makePhoto(overrides: Partial<PhotoItem> = {}): PhotoItem {
  return {
    id: 'local-1',
    source: 'local',
    filename: 'id-photo.jpg',
    naturalWidth: 1200,
    naturalHeight: 1200,
    sizeMode: 'preset',
    sizeWeight: 1,
    printPreset: '2x2',
    fitMode: 'cover',
    cropPan: { x: 0.1, y: -0.2 },
    cropZoom: 1.2,
    rotation: 0,
    ...overrides,
  };
}

describe('duplicate helpers', () => {
  it('shares the source blobKey across chained duplicates', () => {
    const original = makePhoto({ id: 'local-orig' });
    let seq = 0;
    const [firstCopy] = createPhotoDuplicates(original, 1, () => `copy-${++seq}`);
    const [secondCopy] = createPhotoDuplicates(firstCopy, 1, () => `copy-${++seq}`);

    expect(getPhotoBlobKey(original)).toBe('local-orig');
    expect(getPhotoBlobKey(firstCopy)).toBe('local-orig');
    expect(getPhotoBlobKey(secondCopy)).toBe('local-orig');
    expect(firstCopy.id).toBe('copy-1');
    expect(secondCopy.id).toBe('copy-2');
    // cropPan is cloned, not shared by reference
    expect(firstCopy.cropPan).toEqual({ x: 0.1, y: -0.2 });
    expect(firstCopy.cropPan).not.toBe(original.cropPan);
  });

  it('estimates exact preset copies per sheet for 2x2 and passport on A4', () => {
    // A4 portrait: 210x297mm, margin 8mm -> 194x281mm, gap 4mm
    // 2x2 in (50.8mm): floor(198/54.8)=3 cols, floor(285/54.8)=5 rows => 15 copies
    const id2x2 = makePhoto({ printPreset: '2x2' });
    expect(estimatePresetCopiesPerSheet(id2x2, DEFAULT_SHEET_STYLE)).toBe(15);

    // Passport (35x45mm): floor(198/39)=5 cols, floor(285/49)=5 rows => 25 copies
    const passport = makePhoto({ printPreset: 'passport', naturalWidth: 900, naturalHeight: 1200 });
    expect(estimatePresetCopiesPerSheet(passport, DEFAULT_SHEET_STYLE)).toBe(25);
  });

  it('returns 0 for auto-fit or oversized presets', () => {
    const autoPhoto = makePhoto({ sizeMode: 'auto', printPreset: undefined });
    expect(estimatePresetCopiesPerSheet(autoPhoto, DEFAULT_SHEET_STYLE)).toBe(0);

    // 5R (127x177.8mm) on 4R paper (101.6x152.4mm) does not fit
    const oversized = makePhoto({ printPreset: '5r' });
    expect(
      estimatePresetCopiesPerSheet(oversized, { ...DEFAULT_SHEET_STYLE, paperId: '4r' })
    ).toBe(0);
  });

  it('computes remaining copies needed to fill the current sheet', () => {
    const photo = makePhoto({ id: 'p1', printPreset: '2x2' });
    const first = computeFillSheetAddCount(photo, [photo], DEFAULT_SHEET_STYLE);
    expect(first).toEqual({ totalPerSheet: 15, addCount: 14 });

    // If 5 copies already exist, add 10 more to reach 15
    const copies = [photo, ...createPhotoDuplicates(photo, 4, () => `c-${Math.random()}`)];
    const partial = computeFillSheetAddCount(photo, copies, DEFAULT_SHEET_STYLE);
    expect(partial).toEqual({ totalPerSheet: 15, addCount: 10 });

    // If already full (15 copies), add another full sheet (15)
    const full = [photo, ...createPhotoDuplicates(photo, 14, () => `c-${Math.random()}`)];
    const nextSheet = computeFillSheetAddCount(photo, full, DEFAULT_SHEET_STYLE);
    expect(nextSheet).toEqual({ totalPerSheet: 15, addCount: 15 });
  });
});
