import { AlertTriangle, ChevronLeft, ChevronRight, Minimize2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatMm, getPaperShortName } from '../core/paper';
import type { LayoutWarning, PageLayout, PhotoItem, SheetStyle } from '../core/types';
import { renderPageToCanvas } from '../render/sheetRenderer';

interface MiniPrintPreviewProps {
  pages: PageLayout[];
  photosById: Map<string, PhotoItem>;
  imagesById: Map<string, HTMLImageElement>;
  style: SheetStyle;
  warnings: LayoutWarning[];
  selectedPhotoId: string | null;
  imageVersion: number;
  showSafeAreaGuide: boolean;
  onSelectPhoto: (id: string | null) => void;
  onExitExpanded: () => void;
}

const MINI_MAX_WIDTH = 224;
const MINI_MAX_HEIGHT = 240;

export function MiniPrintPreview({
  pages,
  photosById,
  imagesById,
  style,
  warnings,
  selectedPhotoId,
  imageVersion,
  showSafeAreaGuide,
  onSelectPhoto,
  onExitExpanded,
}: MiniPrintPreviewProps) {
  const [activePageIndex, setActivePageIndex] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const safeIndex = Math.min(activePageIndex, Math.max(0, pages.length - 1));
  const page = pages[safeIndex] ?? pages[0];

  useEffect(() => {
    if (activePageIndex !== safeIndex) {
      setActivePageIndex(safeIndex);
    }
  }, [activePageIndex, safeIndex]);

  // Follow selected photo across pages when user clicks a card in the grid
  useEffect(() => {
    if (!selectedPhotoId) return;
    const ownerIdx = pages.findIndex((p) =>
      p.placements.some((pl) => pl.photoId === selectedPhotoId)
    );
    if (ownerIdx >= 0 && ownerIdx !== safeIndex) {
      setActivePageIndex(ownerIdx);
    }
  }, [selectedPhotoId, pages, safeIndex]);

  const pageWarnings = page
    ? warnings.filter((w) => w.pageIndex === page.pageIndex)
    : [];
  const oversizedIds = new Set(
    pageWarnings.filter((w) => w.kind === 'oversized-preset').map((w) => w.photoId)
  );

  const scale = page
    ? Math.min(MINI_MAX_WIDTH / page.sheetWidthMm, MINI_MAX_HEIGHT / page.sheetHeightMm)
    : 1;
  const displayW = page ? Math.round(page.sheetWidthMm * scale) : 160;
  const displayH = page ? Math.round(page.sheetHeightMm * scale) : 220;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !page) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderPageToCanvas(canvas, page, photosById, imagesById, style, {
      pxPerMm: scale * dpr,
      selectedPhotoId,
      showWarnings: true,
      oversizedPhotoIds: oversizedIds,
      showSafeAreaGuide,
    });
  }, [page, photosById, imagesById, style, scale, selectedPhotoId, imageVersion, warnings, showSafeAreaGuide]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !page) return;
    const rect = canvas.getBoundingClientRect();
    const xMm = ((e.clientX - rect.left) / rect.width) * page.sheetWidthMm;
    const yMm = ((e.clientY - rect.top) / rect.height) * page.sheetHeightMm;

    for (let i = page.placements.length - 1; i >= 0; i--) {
      const pl = page.placements[i];
      if (
        xMm >= pl.xMm &&
        xMm <= pl.xMm + pl.widthMm &&
        yMm >= pl.yMm &&
        yMm <= pl.yMm + pl.heightMm
      ) {
        onSelectPhoto(pl.photoId);
        return;
      }
    }
    onSelectPhoto(null);
  };

  if (!page) return null;

  return (
    <div className="border-b p-3" style={{ borderColor: 'var(--border)' }}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span
            className="font-mono-tabular rounded-[4px] border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em]"
            style={{
              backgroundColor: 'var(--accent-surface)',
              borderColor: 'var(--accent-border)',
              color: 'var(--accent)',
            }}
          >
            PROOF {String(page.pageIndex + 1).padStart(2, '0')}
            {pages.length > 1 ? `/${String(pages.length).padStart(2, '0')}` : ''}
          </span>
          {pageWarnings.length > 0 && (
            <span
              title={pageWarnings.map((w) => w.message).join('\n')}
              className="inline-flex items-center gap-0.5 rounded-[4px] border px-1 py-0.5 text-[10px] font-medium"
              style={{
                backgroundColor: 'var(--warn-surface)',
                borderColor: 'var(--warn-border)',
                color: 'var(--warn)',
              }}
            >
              <AlertTriangle className="h-2.5 w-2.5" strokeWidth={1.8} />
              <span className="font-mono-tabular">{pageWarnings.length}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {pages.length > 1 && (
            <div
              className="flex items-center rounded-[5px] border p-0.5"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
            >
              <button
                type="button"
                disabled={safeIndex === 0}
                onClick={() => setActivePageIndex((i) => Math.max(0, i - 1))}
                aria-label="Previous proof page"
                className="flex h-5 w-5 items-center justify-center rounded-[3px] sf-transition disabled:opacity-30"
                style={{ color: 'var(--ink-muted)' }}
              >
                <ChevronLeft className="h-3 w-3" strokeWidth={1.7} />
              </button>
              <button
                type="button"
                disabled={safeIndex >= pages.length - 1}
                onClick={() => setActivePageIndex((i) => Math.min(pages.length - 1, i + 1))}
                aria-label="Next proof page"
                className="flex h-5 w-5 items-center justify-center rounded-[3px] sf-transition disabled:opacity-30"
                style={{ color: 'var(--ink-muted)' }}
              >
                <ChevronRight className="h-3 w-3" strokeWidth={1.7} />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onExitExpanded}
            title="Return to full print view (Esc)"
            className="flex h-6 items-center gap-1 rounded-[5px] border px-1.5 text-[10px] font-medium sf-transition"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--ink)',
            }}
          >
            <Minimize2 className="h-3 w-3" strokeWidth={1.6} />
            <span>Print view</span>
          </button>
        </div>
      </div>

      {/* Miniature cutting-mat frame */}
      <div
        className="sf-cutting-mat flex flex-col items-center justify-center rounded-[8px] border p-3"
        style={{ borderColor: 'var(--border)' }}
      >
        <div className="sf-sheet-frame relative p-[5px]">
          <div
            className="overflow-hidden rounded-[2px] border paper-sheet-shadow"
            style={{
              width: displayW,
              height: displayH,
              borderColor: 'var(--border)',
              backgroundColor: style.backgroundColor,
            }}
          >
            <canvas
              ref={canvasRef}
              onClick={handleCanvasClick}
              style={{ width: displayW, height: displayH, display: 'block', cursor: 'pointer' }}
            />
          </div>
        </div>

        <span className="micro-label mt-2">
          {getPaperShortName(style.paperId)} {page.orientation.toUpperCase()} · {formatMm(page.sheetWidthMm)}×{formatMm(page.sheetHeightMm)} mm · {page.placements.length}
        </span>
      </div>
    </div>
  );
}
