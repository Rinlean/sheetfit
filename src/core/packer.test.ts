import { describe, expect, it } from 'vitest';
import { packDocument } from './packer';
import { DEFAULT_SHEET_STYLE, type CollageDocument, type PhotoItem } from './types';

function makePhoto(id: string, overrides: Partial<PhotoItem> = {}): PhotoItem {
  return {
    id,
    source: 'local',
    filename: `${id}.jpg`,
    naturalWidth: 3000,
    naturalHeight: 2000,
    sizeMode: 'auto',
    sizeWeight: 1,
    fitMode: 'contain',
    cropPan: { x: 0, y: 0 },
    cropZoom: 1,
    rotation: 0,
    ...overrides,
  };
}

describe('packDocument', () => {
  it('returns one empty page when there are no photos', () => {
    const result = packDocument({ style: DEFAULT_SHEET_STYLE, photos: [], pageOrientations: {} });
    expect(result.pages).toHaveLength(1);
    expect(result.pages[0].placements).toHaveLength(0);
    expect(result.warnings).toHaveLength(0);
  });

  it('respects per-page orientation overrides independently', () => {
    const photos = Array.from({ length: 18 }, (_, i) => makePhoto(`p${i}`));
    const doc: CollageDocument = {
      style: { ...DEFAULT_SHEET_STYLE, paperId: '4r', marginMm: 4, gapMm: 2 },
      photos,
      pageOrientations: { 1: 'landscape' },
    };
    const result = packDocument(doc);
    expect(result.pages.length).toBeGreaterThanOrEqual(2);
    expect(result.pages[0].orientation).toBe('portrait');
    expect(result.pages[1].orientation).toBe('landscape');
    expect(result.pages[1].sheetWidthMm).toBeGreaterThan(result.pages[1].sheetHeightMm);
  });

  it('packs locked presets at exact physical mm without silently shrinking oversized ones', () => {
    const doc: CollageDocument = {
      style: { ...DEFAULT_SHEET_STYLE, paperId: '4r', marginMm: 4, gapMm: 2 },
      photos: [makePhoto('big', { sizeMode: 'preset', printPreset: '5r' })],
      pageOrientations: {},
    };
    const result = packDocument(doc);
    const placement = result.pages[0].placements[0];
    expect(placement.oversized).toBe(true);
    expect(placement.widthMm).toBeCloseTo(177.8, 1);
    expect(placement.heightMm).toBeCloseTo(127, 1);
    expect(result.warnings.some((w) => w.kind === 'oversized-preset' && w.photoId === 'big')).toBe(true);
  });

  it('places auto photos below presets only when full-width space is comfortable', () => {
    const doc: CollageDocument = {
      style: { ...DEFAULT_SHEET_STYLE, paperId: 'a4', marginMm: 8, gapMm: 4 },
      photos: [
        makePhoto('id1', { sizeMode: 'preset', printPreset: '2x2' }),
        makePhoto('auto1'),
        makePhoto('auto2'),
      ],
      pageOrientations: {},
    };
    const result = packDocument(doc);
    expect(result.pages).toHaveLength(1);
    const idPl = result.pages[0].placements.find((p) => p.photoId === 'id1')!;
    const a1Pl = result.pages[0].placements.find((p) => p.photoId === 'auto1')!;
    expect(idPl.widthMm).toBeCloseTo(50.8, 1);
    expect(idPl.heightMm).toBeCloseTo(50.8, 1);
    expect(a1Pl.yMm).toBeGreaterThan(idPl.yMm + idPl.heightMm);
  });

  it('overflows auto photos to multiple pages instead of crushing them', () => {
    const photos = Array.from({ length: 30 }, (_, i) => makePhoto(`p${i}`));
    const result = packDocument({
      style: { ...DEFAULT_SHEET_STYLE, paperId: 'a4', marginMm: 8, gapMm: 4 },
      photos,
      pageOrientations: {},
    });
    expect(result.pages.length).toBeGreaterThanOrEqual(2);
    const totalPlaced = result.pages.reduce((sum, p) => sum + p.placements.length, 0);
    expect(totalPlaced).toBe(30);
  });
});
