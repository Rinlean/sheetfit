import {
  getRotatedAspectRatio,
  getSheetDimensionsMm,
  resolvePresetSizeMm,
} from './paper';
import type {
  CollageDocument,
  LayoutWarning,
  Orientation,
  PackResult,
  PageLayout,
  PhotoItem,
  Placement,
} from './types';
import { computeLowDpiWarnings } from './warnings';

const EPS = 0.01;

function resolvePageOrientation(doc: CollageDocument, pageIndex: number): Orientation {
  return doc.pageOrientations[pageIndex] ?? doc.style.defaultOrientation;
}

function getPrintableBox(doc: CollageDocument, pageIndex: number): {
  orientation: Orientation;
  sheetWidthMm: number;
  sheetHeightMm: number;
  marginMm: number;
  printW: number;
  printH: number;
} {
  const orientation = resolvePageOrientation(doc, pageIndex);
  const { widthMm, heightMm } = getSheetDimensionsMm(doc.style, orientation);
  const maxMargin = Math.min(widthMm, heightMm) * 0.35;
  const marginMm = Math.min(Math.max(0, doc.style.marginMm), maxMargin);
  return {
    orientation,
    sheetWidthMm: widthMm,
    sheetHeightMm: heightMm,
    marginMm,
    printW: Math.max(10, widthMm - marginMm * 2),
    printH: Math.max(10, heightMm - marginMm * 2),
  };
}

function getMinRowHeightMm(printH: number): number {
  return Math.min(28, Math.max(16, printH * 0.14));
}

function createEmptyPage(doc: CollageDocument, pageIndex: number): PageLayout {
  const box = getPrintableBox(doc, pageIndex);
  return {
    pageIndex,
    orientation: box.orientation,
    sheetWidthMm: box.sheetWidthMm,
    sheetHeightMm: box.sheetHeightMm,
    marginMm: box.marginMm,
    placements: [],
  };
}

/**
 * Computes justified rows for a chunk of auto-size photos inside (printW x availH).
 */
interface WeightedItem {
  photo: PhotoItem;
  weight: number;
  aspect: number;
}

interface JustifiedRow {
  items: WeightedItem[];
  heightMm: number;
}

function buildRowsForTargetHeight(
  items: WeightedItem[],
  printW: number,
  gap: number,
  targetRowH: number
): JustifiedRow[] {
  const rows: JustifiedRow[] = [];
  let current: WeightedItem[] = [];
  let weightSum = 0;

  for (const item of items) {
    const nextWeightSum = weightSum + item.weight;
    const nextGapTotal = current.length * gap;
    const nextHeight = (printW - nextGapTotal) / nextWeightSum;

    if (current.length > 0) {
      const curGapTotal = (current.length - 1) * gap;
      const curHeight = (printW - curGapTotal) / weightSum;
      if (Math.abs(nextHeight - targetRowH) > Math.abs(curHeight - targetRowH) && curHeight <= targetRowH * 1.65) {
        rows.push({ items: current, heightMm: curHeight });
        current = [item];
        weightSum = item.weight;
        continue;
      }
    }
    current.push(item);
    weightSum = nextWeightSum;
  }

  if (current.length > 0) {
    const gapTotal = (current.length - 1) * gap;
    rows.push({ items: current, heightMm: (printW - gapTotal) / weightSum });
  }
  return rows;
}

