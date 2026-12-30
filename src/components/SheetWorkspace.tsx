import {
  AlertTriangle,
  Download,
  Hand,
  HelpCircle,
  LocateFixed,
  Maximize,
  Minus,
  Plus,
  RectangleHorizontal,
  RectangleVertical,
  Ruler,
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
  showRulers: boolean;
  maxDisplayWidth: number;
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
const RULER_THICKNESS = 20;

function clampZoom(z: number): number {
  return Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z)) * 100) / 100;
}

function getRulerStepMm(pxPerMm: number): { major: number; minor: number } {
  if (pxPerMm >= 4.5) return { major: 10, minor: 5 };
  if (pxPerMm >= 2.1) return { major: 20, minor: 5 };
  if (pxPerMm >= 1.1) return { major: 50, minor: 10 };
  return { major: 100, minor: 20 };
}

function MillimeterRuler({
  axis,
  lengthMm,
  lengthPx,
  marginMm,
}: {
  axis: 'horizontal' | 'vertical';
  lengthMm: number;
  lengthPx: number;
  marginMm: number;
}) {
  const pxPerMm = lengthPx / Math.max(lengthMm, 1);
  const { major, minor } = getRulerStepMm(pxPerMm);
  const ticks: { mm: number; pos: number; isMajor: boolean }[] = [];

  for (let mm = 0; mm <= lengthMm + 0.01; mm += minor) {
    const clampedMm = Math.min(mm, lengthMm);
    const isMajor = Math.abs(clampedMm % major) < 0.01;
    ticks.push({ mm: Math.round(clampedMm), pos: clampedMm * pxPerMm, isMajor });
  }

  const marginPx = Math.min(marginMm * pxPerMm, lengthPx / 2);

  if (axis === 'horizontal') {
    return (
      <svg
        width={lengthPx}
        height={RULER_THICKNESS}
        viewBox={`0 0 ${lengthPx} ${RULER_THICKNESS}`}
        className="block overflow-visible"
        aria-hidden="true"
      >
        {/* Margin highlight bands */}
        {marginPx > 0 && (
          <>
            <rect x={0} y={0} width={marginPx} height={RULER_THICKNESS} fill="var(--accent-surface)" />
            <rect
              x={Math.max(0, lengthPx - marginPx)}
              y={0}
              width={marginPx}
              height={RULER_THICKNESS}
              fill="var(--accent-surface)"
            />
          </>
        )}
        <line
          x1={0}
          y1={RULER_THICKNESS - 0.5}
          x2={lengthPx}
          y2={RULER_THICKNESS - 0.5}
          stroke="var(--border)"
          strokeWidth={1}
        />
        {ticks.map((t) => (
          <g key={t.mm}>
            <line
              x1={t.pos}
              y1={t.isMajor ? RULER_THICKNESS - 8 : RULER_THICKNESS - 4}
              x2={t.pos}
              y2={RULER_THICKNESS}
              stroke={t.isMajor ? 'var(--ink-muted)' : 'var(--border-strong)'}
              strokeWidth={1}
            />
            {t.isMajor && t.pos < lengthPx - 14 && (
              <text
                x={t.pos + 2}
                y={9}
                fill="var(--ink-muted)"
                fontSize={9}
                fontFamily="var(--font-mono)"
              >
                {t.mm}
              </text>
            )}
          </g>
        ))}
      </svg>
    );
  }

  return (
    <svg
      width={RULER_THICKNESS}
      height={lengthPx}
      viewBox={`0 0 ${RULER_THICKNESS} ${lengthPx}`}
      className="block overflow-visible"
      aria-hidden="true"
    >
      {marginPx > 0 && (
        <>
          <rect x={0} y={0} width={RULER_THICKNESS} height={marginPx} fill="var(--accent-surface)" />
          <rect
            x={0}
            y={Math.max(0, lengthPx - marginPx)}
            width={RULER_THICKNESS}
            height={marginPx}
            fill="var(--accent-surface)"
          />
        </>
      )}
      <line
        x1={RULER_THICKNESS - 0.5}
        y1={0}
        x2={RULER_THICKNESS - 0.5}
        y2={lengthPx}
        stroke="var(--border)"
        strokeWidth={1}
      />
      {ticks.map((t) => (
        <g key={t.mm}>
          <line
            x1={t.isMajor ? RULER_THICKNESS - 8 : RULER_THICKNESS - 4}
            y1={t.pos}
            x2={RULER_THICKNESS}
            y2={t.pos}
            stroke={t.isMajor ? 'var(--ink-muted)' : 'var(--border-strong)'}
            strokeWidth={1}
          />
          {t.isMajor && t.pos < lengthPx - 14 && (
            <text
              x={9}
              y={t.pos + 3}
              fill="var(--ink-muted)"
              fontSize={9}
              fontFamily="var(--font-mono)"
              transform={`rotate(-90 9 ${t.pos + 3})`}
              textAnchor="end"
            >
              {t.mm}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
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
  showRulers,
  maxDisplayWidth,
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

  const baseScale = Math.min(maxDisplayWidth / page.sheetWidthMm, MAX_DISPLAY_HEIGHT / page.sheetHeightMm);
  const scale = baseScale * zoom;
  const displayW = Math.round(page.sheetWidthMm * scale);
  const displayH = Math.round(page.sheetHeightMm * scale);
  const headerMaxW = Math.max(displayW + (showRulers ? RULER_THICKNESS + 6 : 0), 240);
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
      {/* Quiet page header strip */}
      <div
        className="flex w-full flex-wrap items-center justify-between gap-2 px-1"
        style={{ maxWidth: headerMaxW }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="font-mono-tabular shrink-0 rounded-[4px] border px-1.5 py-0.5 text-[10px] font-medium"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--ink-secondary)',
            }}
          >
            Proof {String(page.pageIndex + 1).padStart(2, '0')}
          </span>
          <span className="font-mono-tabular truncate text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            {getPaperShortName(style.paperId)} · {formatMm(page.sheetWidthMm)} × {formatMm(page.sheetHeightMm)} mm · {page.placements.length}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <div
            className="sf-segmented flex items-center"
            role="group"
            aria-label={`Orientation for page ${page.pageIndex + 1}`}
          >
            <button
              type="button"
              onClick={() => onSetPageOrientation(page.pageIndex, 'portrait')}
              title="Set this page to Portrait"
              aria-label={`Set page ${page.pageIndex + 1} to Portrait`}
              aria-pressed={page.orientation === 'portrait'}
              data-active={page.orientation === 'portrait' || undefined}
              className="sf-segmented-btn sf-transition flex h-6 w-6 items-center justify-center"
            >
              <RectangleVertical className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onSetPageOrientation(page.pageIndex, 'landscape')}
              title="Set this page to Landscape"
              aria-label={`Set page ${page.pageIndex + 1} to Landscape`}
              aria-pressed={page.orientation === 'landscape'}
              data-active={page.orientation === 'landscape' || undefined}
              className="sf-segmented-btn sf-transition flex h-6 w-6 items-center justify-center"
            >
              <RectangleHorizontal className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onExportPage(page.pageIndex)}
            disabled={page.placements.length === 0}
            title={`Export page ${page.pageIndex + 1}`}
            aria-label={`Export page ${page.pageIndex + 1}`}
            className="sf-btn-ghost sf-transition flex h-7 w-7 items-center justify-center disabled:opacity-35"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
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
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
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

      {/* Paper sheet canvas with optional live mm rulers & registration corner ticks */}
      <div className="inline-flex flex-col">
        {showRulers && (
          <div className="mb-1 flex items-end" style={{ paddingLeft: RULER_THICKNESS + 11 }}>
            <MillimeterRuler
              axis="horizontal"
              lengthMm={page.sheetWidthMm}
              lengthPx={displayW}
              marginMm={style.marginMm}
            />
          </div>
        )}
        <div className="flex items-start">
          {showRulers && (
            <div className="mr-1" style={{ paddingTop: 7 }}>
              <MillimeterRuler
                axis="vertical"
                lengthMm={page.sheetHeightMm}
                lengthPx={displayH}
                marginMm={style.marginMm}
              />
            </div>
          )}
          <div className="sf-sheet-frame relative p-[7px]">
            <div
              className="paper-sheet-shadow overflow-hidden rounded-[2px] border"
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
  showRulers: boolean;
  onToggleRulers: () => void;
  onSelectPhoto: (id: string | null) => void;
  onSetPageOrientation: (pageIndex: number, orientation: Orientation) => void;
  onSwitchPhotoToAuto: (photoId: string) => void;
  onPanPhoto: (photoId: string, panX: number, panY: number) => void;
  onPanCommit: () => void;
  onExportPage: (pageIndex: number) => void;
  onDropFiles: (files: FileList) => void;
}

const SHORTCUTS = [
  { group: 'Canvas & view', items: [
    { keys: ['Space', 'Drag'], label: 'Pan print view' },
    { keys: ['H'], label: 'Toggle hand tool' },
    { keys: ['Ctrl', '+/-'], label: 'Zoom in / out' },
    { keys: ['Ctrl', '0'], label: 'Reset zoom & center' },
  ]},
  { group: 'Selected photo', items: [
    { keys: ['R'], label: 'Rotate 90°' },
    { keys: ['Alt', '↑/↓'], label: 'Reorder in tray' },
    { keys: ['Del'], label: 'Remove photo' },
    { keys: ['Ctrl', 'Z'], label: 'Undo / Redo' },
  ]},
];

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
  showRulers,
  onToggleRulers,
  onSelectPhoto,
  onSetPageOrientation,
  onSwitchPhotoToAuto,
  onPanPhoto,
  onPanCommit,
  onExportPage,
  onDropFiles,
}: SheetWorkspaceProps) {
  const viewportRef = useRef<HTMLElement>(null);
  const hudRef = useRef<HTMLDivElement>(null);
  const [viewportWidth, setViewportWidth] = useState(1140);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [handMode, setHandMode] = useState(false);
  const [spacePressed, setSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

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

  // Measure workspace width so sheets auto-fit cleanly on narrow viewports
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const update = () => setViewportWidth(el.clientWidth);
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const effectiveMaxDisplayWidth = Math.min(
    MAX_DISPLAY_WIDTH,
    Math.max(240, viewportWidth - (showRulers ? 82 : 48))
  );

  // Close shortcuts popover on outside click
  useEffect(() => {
    if (!shortcutsOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (hudRef.current && !hudRef.current.contains(e.target as Node)) {
        setShortcutsOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [shortcutsOpen]);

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
        effectiveMaxDisplayWidth / firstPage.sheetWidthMm,
        MAX_DISPLAY_HEIGHT / firstPage.sheetHeightMm
      );
      const baseW = firstPage.sheetWidthMm * baseScale;
      const baseH = firstPage.sheetHeightMm * baseScale;
      const availW = Math.max(200, el.clientWidth - (showRulers ? 104 : 72));
      const availH = Math.max(200, el.clientHeight - 120);
      const fitZoom = clampZoom(Math.min(availW / baseW, availH / baseH));
      setZoom(fitZoom);
    } else {
      setZoom(1);
    }
    setPan({ x: 0, y: 0 });
    el?.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pages, effectiveMaxDisplayWidth, showRulers]);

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

  // Workspace keyboard shortcuts: Space, H, ?, Ctrl/Cmd +/-/0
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
      } else if (e.key === '?' && !mod && !e.altKey) {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setShortcutsOpen(false);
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
        className="sf-cutting-mat h-full w-full overflow-auto px-3 py-5 select-none sm:px-6 sm:py-6"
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
                showRulers={showRulers}
                maxDisplayWidth={effectiveMaxDisplayWidth}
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
                className="flex items-center gap-2 rounded-[6px] border px-3 py-1.5 text-[12px]"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--surface)',
                  color: 'var(--ink-muted)',
                }}
              >
                <Upload className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                <span>Drop photos onto the sheet or browse from the left rail</span>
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
                showRulers={showRulers}
                maxDisplayWidth={effectiveMaxDisplayWidth}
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

      {/* Floating Zoom, Pan, Ruler & Shortcuts HUD */}
      <div
        ref={hudRef}
        data-zoom-hud="true"
        role="toolbar"
        aria-label="Print view zoom and pan controls"
        className="sf-floating-dock absolute bottom-4 right-4 z-20 flex items-center gap-0.5 p-1"
      >
        <button
          type="button"
          aria-pressed={handMode}
          data-active={panModeActive || undefined}
          onClick={() => setHandMode((m) => !m)}
          title={handMode ? 'Hand pan tool active (H or Space+drag)' : 'Pan print view (H or Space+drag)'}
          aria-label="Toggle pan tool"
          className="sf-btn-ghost sf-transition flex h-7 w-7 items-center justify-center"
        >
          <Hand className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-pressed={showRulers}
          data-active={showRulers || undefined}
          onClick={onToggleRulers}
          title={showRulers ? 'Hide millimeter rulers' : 'Show millimeter rulers'}
          aria-label="Toggle millimeter rulers"
          className="sf-btn-ghost sf-transition flex h-7 w-7 items-center justify-center"
        >
          <Ruler className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
        </button>

        <div className="mx-0.5 h-4 w-px" style={{ backgroundColor: 'var(--border-subtle)' }} aria-hidden="true" />

        <button
          type="button"
          disabled={zoom <= MIN_ZOOM}
          onClick={handleZoomOut}
          title="Zoom out (Ctrl+-)"
          aria-label="Zoom out"
          className="sf-btn-ghost sf-transition flex h-7 w-7 items-center justify-center disabled:opacity-35"
        >
          <Minus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={handleResetView}
          title="Reset to 100% and center (Ctrl+0)"
          aria-label={`Zoom level ${Math.round(zoom * 100)} percent, click to reset`}
          data-active={zoom !== 1 || undefined}
          className="sf-btn-ghost sf-transition font-mono-tabular flex h-7 min-w-[46px] items-center justify-center px-1.5 text-[11px] font-medium"
        >
          {Math.round(zoom * 100)}%
        </button>

        <button
          type="button"
          disabled={zoom >= MAX_ZOOM}
          onClick={handleZoomIn}
          title="Zoom in (Ctrl++)"
          aria-label="Zoom in"
          className="sf-btn-ghost sf-transition flex h-7 w-7 items-center justify-center disabled:opacity-35"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
        </button>

        <div className="mx-0.5 h-4 w-px" style={{ backgroundColor: 'var(--border-subtle)' }} aria-hidden="true" />

        <button
          type="button"
          onClick={handleFitToView}
          title="Fit sheet to viewport"
          aria-label="Fit sheet to viewport"
          className="sf-btn-ghost sf-transition flex h-7 items-center gap-1 px-2 text-[11px] font-medium"
        >
          <Maximize className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
          <span className="hidden sm:inline">Fit</span>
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
            className="sf-btn-ghost sf-transition flex h-7 w-7 items-center justify-center"
            style={{ color: 'var(--accent)' }}
          >
            <LocateFixed className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          </button>
        )}

        <div className="relative">
          <button
            type="button"
            aria-expanded={shortcutsOpen}
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts (?)"
            data-active={shortcutsOpen || undefined}
            onClick={() => setShortcutsOpen((v) => !v)}
            className="sf-btn-ghost sf-transition flex h-7 w-7 items-center justify-center"
          >
            <HelpCircle className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          </button>

          {shortcutsOpen && (
            <div
              role="dialog"
              aria-label="Keyboard shortcuts"
              className="sf-floating-dock absolute bottom-full right-0 mb-2 flex w-[252px] flex-col gap-3 p-3"
            >
              {SHORTCUTS.map((section, idx) => (
                <div
                  key={section.group}
                  className={idx > 0 ? 'border-t pt-2.5' : undefined}
                  style={idx > 0 ? { borderColor: 'var(--border-subtle)' } : undefined}
                >
                  <div className="sf-label mb-1.5">{section.group}</div>
                  <div className="flex flex-col gap-1.5">
                    {section.items.map((item) => (
                      <div key={item.label} className="flex items-center justify-between gap-2 text-[11px]">
                        <span style={{ color: 'var(--ink-secondary)' }}>{item.label}</span>
                        <span className="flex items-center gap-1">
                          {item.keys.map((k) => (
                            <kbd key={k} className="sf-keycap">
                              {k}
                            </kbd>
                          ))}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
