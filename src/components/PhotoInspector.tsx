import {
  CopyPlus,
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  LayoutGrid,
  Maximize2,
  RotateCw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PRINT_PRESET_LIST } from '../core/paper';
import type { PhotoItem, PrintPresetId } from '../core/types';

interface PhotoInspectorProps {
  photo: PhotoItem;
  fillSheetInfo: { totalPerSheet: number; addCount: number };
  offsetForRail?: boolean;
  onUpdate: (patch: Partial<PhotoItem>) => void;
  onRotate: () => void;
  onDuplicate: (count: number) => void;
  onDelete: () => void;
  onClose: () => void;
}

export function PhotoInspector({
  photo,
  fillSheetInfo,
  offsetForRail = true,
  onUpdate,
  onRotate,
  onDuplicate,
  onDelete,
  onClose,
}: PhotoInspectorProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const dockRef = useRef<HTMLDivElement>(null);

  const presetValue = photo.sizeMode === 'preset' && photo.printPreset ? photo.printPreset : 'auto';
  const hasSecondaryAdjustments =
    Boolean(photo.flipH) ||
    Boolean(photo.flipV) ||
    (photo.straightenDeg ?? 0) !== 0 ||
    (photo.fitMode === 'cover' && (photo.cropZoom !== 1 || photo.cropPan.x !== 0 || photo.cropPan.y !== 0)) ||
    (photo.sizeMode === 'auto' && photo.sizeWeight !== 1);

  useEffect(() => {
    if (!moreOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [moreOpen]);

  return (
    <div
      ref={dockRef}
      role="toolbar"
      aria-label={`Selected photo controls for ${photo.filename}`}
      className={`sf-floating-dock fixed bottom-4 z-20 flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-1.5 px-2 py-1.5 ${
        offsetForRail ? 'left-1/2 lg:left-[calc(50%+150px)]' : 'left-1/2'
      }`}
    >
      {/* Filename */}
      <span
        className="hidden max-w-[132px] truncate pl-1.5 text-[12px] font-medium md:inline"
        title={photo.filename}
      >
        {photo.filename}
      </span>

      <div
        className="hidden h-4 w-px md:block"
        style={{ backgroundColor: 'var(--border-subtle)' }}
        aria-hidden="true"
      />

      {/* Preset selector */}
      <select
        aria-label="Photo size preset"
        value={presetValue}
        onChange={(e) => {
          const val = e.target.value;
          if (val === 'auto') onUpdate({ sizeMode: 'auto', printPreset: undefined });
          else onUpdate({ sizeMode: 'preset', printPreset: val as PrintPresetId });
        }}
        className="sf-control sf-transition h-7 px-2 text-[11px] font-medium"
      >
        <option value="auto">Auto-fit</option>
        {PRINT_PRESET_LIST.map((p) => (
          <option key={p.id} value={p.id}>
            {p.shortLabel}
          </option>
        ))}
      </select>

      {/* Full / Crop segmented toggle */}
      <div className="sf-segmented flex items-center" role="group" aria-label="Fit mode">
        <button
          type="button"
          onClick={() => onUpdate({ fitMode: 'contain' })}
          aria-pressed={photo.fitMode === 'contain'}
          data-active={photo.fitMode === 'contain' || undefined}
          title="Show full photo"
          className="sf-segmented-btn sf-transition flex h-6 items-center gap-1 px-2 text-[11px] font-medium"
        >
          <Maximize2 className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
          <span className="hidden sm:inline">Full</span>
        </button>
        <button
          type="button"
          onClick={() => onUpdate({ fitMode: 'cover' })}
          aria-pressed={photo.fitMode === 'cover'}
          data-active={photo.fitMode === 'cover' || undefined}
          title="Crop to fill (drag on sheet to pan)"
          className="sf-segmented-btn sf-transition flex h-6 items-center gap-1 px-2 text-[11px] font-medium"
        >
          <Crop className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
          <span className="hidden sm:inline">Crop</span>
        </button>
      </div>

      {/* Primary quick actions */}
      <button
        type="button"
        onClick={onRotate}
        title="Rotate 90° clockwise (R)"
        aria-label="Rotate 90 degrees clockwise"
        className="sf-btn-ghost sf-transition flex h-7 w-7 items-center justify-center"
      >
        <RotateCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={() => onDuplicate(1)}
        title="Duplicate photo (×1)"
        aria-label="Duplicate photo"
        className="sf-btn-ghost sf-transition flex h-7 items-center gap-1 px-1.5 text-[11px] font-medium"
      >
        <CopyPlus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
        <span className="font-mono-tabular">×1</span>
      </button>

      {/* Progressive disclosure popover for Fine Adjustments */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setMoreOpen((v) => !v)}
          aria-expanded={moreOpen}
          aria-label="More photo adjustments"
          title="Size weight, crop zoom, flip, straighten"
          data-active={moreOpen || undefined}
          className="sf-btn-ghost sf-transition relative flex h-7 items-center gap-1 px-2 text-[11px] font-medium"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          <span className="hidden sm:inline">Adjust</span>
          {hasSecondaryAdjustments && !moreOpen && (
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: 'var(--accent)' }}
              aria-hidden="true"
            />
          )}
        </button>

        {moreOpen && (
          <div
            className="sf-floating-dock absolute bottom-full right-0 mb-2 flex w-[256px] flex-col gap-3 p-3"
            role="dialog"
            aria-label="Photo fine adjustments"
          >
            {photo.sizeMode === 'auto' && (
              <label className="flex flex-col gap-1.5">
                <span className="flex items-center justify-between">
                  <span className="sf-label">Size weight</span>
                  <span className="font-mono-tabular text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                    {photo.sizeWeight.toFixed(1)}×
                  </span>
                </span>
                <input
                  type="range"
                  min={0.5}
                  max={3}
                  step={0.1}
                  value={photo.sizeWeight}
                  aria-label="Selected photo size weight"
                  onChange={(e) => onUpdate({ sizeWeight: Number(e.target.value) })}
                  className="sf-range w-full"
                />
              </label>
            )}

            {photo.fitMode === 'cover' && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="sf-label">Crop zoom</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                      {photo.cropZoom.toFixed(2)}×
                    </span>
                    {(photo.cropZoom !== 1 || photo.cropPan.x !== 0 || photo.cropPan.y !== 0) && (
                      <button
                        type="button"
                        onClick={() => onUpdate({ cropPan: { x: 0, y: 0 }, cropZoom: 1 })}
                        className="text-[11px] font-medium hover:underline"
                        style={{ color: 'var(--accent)' }}
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={photo.cropZoom}
                  aria-label="Crop zoom"
                  onChange={(e) => onUpdate({ cropZoom: Number(e.target.value) })}
                  className="sf-range w-full"
                />
              </div>
            )}

            {/* Flip H / V */}
            <div className="flex items-center justify-between">
              <span className="sf-label">Flip</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onUpdate({ flipH: !photo.flipH })}
                  aria-pressed={Boolean(photo.flipH)}
                  data-active={Boolean(photo.flipH) || undefined}
                  title="Flip horizontal"
                  aria-label="Flip horizontal"
                  className="sf-btn-ghost sf-transition flex h-7 items-center gap-1 border px-2 text-[11px] font-medium"
                  style={photo.flipH ? undefined : { borderColor: 'var(--border)' }}
                >
                  <FlipHorizontal2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  <span>Horizontal</span>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdate({ flipV: !photo.flipV })}
                  aria-pressed={Boolean(photo.flipV)}
                  data-active={Boolean(photo.flipV) || undefined}
                  title="Flip vertical"
                  aria-label="Flip vertical"
                  className="sf-btn-ghost sf-transition flex h-7 items-center gap-1 border px-2 text-[11px] font-medium"
                  style={photo.flipV ? undefined : { borderColor: 'var(--border)' }}
                >
                  <FlipVertical2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  <span>Vertical</span>
                </button>
              </div>
            </div>

            {/* Straighten / Tilt */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="sf-label">Straighten</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono-tabular text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                    {(photo.straightenDeg ?? 0) > 0 ? '+' : ''}
                    {(photo.straightenDeg ?? 0).toFixed(1)}°
                  </span>
                  {(photo.straightenDeg ?? 0) !== 0 && (
                    <button
                      type="button"
                      onClick={() => onUpdate({ straightenDeg: 0 })}
                      className="text-[11px] font-medium hover:underline"
                      style={{ color: 'var(--accent)' }}
                    >
                      0°
                    </button>
                  )}
                </div>
              </div>
              <input
                type="range"
                min={-15}
                max={15}
                step={0.5}
                value={photo.straightenDeg ?? 0}
                aria-label="Straighten angle in degrees"
                onChange={(e) => onUpdate({ straightenDeg: Number(e.target.value) })}
                className="sf-range w-full"
              />
            </div>

            {/* Fill sheet helper for preset sizes */}
            {photo.sizeMode === 'preset' && fillSheetInfo.addCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  onDuplicate(fillSheetInfo.addCount);
                  setMoreOpen(false);
                }}
                title={`Add ${fillSheetInfo.addCount} copies to fill a sheet (${fillSheetInfo.totalPerSheet} per sheet)`}
                className="sf-transition flex h-8 w-full items-center justify-center gap-1.5 rounded-[6px] border text-[11px] font-medium"
                style={{
                  backgroundColor: 'var(--accent-surface)',
                  borderColor: 'var(--accent-border)',
                  color: 'var(--accent)',
                }}
              >
                <LayoutGrid className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                <span className="font-mono-tabular">
                  Fill sheet (+{fillSheetInfo.addCount} · {fillSheetInfo.totalPerSheet}/sheet)
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      <div
        className="h-4 w-px"
        style={{ backgroundColor: 'var(--border-subtle)' }}
        aria-hidden="true"
      />

      <button
        type="button"
        onClick={onDelete}
        title="Remove photo (Delete)"
        aria-label="Remove photo"
        className="sf-btn-danger sf-transition flex h-7 w-7 items-center justify-center"
      >
        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={onClose}
        title="Close inspector (Esc)"
        aria-label="Close inspector"
        className="sf-btn-ghost sf-transition flex h-7 w-7 items-center justify-center"
      >
        <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
      </button>
    </div>
  );
}
