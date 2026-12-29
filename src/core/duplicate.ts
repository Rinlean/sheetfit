import {
  getRotatedAspectRatio,
  getSheetDimensionsMm,
  resolvePresetSizeMm,
} from './paper';
import type { Orientation, PhotoItem, SheetStyle } from './types';

export const MAX_DUPLICATE_BATCH = 100;

/**
 * Returns the shared binary blob cache key for a photo.
 * Existing drafts without `blobKey` fall back to `photo.id`.
 */
export function getPhotoBlobKey(photo: Pick<PhotoItem, 'id' | 'blobKey'>): string {
  return photo.blobKey ?? photo.id;
}

/**
 * Estimates how many copies of a preset-sized photo fit on a single sheet
 * using the same printable-box margin clamp as the packer.
 * Returns 0 if the photo is not using a print preset or does not fit at all.
 */
export function estimatePresetCopiesPerSheet(
  photo: Pick<PhotoItem, 'sizeMode' | 'printPreset' | 'naturalWidth' | 'naturalHeight' | 'rotation'>,
  style: SheetStyle,
  orientation?: Orientation
): number {
  if (photo.sizeMode !== 'preset' || !photo.printPreset) return 0;

  const { widthMm, heightMm } = getSheetDimensionsMm(
    style,
    orientation ?? style.defaultOrientation
  );
  const maxMargin = Math.min(widthMm, heightMm) * 0.35;
  const marginMm = Math.min(Math.max(0, style.marginMm), maxMargin);
  const printW = Math.max(10, widthMm - marginMm * 2);
  const printH = Math.max(10, heightMm - marginMm * 2);
  const gap = Math.max(0, style.gapMm);

  const rotatedAspect = getRotatedAspectRatio(
    photo.naturalWidth,
    photo.naturalHeight,
    photo.rotation
  );
  const box = resolvePresetSizeMm(photo.printPreset, rotatedAspect);

  if (box.widthMm > printW + 0.01 || box.heightMm > printH + 0.01) {
    return 0;
  }

  const cols = Math.floor((printW + gap + 0.01) / (box.widthMm + gap));
  const rows = Math.floor((printH + gap + 0.01) / (box.heightMm + gap));
  return Math.max(0, cols * rows);
}

/**
 * Computes how many additional copies to add to fill a sheet with copies of `photo`,
 * taking into account how many copies sharing the same blob & preset already exist.
 */
export function computeFillSheetAddCount(
  photo: PhotoItem,
  allPhotos: readonly PhotoItem[],
  style: SheetStyle,
  orientation?: Orientation
): { totalPerSheet: number; addCount: number } {
  const totalPerSheet = estimatePresetCopiesPerSheet(photo, style, orientation);
  if (totalPerSheet <= 1) {
    return { totalPerSheet, addCount: 0 };
  }

  const targetBlobKey = getPhotoBlobKey(photo);
  const existingSame = allPhotos.filter(
    (p) =>
      getPhotoBlobKey(p) === targetBlobKey &&
      p.sizeMode === 'preset' &&
      p.printPreset === photo.printPreset
  ).length;

  const remainder = totalPerSheet - existingSame;
  const addCount = remainder > 0 ? remainder : totalPerSheet;
  return {
    totalPerSheet,
    addCount: Math.min(addCount, MAX_DUPLICATE_BATCH),
  };
}

/**
 * Creates `count` duplicate PhotoItem records sharing the same `blobKey`.
 */
export function createPhotoDuplicates(
  source: PhotoItem,
  count: number,
  createId: () => string = () => `copy-${crypto.randomUUID()}`
): PhotoItem[] {
  const safeCount = Math.max(0, Math.min(Math.floor(count), MAX_DUPLICATE_BATCH));
  const sharedBlobKey = getPhotoBlobKey(source);
  const copies: PhotoItem[] = [];

  for (let i = 0; i < safeCount; i++) {
    copies.push({
      ...source,
      id: createId(),
      blobKey: sharedBlobKey,
      cropPan: { ...source.cropPan },
    });
  }

  return copies;
}
