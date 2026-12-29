import { zipSync } from 'fflate';
import { getPaperShortName } from '../core/paper';
import type { PageLayout, PhotoItem, SheetStyle } from '../core/types';
import { renderPageToExportCanvas } from './sheetRenderer';

export type ExportFormat = 'png' | 'jpeg' | 'pdf';

export function buildExportFilename(
  style: SheetStyle,
  ext: string,
  pageIndex?: number
): string {
  const date = new Date().toISOString().slice(0, 10);
  const paper = getPaperShortName(style.paperId).toLowerCase();
  const pagePart = pageIndex === undefined ? 'all' : `p${pageIndex + 1}`;
  return `sheetfit-${paper}-${pagePart}-${date}.${ext}`;
}

export async function canvasToBlob(
  canvas: HTMLCanvasElement,
  format: 'png' | 'jpeg',
  jpegQuality = 0.92
): Promise<Blob> {
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('Failed to encode canvas image.'));
        else resolve(blob);
      },
      mime,
      format === 'jpeg' ? jpegQuality : undefined
    );
  });
}

export async function exportSinglePageBlob(
  page: PageLayout,
  photosById: Map<string, PhotoItem>,
  imagesById: Map<string, HTMLImageElement>,
  style: SheetStyle,
  format: 'png' | 'jpeg',
  jpegQuality = 0.92
): Promise<Blob> {
  const canvas = renderPageToExportCanvas(page, photosById, imagesById, style);
  return canvasToBlob(canvas, format, jpegQuality);
}

export async function exportAllPagesAsZip(
  pages: PageLayout[],
  photosById: Map<string, PhotoItem>,
  imagesById: Map<string, HTMLImageElement>,
  style: SheetStyle,
  format: 'png' | 'jpeg',
  jpegQuality = 0.92
): Promise<Blob> {
  const files: Record<string, Uint8Array> = {};
  const ext = format === 'png' ? 'png' : 'jpg';

  for (const page of pages) {
    const blob = await exportSinglePageBlob(page, photosById, imagesById, style, format, jpegQuality);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    files[buildExportFilename(style, ext, page.pageIndex)] = bytes;
  }

  const zipped = zipSync(files, { level: 0 });
  return new Blob([zipped as Uint8Array<ArrayBuffer>], { type: 'application/zip' });
}

export async function exportPagesAsPdf(
  pages: PageLayout[],
  photosById: Map<string, PhotoItem>,
  imagesById: Map<string, HTMLImageElement>,
  style: SheetStyle,
  jpegQuality = 0.92
): Promise<Blob> {
  if (pages.length === 0) {
    throw new Error('No pages to export.');
  }
  const { jsPDF } = await import('jspdf');
  const first = pages[0];
  const pdf = new jsPDF({
    orientation: first.orientation,
    unit: 'mm',
    format: [first.sheetWidthMm, first.sheetHeightMm],
    compress: true,
  });

  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    if (i > 0) {
      pdf.addPage([page.sheetWidthMm, page.sheetHeightMm], page.orientation);
    }
    const canvas = renderPageToExportCanvas(page, photosById, imagesById, style);
    const dataUrl = canvas.toDataURL('image/jpeg', jpegQuality);
    pdf.addImage(dataUrl, 'JPEG', 0, 0, page.sheetWidthMm, page.sheetHeightMm, undefined, 'FAST');
  }

  return pdf.output('blob');
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