function fitAutoBatchIntoRegion(
  items: WeightedItem[],
  printW: number,
  availH: number,
  gap: number
): { rows: JustifiedRow[]; consumedCount: number } {
  if (items.length === 0) return { rows: [], consumedCount: 0 };

  const totalHeightOf = (rows: JustifiedRow[]) =>
    rows.reduce((sum, r) => sum + r.heightMm, 0) + Math.max(0, rows.length - 1) * gap;

  const tryFitAll = (subset: WeightedItem[]): JustifiedRow[] | null => {
    const minRowH = getMinRowHeightMm(availH);
    const areaPerItem = (printW * availH) / Math.max(1, subset.length);
    const baseTarget = Math.min(availH, Math.max(minRowH, Math.sqrt(areaPerItem) * 0.92));

    // Try a few target row heights from larger to smaller to find a pleasing fit
    const factors = [1.0, 0.85, 0.72, 0.6, 0.5];
    for (const f of factors) {
      const target = Math.max(minRowH, baseTarget * f);
      const rows = buildRowsForTargetHeight(subset, printW, gap, target);
      const respectsFloor = rows.every((r) => r.heightMm >= minRowH - EPS);
      if (respectsFloor && totalHeightOf(rows) <= availH + EPS) {
        return rows;
      }
    }
    // Single-row fallback if subset fits horizontally above minRowH
    if (subset.length === 1) {
      const item = subset[0];
      const h = Math.min(availH, printW / item.aspect);
      return [{ items: [item], heightMm: h }];
    }
    return null;
  };

  // Fast path: all remaining photos fit on this page
  const allFit = tryFitAll(items);
  if (allFit) {
    return { rows: allFit, consumedCount: items.length };
  }

  // Binary search the maximum prefix of items that fits comfortably on this page
  let lo = 1;
  let hi = items.length - 1;
  let bestCount = 1;
  let bestRows: JustifiedRow[] = [
    {
      items: [items[0]],
      heightMm: Math.min(availH, printW / items[0].aspect),
    },
  ];

  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const candidate = tryFitAll(items.slice(0, mid));
    if (candidate) {
      bestCount = mid;
      bestRows = candidate;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  return { rows: bestRows, consumedCount: bestCount };
}

function placeJustifiedRows(
  rows: JustifiedRow[],
  page: PageLayout,
  startYMm: number,
  availH: number,
  gap: number
): void {
  const printW = page.sheetWidthMm - page.marginMm * 2;
  const totalH = rows.reduce((sum, r) => sum + r.heightMm, 0) + Math.max(0, rows.length - 1) * gap;
  const yOffset = totalH < availH ? (availH - totalH) * 0.5 : 0;
  let cursorY = startYMm + yOffset;

  for (const row of rows) {
    const weightSum = row.items.reduce((s, it) => s + it.weight, 0);
    const totalRowW = row.heightMm * weightSum + Math.max(0, row.items.length - 1) * gap;
    // Center row horizontally if constrained by availH (e.g., single tall portrait photo)
    let cursorX = page.marginMm + Math.max(0, (printW - totalRowW) * 0.5);

    for (const item of row.items) {
      const w = row.heightMm * item.weight;
      page.placements.push({
        photoId: item.photo.id,
        pageIndex: page.pageIndex,
        xMm: cursorX,
        yMm: cursorY,
        widthMm: w,
        heightMm: row.heightMm,
        isPreset: false,
        oversized: false,
      });
      cursorX += w + gap;
    }
    cursorY += row.heightMm + gap;
  }
}

export function packDocument(doc: CollageDocument): PackResult {
  const gap = Math.max(0, doc.style.gapMm);
  const warnings: LayoutWarning[] = [];

  if (doc.photos.length === 0) {
    return {
      pages: [createEmptyPage(doc, 0)],
      warnings: [],
    };
  }

  const presetPhotos = doc.photos.filter((p) => p.sizeMode === 'preset' && p.printPreset);
  const autoPhotos = doc.photos.filter((p) => !(p.sizeMode === 'preset' && p.printPreset));

  const pages: PageLayout[] = [];
  let pageIndex = 0;

  // 1. Pack locked exact-size preset photos first in clean top rows for straight scissor cuts
  if (presetPhotos.length > 0) {
    let page = createEmptyPage(doc, pageIndex);
    let box = getPrintableBox(doc, pageIndex);
    let cursorX = 0;
    let cursorY = 0;
    let shelfHeight = 0;

    for (const photo of presetPhotos) {
      const aspect = getRotatedAspectRatio(photo.naturalWidth, photo.naturalHeight, photo.rotation);
      const size = resolvePresetSizeMm(photo.printPreset!, aspect);

      // Check if preset is physically larger than this empty page's printable area
      const exceedsEmpty = size.widthMm > box.printW + EPS || size.heightMm > box.printH + EPS;
      if (exceedsEmpty) {
        // Flush current page if it already has placements
        if (page.placements.length > 0) {
          pages.push(page);
          pageIndex += 1;
          page = createEmptyPage(doc, pageIndex);
          box = getPrintableBox(doc, pageIndex);
          cursorX = 0;
          cursorY = 0;
          shelfHeight = 0;
        }

        // Check if flipping this page's orientation would make the preset fit
        const altOrientation: Orientation = box.orientation === 'portrait' ? 'landscape' : 'portrait';
        const altSheet = getSheetDimensionsMm(doc.style, altOrientation);
        const altPrintW = altSheet.widthMm - box.marginMm * 2;
        const altPrintH = altSheet.heightMm - box.marginMm * 2;
        const canRotateToFit = size.widthMm <= altPrintW + EPS && size.heightMm <= altPrintH + EPS;

        const placement: Placement = {
          photoId: photo.id,
          pageIndex: page.pageIndex,
          xMm: box.marginMm + (box.printW - size.widthMm) * 0.5,
          yMm: box.marginMm + (box.printH - size.heightMm) * 0.5,
          widthMm: size.widthMm,
          heightMm: size.heightMm,
          isPreset: true,
          oversized: true,
        };
        page.placements.push(placement);
        warnings.push({
          id: `oversized-${photo.id}`,
          kind: 'oversized-preset',
          photoId: photo.id,
          pageIndex: page.pageIndex,
          message: `"${photo.filename}" (${Math.round(size.widthMm)}×${Math.round(size.heightMm)} mm) is larger than the printable area (${Math.round(box.printW)}×${Math.round(box.printH)} mm).`,
          canRotateToFit,
        });

        pages.push(page);
        pageIndex += 1;
        page = createEmptyPage(doc, pageIndex);
        box = getPrintableBox(doc, pageIndex);
        cursorX = 0;
        cursorY = 0;
        shelfHeight = 0;
        continue;
      }

      // Wrap to next shelf if needed
      if (cursorX > 0 && cursorX + size.widthMm > box.printW + EPS) {
        cursorX = 0;
        cursorY += shelfHeight + gap;
        shelfHeight = 0;
      }

      // Advance to next page if shelf doesn't fit vertically
      if (cursorY + size.heightMm > box.printH + EPS && page.placements.length > 0) {
        pages.push(page);
        pageIndex += 1;
        page = createEmptyPage(doc, pageIndex);
        box = getPrintableBox(doc, pageIndex);
        cursorX = 0;
        cursorY = 0;
        shelfHeight = 0;
      }

      page.placements.push({
        photoId: photo.id,
        pageIndex: page.pageIndex,
        xMm: box.marginMm + cursorX,
        yMm: box.marginMm + cursorY,
        widthMm: size.widthMm,
        heightMm: size.heightMm,
        isPreset: true,
        oversized: false,
      });

      cursorX += size.widthMm + gap;
      shelfHeight = Math.max(shelfHeight, size.heightMm);
    }

    if (page.placements.length > 0) {
      pages.push(page);
    }
  }

  // 2. Pack auto-size photos into remaining full-width area below presets (if comfortable) or new pages
  if (autoPhotos.length > 0) {
    const weighted: WeightedItem[] = autoPhotos.map((photo) => {
      const aspect = getRotatedAspectRatio(photo.naturalWidth, photo.naturalHeight, photo.rotation);
      const scale = Math.min(3, Math.max(0.5, photo.sizeWeight || 1));
      return {
        photo,
        aspect,
        weight: aspect * scale,
      };
    });

    let remaining = weighted;
    let reuseLastPresetPage = false;

    if (pages.length > 0) {
      const lastPage = pages[pages.length - 1];
      const hasOversized = lastPage.placements.some((pl) => pl.oversized);
      if (!hasOversized) {
        const box = getPrintableBox(doc, lastPage.pageIndex);
        const presetBottom = lastPage.placements.reduce((max, pl) => Math.max(max, pl.yMm + pl.heightMm), box.marginMm);
        const startY = presetBottom + gap;
        const availH = box.marginMm + box.printH - startY;
        const comfortThreshold = Math.max(box.printH * 0.3, getMinRowHeightMm(box.printH));

        if (availH >= comfortThreshold) {
          reuseLastPresetPage = true;
          const { rows, consumedCount } = fitAutoBatchIntoRegion(remaining, box.printW, availH, gap);
          placeJustifiedRows(rows, lastPage, startY, availH, gap);
          remaining = remaining.slice(consumedCount);
        }
      }
    }

    pageIndex = pages.length;
    if (!reuseLastPresetPage && pages.length === 0) {
      pageIndex = 0;
    }

    while (remaining.length > 0) {
      const page = createEmptyPage(doc, pageIndex);
      const box = getPrintableBox(doc, pageIndex);
      const { rows, consumedCount } = fitAutoBatchIntoRegion(remaining, box.printW, box.printH, gap);
      placeJustifiedRows(rows, page, box.marginMm, box.printH, gap);
      pages.push(page);
      remaining = remaining.slice(consumedCount);
      pageIndex += 1;
    }
  }

  if (pages.length === 0) {
    pages.push(createEmptyPage(doc, 0));
  }

  const lowDpiWarnings = computeLowDpiWarnings(pages, doc.photos);
  return {
    pages,
    warnings: [...warnings, ...lowDpiWarnings],
  };
}
