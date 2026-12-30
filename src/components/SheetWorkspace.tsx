import {
  AlertTriangle,
  Download,
  Hand,
  LocateFixed,
  Maximize,
  Minus,
  Plus,
  RectangleHorizontal,
  RectangleVertical,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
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
  zoom: number;
  canvasPanMode: boolean;
  onSelectPhoto: (id: string | null) => void;
  onSetPageOrientation: (pageIndex: number, orientation: Orientation) => void;
  onSwitchPhotoToAuto: (photoId: string) => void;
  onPanPhoto: (photoId: string, panX: number, panY: number) => void;
  onPanCommit: () => void;
  onExportPage: (pageIndex: number) => void;
}

const MAX_DISPLAY_WIDTH = 660;
const MAX_DISPLAY_HEIGHT = 760;
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.25;
const MAX_CANVAS_BACKING_PX = 3200;

function clampZoom(z: number): number {
  return Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z)) * 100) / 100;
}

function SheetPageCard({
  page,
  photosById,
  imagesById,
  style,
  warnings,
  selectedPhotoId,
  imageVersion,
  showSafeAreaGuide,
  zoom,
  canvasPanMode,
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

  const baseScale = Math.min(MAX_DISPLAY_WIDTH / page.sheetWidthMm, MAX_DISPLAY_HEIGHT / page.sheetHeightMm);
  const scale = baseScale * zoom;
  const displayW = Math.round(page.sheetWidthMm * scale);
  const displayH = Math.round(page.sheetHeightMm * scale);
  const headerMaxW = Math.max(displayW, 280);
  const oversizedIds = new Set(warnings.filter((w) => w.kind === 'oversized-preset').map((w) => w.photoId));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const maxDprForBudget = MAX_CANVAS_BACKING_PX / Math.max(displayW, displayH, 1);
    const effectiveDpr = Math.min(dpr, maxDprForBudget);
    renderPageToCanvas(canvas, page, photosById, imagesById, style, {
      pxPerMm: scale * effectiveDpr,
      selectedPhotoId,
      showWarnings: true,
      oversizedPhotoIds: oversizedIds,
      showSafeAreaGuide,
    });
  }, [page, photosById, imagesById, style, scale, displayW, displayH, selectedPhotoId, imageVersion, warnings, showSafeAreaGuide]);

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
    if (canvasPanMode || e.button !== 0) return;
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
        style={{ maxWidth: headerMaxW }}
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
            data-sheet-canvas="true"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{
              width: displayW,
              height: displayH,
              display: 'block',
              cursor: canvasPanMode ? 'inherit' : 'pointer',
            }}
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
  const viewportRef = useRef<HTMLElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [handMode, setHandMode] = useState(false);
  const [spacePressed, setSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);

  const canvasPanRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    initialPanX: number;
    initialPanY: number;
    moved: boolean;
  } | null>(null);
  const suppressNextClickRef = useRef(false);

  const panModeActive = handMode || spacePressed;
  const hasPanOffset = pan.x !== 0 || pan.y !== 0;

  const handleZoomIn = useCallback(() => {
    setZoom((z) => clampZoom(z + ZOOM_STEP));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoom((z) => clampZoom(z - ZOOM_STEP));
  }, []);

  const handleResetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    viewportRef.current?.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, []);

  const handleFitToView = useCallback(() => {
    const el = viewportRef.current;
    const firstPage = pages[0];
    if (el && firstPage) {
      const baseScale = Math.min(
        MAX_DISPLAY_WIDTH / firstPage.sheetWidthMm,
        MAX_DISPLAY_HEIGHT / firstPage.sheetHeightMm
      );
      const baseW = firstPage.sheetWidthMm * baseScale;
      const baseH = firstPage.sheetHeightMm * baseScale;
      const availW = Math.max(200, el.clientWidth - 88);
      const availH = Math.max(200, el.clientHeight - 120);
      const fitZoom = clampZoom(Math.min(availW / baseW, availH / baseH));
      setZoom(fitZoom);
    } else {
      setZoom(1);
    }
    setPan({ x: 0, y: 0 });
    el?.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pages]);

  // Ctrl/Cmd + Wheel smooth zoom inside print view
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const delta = -e.deltaY * 0.0015;
      setZoom((z) => clampZoom(z + delta));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // Workspace keyboard shortcuts: Space (temporary hand), H (hand toggle), Ctrl/Cmd +/-/0
  useEffect(() => {
    const isEditable = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      if (!el) return false;
      return (
        Boolean(document.querySelector('dialog[open]')) ||
        Boolean(el.closest('dialog')) ||
        el.tagName === 'INPUT' ||
        el.tagName === 'TEXTAREA' ||
        el.tagName === 'SELECT' ||
        el.isContentEditable
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditable(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        handleZoomIn();
      } else if (mod && e.key === '-') {
        e.preventDefault();
        handleZoomOut();
      } else if (mod && e.key === '0') {
        e.preventDefault();
        handleResetView();
      } else if (e.code === 'Space' && !e.repeat && !mod && !e.altKey) {
        e.preventDefault();
        setSpacePressed(true);
      } else if (e.key.toLowerCase() === 'h' && !mod && !e.altKey && !e.shiftKey) {
        e.preventDefault();
        setHandMode((m) => !m);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
      }
    };

    const onBlur = () => {
      setSpacePressed(false);
      setIsPanning(false);
      canvasPanRef.current = null;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [handleZoomIn, handleZoomOut, handleResetView]);

  const handleWorkspacePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-zoom-hud]')) return;

    const isMiddleButton = e.button === 1;
    const isInteractiveTarget = Boolean(
      target?.closest('button, a, input, select, [data-sheet-canvas]')
    );
    const shouldPan =
      isMiddleButton ||
      (e.button === 0 && (panModeActive || !isInteractiveTarget));

    if (!shouldPan) return;

    if (isMiddleButton) e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    canvasPanRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      initialPanX: pan.x,
      initialPanY: pan.y,
      moved: false,
    };
    setIsPanning(true);
  };

  const handleWorkspacePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = canvasPanRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      drag.moved = true;
    }
    if (drag.moved) {
      setPan({
        x: Math.round(drag.initialPanX + dx),
        y: Math.round(drag.initialPanY + dy),
      });
    }
  };

  const handleWorkspacePointerUp = (e: React.PointerEvent<HTMLElement>) => {
    const drag = canvasPanRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (drag.moved) {
      suppressNextClickRef.current = true;
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    canvasPanRef.current = null;
    setIsPanning(false);
  };

  const workspaceCursor = isPanning ? 'grabbing' : panModeActive ? 'grab' : undefined;

  return (
    <div className="relative flex min-h-0 flex-1 overflow-hidden">
      <main
        ref={viewportRef}
        className="sf-cutting-mat h-full w-full overflow-auto px-6 py-6 select-none"
        style={{ cursor: workspaceCursor }}
        onPointerDown={handleWorkspacePointerDown}
        onPointerMove={handleWorkspacePointerMove}
        onPointerUp={handleWorkspacePointerUp}
        onPointerCancel={handleWorkspacePointerUp}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            e.preventDefault();
            onDropFiles(e.dataTransfer.files);
          }
        }}
        onClick={(e) => {
          if (suppressNextClickRef.current) {
            suppressNextClickRef.current = false;
            return;
          }
          if (e.target === e.currentTarget) onSelectPhoto(null);
        }}
      >
        <div
          className="mx-auto flex min-w-max flex-col items-center gap-8 pb-24"
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0)`,
          }}
        >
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
                zoom={zoom}
                canvasPanMode={panModeActive}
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
                zoom={zoom}
                canvasPanMode={panModeActive}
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

      {/* Floating Zoom & Pan HUD */}
      <div
        data-zoom-hud="true"
        role="toolbar"
        aria-label="Print view zoom and pan controls"
        className="absolute bottom-4 right-4 z-20 flex items-center gap-1 rounded-[8px] border p-1 paper-sheet-shadow"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
        }}
      >
        <button
          type="button"
          aria-pressed={handMode}
          onClick={() => setHandMode((m) => !m)}
          title={handMode ? 'Hand pan tool active (H or Space+drag)' : 'Pan print view (H or Space+drag)'}
          aria-label="Toggle pan tool"
          className="flex h-7 w-7 items-center justify-center rounded-[5px] border sf-transition"
          style={{
            backgroundColor: panModeActive ? 'var(--accent-surface)' : 'transparent',
            borderColor: panModeActive ? 'var(--accent-border)' : 'transparent',
            color: panModeActive ? 'var(--accent)' : 'var(--ink-muted)',
          }}
        >
          <Hand className="h-3.5 w-3.5" strokeWidth={1.7} />
        </button>

        <div className="h-4 w-px" style={{ backgroundColor: 'var(--border)' }} />

        <button
          type="button"
          disabled={zoom <= MIN_ZOOM}
          onClick={handleZoomOut}
          title="Zoom out (Ctrl+-)"
          aria-label="Zoom out"
          className="flex h-7 w-7 items-center justify-center rounded-[5px] sf-transition disabled:opacity-35"
          style={{ color: 'var(--ink)' }}
        >
          <Minus className="h-3.5 w-3.5" strokeWidth={1.7} />
        </button>

        <button
          type="button"
          onClick={handleResetView}
          title="Reset to 100% and center (Ctrl+0)"
          aria-label={`Zoom level ${Math.round(zoom * 100)} percent, click to reset`}
          className="font-mono-tabular flex h-7 min-w-[46px] items-center justify-center rounded-[5px] px-1.5 text-[11px] font-medium sf-transition"
          style={{
            backgroundColor: zoom !== 1 ? 'var(--accent-surface)' : 'var(--surface-subtle)',
            color: zoom !== 1 ? 'var(--accent)' : 'var(--ink)',
          }}
        >
          {Math.round(zoom * 100)}%
        </button>

        <button
          type="button"
          disabled={zoom >= MAX_ZOOM}
          onClick={handleZoomIn}
          title="Zoom in (Ctrl++)"
          aria-label="Zoom in"
          className="flex h-7 w-7 items-center justify-center rounded-[5px] sf-transition disabled:opacity-35"
          style={{ color: 'var(--ink)' }}
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={1.7} />
        </button>

        <div className="h-4 w-px" style={{ backgroundColor: 'var(--border)' }} />

        <button
          type="button"
          onClick={handleFitToView}
          title="Fit sheet to viewport"
          aria-label="Fit sheet to viewport"
          className="flex h-7 items-center gap-1 rounded-[5px] px-2 text-[11px] font-medium sf-transition"
          style={{ color: 'var(--ink-muted)' }}
        >
          <Maximize className="h-3 w-3" strokeWidth={1.7} />
          <span>Fit</span>
        </button>

        {hasPanOffset && (
          <button
            type="button"
            onClick={() => {
              setPan({ x: 0, y: 0 });
              viewportRef.current?.scrollTo({ top: 0, left: 0, behavior: 'auto' });
            }}
            title="Recenter sheet"
            aria-label="Recenter sheet"
            className="flex h-7 w-7 items-center justify-center rounded-[5px] sf-transition"
            style={{ color: 'var(--accent)' }}
          >
            <LocateFixed className="h-3.5 w-3.5" strokeWidth={1.7} />
          </button>
        )}
      </div>
    </div>
  );
}
