import {
  AlertTriangle,
  Download,
  RectangleHorizontal,
  RectangleVertical,
  Upload,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import { formatMm, getPaperShortName } from '../core/paper';
import type { LayoutWarning, Orientation, PageLayout, PhotoItem, SheetStyle } from '../core/types';
import { renderPageToCanvas } from '../render/sheetRenderer';

interface SheetPageCardProps {
  page: PageLayout;
  photosById: Map<string, PhotoItem>;
  imagesById: Map<string, HTMLImageElement>;
  style: SheetStyle;
  warnings: LayoutWarning[];
  selectedPhotoId: string | null;
  imageVersion: number;
  showSafeAreaGuide: boolean;
  onSelectPhoto: (id: string | null) => void;
  onSetPageOrientation: (pageIndex: number, orientation: Orientation) => void;
  onSwitchPhotoToAuto: (photoId: string) => void;
  onPanPhoto: (photoId: string, panX: number, panY: number) => void;
  onPanCommit: () => void;
  onExportPage: (pageIndex: number) => void;
}

const MAX_DISPLAY_WIDTH = 660;
const MAX_DISPLAY_HEIGHT = 760;

function SheetPageCard({
  page,
  photosById,
  imagesById,
  style,
  warnings,
  selectedPhotoId,
  imageVersion,
  showSafeAreaGuide,
  onSelectPhoto,
  onSetPageOrientation,
  onSwitchPhotoToAuto,
  onPanPhoto,
  onPanCommit,
  onExportPage,
}: SheetPageCardProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const panStateRef = useRef<{
    photoId: string;
    startX: number;
    startY: number;
    initialPanX: number;
    initialPanY: number;
    moved: boolean;
  } | null>(null);

  const scale = Math.min(MAX_DISPLAY_WIDTH / page.sheetWidthMm, MAX_DISPLAY_HEIGHT / page.sheetHeightMm);
  const displayW = Math.round(page.sheetWidthMm * scale);
  const displayH = Math.round(page.sheetHeightMm * scale);
  const oversizedIds = new Set(warnings.filter((w) => w.kind === 'oversized-preset').map((w) => w.photoId));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderPageToCanvas(canvas, page, photosById, imagesById, style, {
      pxPerMm: scale * dpr,
      selectedPhotoId,
      showWarnings: true,
      oversizedPhotoIds: oversizedIds,
      showSafeAreaGuide,
    });
  }, [page, photosById, imagesById, style, scale, selectedPhotoId, imageVersion, warnings, showSafeAreaGuide]);

  const hitTestPhoto = (clientX: number, clientY: number): PhotoItem | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const xMm = ((clientX - rect.left) / rect.width) * page.sheetWidthMm;
    const yMm = ((clientY - rect.top) / rect.height) * page.sheetHeightMm;

    for (let i = page.placements.length - 1; i >= 0; i--) {
      const pl = page.placements[i];
      if (xMm >= pl.xMm && xMm <= pl.xMm + pl.widthMm && yMm >= pl.yMm && yMm <= pl.yMm + pl.heightMm) {
        return photosById.get(pl.photoId) ?? null;
      }
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const hit = hitTestPhoto(e.clientX, e.clientY);
    onSelectPhoto(hit?.id ?? null);
    if (hit && hit.fitMode === 'cover') {
      e.currentTarget.setPointerCapture(e.pointerId);
      panStateRef.current = {
        photoId: hit.id,
        startX: e.clientX,
        startY: e.clientY,
        initialPanX: hit.cropPan.x,
        initialPanY: hit.cropPan.y,
        moved: false,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pan = panStateRef.current;
    if (!pan) return;
    const dx = (e.clientX - pan.startX) / 100;
    const dy = (e.clientY - pan.startY) / 100;
    if (Math.abs(dx) > 0.002 || Math.abs(dy) > 0.002) {
      pan.moved = true;
    }
    const nextX = Math.max(-1, Math.min(1, pan.initialPanX + dx));
    const nextY = Math.max(-1, Math.min(1, pan.initialPanY + dy));
    onPanPhoto(pan.photoId, nextX, nextY);
  };

  const handlePointerUp = () => {
    if (panStateRef.current?.moved) {
      onPanCommit();
    }
    panStateRef.current = null;
  };

  return (
    <section className="flex flex-col items-center gap-2">
      {/* Page header strip */}
      <div
        className="flex w-full items-center justify-between gap-2 px-1"
        style={{ maxWidth: displayW }}
      >
        <div className="flex items-center gap-2">
          <span
            className="font-mono-tabular rounded-[4px] border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em]"
            style={{
              backgroundColor: 'var(--accent-surface)',
              borderColor: 'var(--accent-border)',
              color: 'var(--accent)',
            }}
          >
            PROOF {String(page.pageIndex + 1).padStart(2, '0')}
          </span>
          <span className="micro-label">
            {getPaperShortName(style.paperId)} {page.orientation.toUpperCase()} · {formatMm(page.sheetWidthMm)}×{formatMm(page.sheetHeightMm)} mm · {page.placements.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <div
            className="flex items-center rounded-[5px] border p-0.5"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
            role="group"
            aria-label={`Orientation for page ${page.pageIndex + 1}`}
          >
            <button
              type="button"
              onClick={() => onSetPageOrientation(page.pageIndex, 'portrait')}
              title="Set this page to Portrait"
              className="flex h-5.5 w-6 items-center justify-center rounded-[3px] sf-transition"
              style={{
                backgroundColor: page.orientation === 'portrait' ? 'var(--accent-surface)' : 'transparent',
                color: page.orientation === 'portrait' ? 'var(--accent)' : 'var(--ink-muted)',
              }}
            >
              <RectangleVertical className="h-3 w-3" strokeWidth={1.7} />
            </button>
            <button
              type="button"
              onClick={() => onSetPageOrientation(page.pageIndex, 'landscape')}
              title="Set this page to Landscape"
              className="flex h-5.5 w-6 items-center justify-center rounded-[3px] sf-transition"
              style={{
                backgroundColor: page.orientation === 'landscape' ? 'var(--accent-surface)' : 'transparent',
                color: page.orientation === 'landscape' ? 'var(--accent)' : 'var(--ink-muted)',
              }}
            >
              <RectangleHorizontal className="h-3 w-3" strokeWidth={1.7} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onExportPage(page.pageIndex)}
            disabled={page.placements.length === 0}
            title={`Export page ${page.pageIndex + 1}`}
            className="flex h-6.5 w-6.5 items-center justify-center rounded-[5px] border sf-transition disabled:opacity-35"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)', color: 'var(--ink-muted)' }}
          >
            <Download className="h-3 w-3" strokeWidth={1.6} />
          </button>
        </div>
      </div>

      {/* Warning banner for oversized presets or low DPI */}
      {warnings.length > 0 && (
        <div
          className="flex w-full flex-col gap-1.5 rounded-[6px] border px-3 py-2 text-[11px]"
          style={{
            maxWidth: displayW,
            backgroundColor: 'var(--warn-surface)',
            borderColor: 'var(--warn-border)',
            color: 'var(--warn)',
          }}
        >
          {warnings.map((w) => (
            <div key={w.id} className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.7} />
                <span>{w.message}</span>
              </span>
              {w.kind === 'oversized-preset' && (
                <div className="flex items-center gap-1.5">
                  {w.canRotateToFit && (
                    <button
                      type="button"
                      onClick={() =>
                        onSetPageOrientation(
                          page.pageIndex,
                          page.orientation === 'portrait' ? 'landscape' : 'portrait'
                        )
                      }
                      className="rounded-[4px] border px-1.5 py-0.5 text-[10px] font-medium"
                      style={{ borderColor: 'var(--warn-border)', backgroundColor: 'var(--surface)', color: 'var(--ink)' }}
                    >
                      Rotate page
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSwitchPhotoToAuto(w.photoId)}
                    className="rounded-[4px] border px-1.5 py-0.5 text-[10px] font-medium"
                    style={{ borderColor: 'var(--warn-border)', backgroundColor: 'var(--surface)', color: 'var(--ink)' }}
                  >
                    Switch to Auto-fit
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Paper sheet canvas with studio registration corner ticks */}
      <div className="sf-sheet-frame relative p-[7px]">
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
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ width: displayW, height: displayH, display: 'block', cursor: 'pointer' }}
          />
        </div>
      </div>
    </section>
  );
}

interface SheetWorkspaceProps {
  pages: PageLayout[];
  photosById: Map<string, PhotoItem>;
  imagesById: Map<string, HTMLImageElement>;
  style: SheetStyle;
  warnings: LayoutWarning[];
  selectedPhotoId: string | null;
  imageVersion: number;
  hasPhotos: boolean;
  showSafeAreaGuide: boolean;
  onSelectPhoto: (id: string | null) => void;
  onSetPageOrientation: (pageIndex: number, orientation: Orientation) => void;
  onSwitchPhotoToAuto: (photoId: string) => void;
  onPanPhoto: (photoId: string, panX: number, panY: number) => void;
  onPanCommit: () => void;
  onExportPage: (pageIndex: number) => void;
  onDropFiles: (files: FileList) => void;
}

export function SheetWorkspace({
  pages,
  photosById,
  imagesById,
  style,
  warnings,
  selectedPhotoId,
  imageVersion,
  hasPhotos,
  showSafeAreaGuide,
  onSelectPhoto,
  onSetPageOrientation,
  onSwitchPhotoToAuto,
  onPanPhoto,
  onPanCommit,
  onExportPage,
  onDropFiles,
}: SheetWorkspaceProps) {
  return (
    <main
      className="sf-cutting-mat flex-1 overflow-y-auto px-6 py-6"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          e.preventDefault();
          onDropFiles(e.dataTransfer.files);
        }
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onSelectPhoto(null);
      }}
    >
      <div className="mx-auto flex max-w-[900px] flex-col items-center gap-8 pb-20">
        {!hasPhotos ? (
          <div className="flex flex-col items-center gap-3">
            <SheetPageCard
              page={pages[0]}
              photosById={photosById}
              imagesById={imagesById}
              style={style}
              warnings={[]}
              selectedPhotoId={null}
              imageVersion={imageVersion}
              showSafeAreaGuide={showSafeAreaGuide}
              onSelectPhoto={onSelectPhoto}
              onSetPageOrientation={onSetPageOrientation}
              onSwitchPhotoToAuto={onSwitchPhotoToAuto}
              onPanPhoto={onPanPhoto}
              onPanCommit={onPanCommit}
              onExportPage={onExportPage}
            />
            <div
              className="flex items-center gap-2 rounded-full border px-3 py-1 text-[12px]"
              style={{
                borderColor: 'var(--border)',
                backgroundColor: 'var(--surface)',
                color: 'var(--ink-muted)',
              }}
            >
              <Upload className="h-3.5 w-3.5" strokeWidth={1.6} />
              <span>Drag photos anywhere onto the sheet or use the left rail</span>
            </div>
          </div>
        ) : (
          pages.map((page) => (
            <SheetPageCard
              key={`${page.pageIndex}-${page.orientation}`}
              page={page}
              photosById={photosById}
              imagesById={imagesById}
              style={style}
              warnings={warnings.filter((w) => w.pageIndex === page.pageIndex)}
              selectedPhotoId={selectedPhotoId}
              imageVersion={imageVersion}
              showSafeAreaGuide={showSafeAreaGuide}
              onSelectPhoto={onSelectPhoto}
              onSetPageOrientation={onSetPageOrientation}
              onSwitchPhotoToAuto={onSwitchPhotoToAuto}
              onPanPhoto={onPanPhoto}
              onPanCommit={onPanCommit}
              onExportPage={onExportPage}
            />
          ))
        )}
      </div>
    </main>
  );
}
