import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CopyPlus,
  Crop,
  GripVertical,
  LayoutGrid,
  Maximize2,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { PRINT_PRESET_LIST } from '../core/paper';
import type { LayoutWarning, PhotoItem, PrintPresetId } from '../core/types';

interface PhotoTrayItemProps {
  photo: PhotoItem;
  thumbUrl?: string;
  selected: boolean;
  warnings: LayoutWarning[];
  fillSheetInfo: { totalPerSheet: number; addCount: number };
  index: number;
  total: number;
  onSelect: () => void;
  onUpdate: (patch: Partial<PhotoItem>) => void;
  onRotate: () => void;
  onDuplicate: (count: number) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDelete: () => void;
  onDragStart: (index: number) => void;
  onDragOver: (e: React.DragEvent, index: number) => void;
  onDrop: (index: number) => void;
}

export function PhotoTrayItem({
  photo,
  thumbUrl,
  selected,
  warnings,
  fillSheetInfo,
  index,
  total,
  onSelect,
  onUpdate,
  onRotate,
  onDuplicate,
  onMoveUp,
  onMoveDown,
  onDelete,
  onDragStart,
  onDragOver,
  onDrop,
}: PhotoTrayItemProps) {
  const hasWarning = warnings.length > 0;
  const presetValue = photo.sizeMode === 'preset' && photo.printPreset ? photo.printPreset : 'auto';
  const presetSummary =
    photo.sizeMode === 'preset' && photo.printPreset
      ? PRINT_PRESET_LIST.find((p) => p.id === photo.printPreset)?.shortLabel ?? photo.printPreset
      : `Auto ${photo.sizeWeight.toFixed(1)}×`;
  const canMoveUp = index > 0;
  const canMoveDown = index < total - 1;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey && e.key === 'ArrowUp' && canMoveUp) {
      e.preventDefault();
      onMoveUp();
    } else if (e.altKey && e.key === 'ArrowDown' && canMoveDown) {
      e.preventDefault();
      onMoveDown();
    } else if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
      e.preventDefault();
      onSelect();
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      data-selected={selected || undefined}
      data-warn={hasWarning || undefined}
      onKeyDown={handleKeyDown}
      onDragOver={(e) => onDragOver(e, index)}
      onDrop={() => onDrop(index)}
      onClick={onSelect}
      aria-label={`${photo.filename}, item ${index + 1} of ${total}. Press Enter to select, or Alt+Up and Alt+Down to reorder.`}
      className="sf-tray-card sf-transition group cursor-pointer p-2"
    >
      <div className="flex items-center gap-2">
        <div
          draggable
          onDragStart={() => onDragStart(index)}
          className="shrink-0 cursor-grab opacity-35 transition-opacity group-hover:opacity-75"
          title="Drag to reorder"
          style={{ color: 'var(--ink-muted)' }}
        >
          <GripVertical className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
        </div>

        <div
          className="relative h-11 w-11 shrink-0 overflow-hidden rounded-[6px] border"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-subtle)' }}
        >
          {thumbUrl && (
            <img
              src={thumbUrl}
              alt={photo.filename}
              className="h-full w-full object-cover"
              style={{
                transform: `rotate(${photo.straightenDeg ?? 0}deg) scale(${photo.flipH ? -1 : 1}, ${photo.flipV ? -1 : 1}) rotate(${photo.rotation}deg)`,
              }}
            />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1">
            <span className="truncate text-[12px] font-medium" title={photo.filename}>
              {photo.filename}
            </span>
            <div
              className={`flex shrink-0 items-center gap-0.5 transition-opacity ${
                selected ? 'opacity-100' : 'opacity-0 group-focus-within:opacity-100 group-hover:opacity-100'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              {total > 1 && (
                <>
                  <button
                    type="button"
                    disabled={!canMoveUp}
                    onClick={onMoveUp}
                    title="Move up (Alt+↑)"
                    aria-label={`Move ${photo.filename} up`}
                    className="sf-btn-ghost sf-transition flex h-6 w-5 items-center justify-center disabled:opacity-25"
                  >
                    <ArrowUp className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={!canMoveDown}
                    onClick={onMoveDown}
                    title="Move down (Alt+↓)"
                    aria-label={`Move ${photo.filename} down`}
                    className="sf-btn-ghost sf-transition flex h-6 w-5 items-center justify-center disabled:opacity-25"
                  >
                    <ArrowDown className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={onDelete}
                title="Remove photo"
                aria-label={`Remove ${photo.filename}`}
                className="sf-btn-danger sf-transition flex h-6 w-6 shrink-0 items-center justify-center"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="mt-0.5 flex items-center gap-1.5 text-[10px]" style={{ color: 'var(--ink-muted)' }}>
            <span className="font-mono-tabular">
              {photo.naturalWidth}×{photo.naturalHeight}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular truncate">{presetSummary}</span>
            {photo.fitMode === 'cover' && (
              <>
                <span aria-hidden="true">·</span>
                <span>Crop</span>
              </>
            )}
            {photo.source === 'immich' && (
              <span
                className="rounded-[4px] border px-1 py-px text-[9px] font-medium"
                style={{
                  borderColor: 'var(--border)',
                  backgroundColor: 'var(--surface-subtle)',
                  color: 'var(--ink-secondary)',
                }}
              >
                Immich
              </span>
            )}
            {hasWarning && (
              <span
                title={warnings.map((w) => w.message).join('\n')}
                className="inline-flex items-center"
                style={{ color: 'var(--warn)' }}
              >
                <AlertTriangle className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Progressive disclosure: reveal per-photo controls when selected */}
      {selected && (
        <div
          className="mt-2.5 flex flex-col gap-2 border-t pt-2.5"
          style={{ borderColor: 'var(--border-subtle)' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1.5">
            <select
              aria-label={`Size mode for ${photo.filename}`}
              value={presetValue}
              onChange={(e) => {
                const val = e.target.value;
                if (val === 'auto') {
                  onUpdate({ sizeMode: 'auto', printPreset: undefined });
                } else {
                  onUpdate({ sizeMode: 'preset', printPreset: val as PrintPresetId });
                }
              }}
              className="sf-control sf-transition h-7 min-w-0 flex-1 px-1.5 text-[11px]"
            >
              <option value="auto">Auto-fit</option>
              {PRINT_PRESET_LIST.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.shortLabel}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => onUpdate({ fitMode: photo.fitMode === 'contain' ? 'cover' : 'contain' })}
              title={photo.fitMode === 'contain' ? 'Showing full photo (click to Fill/Crop)' : 'Fill/Crop active (click to show full photo)'}
              data-active={photo.fitMode === 'cover' || undefined}
              className="sf-btn-ghost sf-transition flex h-7 items-center gap-1 border px-2 text-[11px] font-medium"
              style={
                photo.fitMode === 'cover'
                  ? undefined
                  : { borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }
              }
            >
              {photo.fitMode === 'cover' ? (
                <Crop className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              )}
              <span>{photo.fitMode === 'cover' ? 'Crop' : 'Full'}</span>
            </button>

            <button
              type="button"
              onClick={onRotate}
              title="Rotate 90° clockwise (R)"
              aria-label={`Rotate ${photo.filename} 90 degrees`}
              className="sf-btn sf-transition flex h-7 w-7 shrink-0 items-center justify-center"
            >
              <RotateCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onDuplicate(1)}
              title="Duplicate photo (×1)"
              aria-label={`Duplicate ${photo.filename}`}
              className="sf-btn sf-transition flex h-7 shrink-0 items-center gap-0.5 px-1.5 text-[11px] font-medium"
            >
              <CopyPlus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              <span className="font-mono-tabular">×1</span>
            </button>
          </div>

          {photo.sizeMode === 'preset' && fillSheetInfo.addCount > 0 && (
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-tabular text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                {fillSheetInfo.totalPerSheet} / sheet
              </span>
              <button
                type="button"
                onClick={() => onDuplicate(fillSheetInfo.addCount)}
                title={`Add ${fillSheetInfo.addCount} copies sharing the same image blob (${fillSheetInfo.totalPerSheet} per sheet)`}
                className="sf-transition flex h-7 items-center gap-1 rounded-[6px] border px-2 text-[11px] font-medium"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--accent-border)',
                  color: 'var(--accent)',
                }}
              >
                <LayoutGrid className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                <span className="font-mono-tabular">Fill sheet (+{fillSheetInfo.addCount})</span>
              </button>
            </div>
          )}

          {photo.sizeMode === 'auto' && (
            <div className="flex items-center gap-2">
              <span className="sf-label shrink-0">Weight</span>
              <input
                type="range"
                min={0.5}
                max={3}
                step={0.1}
                value={photo.sizeWeight}
                aria-label={`Size weight for ${photo.filename}`}
                onChange={(e) => onUpdate({ sizeWeight: Number(e.target.value) })}
                className="sf-range flex-1"
              />
              <span className="font-mono-tabular w-8 text-right text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                {photo.sizeWeight.toFixed(1)}×
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
