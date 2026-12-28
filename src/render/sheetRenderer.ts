import { getRotatedDimensions, mmToPx } from '../core/paper';
import type { PageLayout, PhotoItem, Placement, SheetStyle } from '../core/types';

export interface RenderOptions {
  /** Pixels per millimeter (e.g. dpi / 25.4 for export, or canvasWidth / sheetWidthMm for preview) */
  pxPerMm: number;
  selectedPhotoId?: string | null;
  showWarnings?: boolean;
  oversizedPhotoIds?: Set<string>;
}

function buildCaption(photo: PhotoItem, mode: SheetStyle['captions']): string {
  if (mode === 'off') return '';
  const name = photo.caption?.trim() || photo.filename.replace(/\.[^.]+$/, '');
  const dateStr = photo.capturedAt ? formatShortDate(photo.capturedAt) : '';
  if (mode === 'filename') return name;
  if (mode === 'date') return dateStr || name;
  if (dateStr) return `${name} · ${dateStr}`;
  return name;
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (radius <= 0.1) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawPhotoInSlot(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  photo: PhotoItem,
  slotX: number,
  slotY: number,
  slotW: number,
  slotH: number,
  radiusPx: number
): void {
  ctx.save();
  traceRoundedRect(ctx, slotX, slotY, slotW, slotH, radiusPx);
  ctx.clip();

  const natW = img.naturalWidth || photo.naturalWidth || 1;
  const natH = img.naturalHeight || photo.naturalHeight || 1;
  const rot = photo.rotation;
  const rotated = getRotatedDimensions(natW, natH, rot);

  // Determine drawn box dimensions (in post-rotation space)
  let drawW: number;
  let drawH: number;
  if (photo.fitMode === 'cover') {
    const scale = Math.max(slotW / rotated.width, slotH / rotated.height) * Math.max(1, photo.cropZoom || 1);
    drawW = rotated.width * scale;
    drawH = rotated.height * scale;
  } else {
    const scale = Math.min(slotW / rotated.width, slotH / rotated.height);
    drawW = rotated.width * scale;
    drawH = rotated.height * scale;
  }

  const overflowX = Math.max(0, (drawW - slotW) / 2);
  const overflowY = Math.max(0, (drawH - slotH) / 2);
  const panX = photo.fitMode === 'cover' ? Math.max(-1, Math.min(1, photo.cropPan.x)) * overflowX : 0;
  const panY = photo.fitMode === 'cover' ? Math.max(-1, Math.min(1, photo.cropPan.y)) * overflowY : 0;

  const cx = slotX + slotW / 2 + panX;
  const cy = slotY + slotH / 2 + panY;

  ctx.translate(cx, cy);
  ctx.rotate((rot * Math.PI) / 180);

  if (rot === 90 || rot === 270) {
    ctx.drawImage(img, -drawH / 2, -drawW / 2, drawH, drawW);
  } else {
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  }
  ctx.restore();
}

function drawCutMarks(
  ctx: CanvasRenderingContext2D,
  placement: Placement,
  pxPerMm: number,
  mode: SheetStyle['cutMarks']
): void {
  if (mode === 'off') return;
  const x = placement.xMm * pxPerMm;
  const y = placement.yMm * pxPerMm;
  const w = placement.widthMm * pxPerMm;
  const h = placement.heightMm * pxPerMm;

  ctx.save();
  ctx.strokeStyle = 'rgba(27, 34, 32, 0.45)';
  ctx.lineWidth = Math.max(1, 0.2 * pxPerMm);

  if (mode === 'dashed') {
    const dash = Math.max(3, 2 * pxPerMm);
    const gap = Math.max(2, 1.5 * pxPerMm);
    ctx.setLineDash([dash, gap]);
    ctx.strokeRect(x, y, w, h);
  } else {
    // Corner crop ticks extending outward slightly
    const tick = Math.max(4, 2.5 * pxPerMm);
    const off = Math.max(1.5, 0.8 * pxPerMm);
    ctx.beginPath();
    // Top-left
    ctx.moveTo(x - off - tick, y);
    ctx.lineTo(x - off, y);
    ctx.moveTo(x, y - off - tick);
    ctx.lineTo(x, y - off);
    // Top-right
    ctx.moveTo(x + w + off, y);
    ctx.lineTo(x + w + off + tick, y);
    ctx.moveTo(x + w, y - off - tick);
    ctx.lineTo(x + w, y - off);
    // Bottom-left
    ctx.moveTo(x - off - tick, y + h);
    ctx.lineTo(x - off, y + h);
    ctx.moveTo(x, y + h + off);
    ctx.lineTo(x, y + h + off + tick);
    // Bottom-right
    ctx.moveTo(x + w + off, y + h);
    ctx.lineTo(x + w + off + tick, y + h);
    ctx.moveTo(x + w, y + h + off);
    ctx.lineTo(x + w, y + h + off + tick);
    ctx.stroke();
  }
  ctx.restore();
}

export function renderPageToCanvas(
  canvas: HTMLCanvasElement,
  page: PageLayout,
  photosById: Map<string, PhotoItem>,
  imagesById: Map<string, HTMLImageElement>,
  style: SheetStyle,
  options: RenderOptions
): void {
  const { pxPerMm, selectedPhotoId, oversizedPhotoIds } = options;
  const widthPx = Math.max(1, Math.round(page.sheetWidthMm * pxPerMm));
  const heightPx = Math.max(1, Math.round(page.sheetHeightMm * pxPerMm));

  if (canvas.width !== widthPx) canvas.width = widthPx;
  if (canvas.height !== heightPx) canvas.height = heightPx;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Background
  ctx.fillStyle = style.backgroundColor || '#FFFFFF';
  ctx.fillRect(0, 0, widthPx, heightPx);

  const radiusPx = Math.max(0, style.cornerRadiusMm * pxPerMm);
  const borderPx = Math.max(0, style.borderWidthMm * pxPerMm);
  const captionSpaceMm = style.captions === 'off' ? 0 : 4.2;
  const captionSpacePx = captionSpaceMm * pxPerMm;

  for (const placement of page.placements) {
    const photo = photosById.get(placement.photoId);
    if (!photo) continue;
    const img = imagesById.get(placement.photoId);

    const x = placement.xMm * pxPerMm;
    const y = placement.yMm * pxPerMm;
    const w = placement.widthMm * pxPerMm;
    const h = placement.heightMm * pxPerMm;
    const imgH = Math.max(4, h - captionSpacePx);

    // Draw cut marks first (under border)
    drawCutMarks(ctx, placement, pxPerMm, style.cutMarks);

    if (img) {
      drawPhotoInSlot(ctx, img, photo, x, y, w, imgH, radiusPx);
    } else {
      ctx.save();
      traceRoundedRect(ctx, x, y, w, imgH, radiusPx);
      ctx.fillStyle = '#EFECE4';
      ctx.fill();
      ctx.restore();
    }

    // Optional border frame
    if (borderPx > 0.25) {
      ctx.save();
      traceRoundedRect(ctx, x, y, w, imgH, radiusPx);
      ctx.strokeStyle = style.borderColor || '#DDD7C9';
      ctx.lineWidth = borderPx;
      ctx.stroke();
      ctx.restore();
    }

    // Optional caption
    if (style.captions !== 'off') {
      const label = buildCaption(photo, style.captions);
      if (label) {
        ctx.save();
        const fontSize = Math.max(7, Math.min(18, 2.35 * pxPerMm));
        ctx.font = `500 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
        ctx.fillStyle = isDarkColor(style.backgroundColor) ? '#E8ECEA' : '#5A6560';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const maxWidth = Math.max(10, w - 4);
        ctx.fillText(truncateText(ctx, label, maxWidth), x + w / 2, y + imgH + captionSpacePx * 0.55);
        ctx.restore();
      }
    }

    // Preview-only selection & oversized ring
    if (options.showWarnings && oversizedPhotoIds?.has(photo.id)) {
      ctx.save();
      ctx.strokeStyle = '#B85A2B';
      ctx.lineWidth = Math.max(2, 0.5 * pxPerMm);
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
    }

    if (selectedPhotoId && selectedPhotoId === photo.id) {
      ctx.save();
      ctx.strokeStyle = '#2D6A4F';
      ctx.lineWidth = Math.max(2, 0.55 * pxPerMm);
      traceRoundedRect(ctx, x - 1, y - 1, w + 2, h + 2, radiusPx);
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore();
}

export function renderPageToExportCanvas(
  page: PageLayout,
  photosById: Map<string, PhotoItem>,
  imagesById: Map<string, HTMLImageElement>,
  style: SheetStyle
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const targetWidthPx = mmToPx(page.sheetWidthMm, style.dpi);
  const pxPerMm = targetWidthPx / page.sheetWidthMm;
  renderPageToCanvas(canvas, page, photosById, imagesById, style, {
    pxPerMm,
    selectedPhotoId: null,
    showWarnings: false,
  });
  return canvas;
}

function isDarkColor(hex: string): boolean {
  const clean = (hex || '#FFFFFF').replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b < 130;
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 3 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}…`;
}
