import type { PageLayout, PhotoItem, SheetStyle } from '../core/types';
import { canvasToBlob } from './exporter';
import { renderPageToExportCanvas } from './sheetRenderer';

export interface PrintableSheet {
  widthMm: number;
  heightMm: number;
  imageSrc: string;
  label: string;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

export function buildPrintDocumentHtml(sheets: PrintableSheet[]): string {
  const pageRules = sheets
    .map(
      (s, i) =>
        `@page sf-page-${i} { size: ${s.widthMm}mm ${s.heightMm}mm; margin: 0; }\n` +
        `.sf-sheet-${i} { page: sf-page-${i}; width: ${s.widthMm}mm; height: ${s.heightMm}mm; }`
    )
    .join('\n');

  const bodyMarkup = sheets
    .map(
      (s, i) =>
        `<section class="sf-sheet sf-sheet-${i}">` +
        `<img src="${escapeHtmlAttr(s.imageSrc)}" alt="${escapeHtmlAttr(s.label)}" />` +
        `</section>`
    )
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>SheetFit Print</title>
<style>
@page { margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body {
  background: #ffffff;
  print-color-adjust: exact;
  -webkit-print-color-adjust: exact;
}
.sf-sheet {
  display: block;
  overflow: hidden;
  break-after: page;
  page-break-after: always;
}
.sf-sheet:last-child {
  break-after: auto;
  page-break-after: auto;
}
.sf-sheet img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: fill;
}
${pageRules}
</style>
</head>
<body>
${bodyMarkup}
</body>
</html>`;
}

function waitForImages(doc: Document): Promise<void> {
  const imgs = Array.from(doc.querySelectorAll('img'));
  if (imgs.length === 0) return Promise.resolve();
  return Promise.all(
    imgs.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete) {
            resolve();
            return;
          }
          img.addEventListener('load', () => resolve(), { once: true });
          img.addEventListener('error', () => resolve(), { once: true });
        })
    )
  ).then(() => undefined);
}

export async function printPages(
  pages: PageLayout[],
  photosById: Map<string, PhotoItem>,
  imagesById: Map<string, HTMLImageElement>,
  style: SheetStyle
): Promise<void> {
  if (pages.length === 0) {
    throw new Error('No pages to print.');
  }

  const objectUrls: string[] = [];
  let iframe: HTMLIFrameElement | null = null;
  let cleaned = false;
  let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (fallbackTimer !== null) {
      clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
    iframe?.remove();
    iframe = null;
    for (const url of objectUrls) {
      URL.revokeObjectURL(url);
    }
    objectUrls.length = 0;
  };

  try {
    const sheets: PrintableSheet[] = [];
    for (const page of pages) {
      const canvas = renderPageToExportCanvas(page, photosById, imagesById, style);
      const blob = await canvasToBlob(canvas, 'png');
      const url = URL.createObjectURL(blob);
      objectUrls.push(url);
      sheets.push({
        widthMm: page.sheetWidthMm,
        heightMm: page.sheetHeightMm,
        imageSrc: url,
        label: `SheetFit page ${page.pageIndex + 1}`,
      });
    }

    iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    const win = iframe.contentWindow;
    const iframeDoc = iframe.contentDocument;
    if (!win || !iframeDoc) {
      throw new Error('Browser print frame is unavailable.');
    }

    iframeDoc.open();
    iframeDoc.write(buildPrintDocumentHtml(sheets));
    iframeDoc.close();

    await waitForImages(iframeDoc);

    win.addEventListener('afterprint', cleanup, { once: true });
    window.addEventListener('afterprint', cleanup, { once: true });
    fallbackTimer = setTimeout(cleanup, 5 * 60 * 1000);

    win.focus();
    win.print();
  } catch (err) {
    cleanup();
    throw err;
  }
}
