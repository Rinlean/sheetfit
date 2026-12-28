import { getRotatedDimensions, mmToInches } from './paper';
import type { LayoutWarning, PageLayout, PhotoItem } from './types';

export const LOW_DPI_THRESHOLD = 150;

export function computeEffectiveDpi(photo: PhotoItem, widthMm: number, heightMm: number): number {
  const rotated = getRotatedDimensions(photo.naturalWidth, photo.naturalHeight, photo.rotation);
  const wIn = Math.max(0.01, mmToInches(widthMm));
  const hIn = Math.max(0.01, mmToInches(heightMm));

  const dpiX = rotated.width / wIn;
  const dpiY = rotated.height / hIn;
  return Math.round(photo.fitMode === 'cover' ? Math.max(dpiX, dpiY) : Math.min(dpiX, dpiY));
}

export function computeLowDpiWarnings(pages: PageLayout[], photos: PhotoItem[]): LayoutWarning[] {
  const byId = new Map(photos.map((p) => [p.id, p]));
  const warnings: LayoutWarning[] = [];

  for (const page of pages) {
    for (const placement of page.placements) {
      const photo = byId.get(placement.photoId);
      if (!photo) continue;
      const effectiveDpi = computeEffectiveDpi(photo, placement.widthMm, placement.heightMm);
      if (effectiveDpi < LOW_DPI_THRESHOLD) {
        warnings.push({
          id: `low-dpi-${photo.id}`,
          kind: 'low-dpi',
          photoId: photo.id,
          pageIndex: page.pageIndex,
          effectiveDpi,
          message: `"${photo.filename}" prints at ~${effectiveDpi} DPI (below 150 DPI recommended for sharp prints).`,
        });
      }
    }
  }
  return warnings;
}
