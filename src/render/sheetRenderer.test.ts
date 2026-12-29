import { describe, expect, it } from 'vitest';
import { computeSafePanOffset, computeStraightenScale } from './sheetRenderer';

describe('computeStraightenScale', () => {
  it('returns 1 when angle is 0', () => {
    expect(computeStraightenScale(100, 150, 0)).toBe(1);
  });

  it('scales up symmetrically for positive and negative straighten angles', () => {
    const pos = computeStraightenScale(100, 100, 10);
    const neg = computeStraightenScale(100, 100, -10);
    expect(pos).toBeCloseTo(neg, 6);
    // For a square rotated 10 deg: cos(10°) + sin(10°) ≈ 1.15845
    expect(pos).toBeCloseTo(Math.cos((10 * Math.PI) / 180) + Math.sin((10 * Math.PI) / 180), 5);
  });

  it('clamps extreme input angles to ±15 degrees', () => {
    expect(computeStraightenScale(100, 150, 45)).toBeCloseTo(
      computeStraightenScale(100, 150, 15),
      6
    );
  });
});

describe('computeSafePanOffset', () => {
  it('keeps all 4 slot corners inside the rotated image at extreme pan and ±15° tilt', () => {
    const slotW = 120;
    const slotH = 180;
    for (const deg of [-15, -7.5, 0, 7.5, 15]) {
      const baseScale = computeStraightenScale(slotW, slotH, deg);
      const drawW = slotW * baseScale * 1.3;
      const drawH = slotH * baseScale * 1.3;
      const rad = (deg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);

      for (const cropPanX of [-1, 0, 1]) {
        for (const cropPanY of [-1, 0, 1]) {
          const { panX, panY } = computeSafePanOffset(
            slotW,
            slotH,
            drawW,
            drawH,
            deg,
            cropPanX,
            cropPanY
          );
          for (const sx of [-slotW / 2, slotW / 2]) {
            for (const sy of [-slotH / 2, slotH / 2]) {
              const dx = sx - panX;
              const dy = sy - panY;
              // Transform slot corner into rotated image local space
              const localX = dx * cos + dy * sin;
              const localY = -dx * sin + dy * cos;
              expect(Math.abs(localX)).toBeLessThanOrEqual(drawW / 2 + 1e-6);
              expect(Math.abs(localY)).toBeLessThanOrEqual(drawH / 2 + 1e-6);
            }
          }
        }
      }
    }
  });
});
