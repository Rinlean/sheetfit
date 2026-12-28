import {
  AlertTriangle,
  Crop,
  GripVertical,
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
  index: number;
  total: number;
  onSelect: () => void;
  onUpdate: (patch: Partial<PhotoItem>) => void;
  onRotate: () => void;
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
  index,
  onSelect,
  onUpdate,
  onRotate,
  onDelete,
  onDragStart,
  onDragOver,
  onDrop,
}: PhotoTrayItemProps) {
  const hasWarning = warnings.length > 0;
  const presetValue = photo.sizeMode === 'preset' && photo.printPreset ? photo.printPreset : 'auto';

  return (
    <div
      draggable
      onDragStart={() => onDragStart(index)}
      onDragOver={(e) => onDragOver(e, index)}
      onDrop={() => onDrop(index)}
      onClick={onSelect}
      className="group rounded-[8px] border p-2 sf-transition cursor-pointer"
      style={{
        backgroundColor: selected ? 'var(--accent-surface)' : 'var(--surface)',
        borderColor: selected ? 'var(--accent)' : hasWarning ? 'var(--warn-border)' : 'var(--border)',
      }}
    >
      <div className="flex items-start gap-2">
        <div
          className="mt-2 shrink-0 cursor-grab opacity-40 group-hover:opacity-80"
          title="Drag to reorder"
          style={{ color: 'var(--ink-muted)' }}
        >
          <GripVertical className="h-3.5 w-3.5" strokeWidth={1.6} />
        </div>

        <div
          className="relative h-12 w-12 shrink-0 overflow-hidden rounded-[6px] border"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
        >
          {thumbUrl && (
            <img
              src={thumbUrl}
              alt={photo.filename}
              className="h-full w-full object-cover"
              style={{ transform: `rotate(${photo.rotation}deg)` }}
            />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1">
            <span className="truncate text-[12px] font-medium" title={photo.filename}>
              {photo.filename}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              title="Remove photo"
              aria-label={`Remove ${photo.filename}`}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] sf-transition hover:opacity-100"
              style={{ color: 'var(--ink-muted)' }}
              onMouseEnter={(e) => {
                e.currentTarget.style.color = 'var(--danger)';
                e.currentTarget.style.backgroundColor = 'var(--danger-surface)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.color = 'var(--ink-muted)';
                e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.6} />
            </button>
          </div>

          <div className="mt-0.5 flex items-center gap-1.5">
            <span className="font-mono-tabular text-[10px]" style={{ color: 'var(--ink-muted)' }}>
              {photo.naturalWidth}×{photo.naturalHeight}
            </span>
            {photo.source === 'immich' && (
              <span
                className="font-mono-tabular rounded-full border px-1.5 text-[9px] uppercase"
                style={{
                  borderColor: 'var(--accent-border)',
                  backgroundColor: 'var(--accent-surface)',
                  color: 'var(--accent)',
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
                <AlertTriangle className="h-3 w-3" strokeWidth={1.8} />
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Controls row */}
      <div className="mt-2 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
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
          className="h-6.5 rounded-[5px] border px-1.5 text-[11px]"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--ink)',
          }}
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
          className="flex h-6.5 items-center gap-1 rounded-[5px] border px-1.5 text-[10px] font-medium sf-transition"
          style={{
            backgroundColor: photo.fitMode === 'cover' ? 'var(--accent-surface)' : 'var(--surface)',
            borderColor: photo.fitMode === 'cover' ? 'var(--accent-border)' : 'var(--border)',
            color: photo.fitMode === 'cover' ? 'var(--accent)' : 'var(--ink-muted)',
          }}
        >
          {photo.fitMode === 'cover' ? <Crop className="h-3 w-3" strokeWidth={1.6} /> : <Maximize2 className="h-3 w-3" strokeWidth={1.6} />}
          <span>{photo.fitMode === 'cover' ? 'Crop' : 'Full'}</span>
        </button>

        <button
          type="button"
          onClick={onRotate}
          title="Rotate 90° clockwise (R)"
          aria-label={`Rotate ${photo.filename} 90 degrees`}
          className="flex h-6.5 w-6.5 items-center justify-center rounded-[5px] border sf-transition"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--ink-muted)',
          }}
        >
          <RotateCw className="h-3 w-3" strokeWidth={1.6} />
        </button>
      </div>

      {/* Auto size weight slider */}
      {photo.sizeMode === 'auto' && (
        <div className="mt-2 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          <span className="micro-label shrink-0">Size</span>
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
          <span className="font-mono-tabular w-8 text-right text-[10px]" style={{ color: 'var(--ink-muted)' }}>
            {photo.sizeWeight.toFixed(1)}×
          </span>
        </div>
      )}
    </div>
  );
}
