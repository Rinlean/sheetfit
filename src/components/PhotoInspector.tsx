import { Crop, Maximize2, RotateCw, Trash2, X } from 'lucide-react';
import { PRINT_PRESET_LIST } from '../core/paper';
import type { PhotoItem, PrintPresetId } from '../core/types';

interface PhotoInspectorProps {
  photo: PhotoItem;
  onUpdate: (patch: Partial<PhotoItem>) => void;
  onRotate: () => void;
  onDelete: () => void;
  onClose: () => void;
}

export function PhotoInspector({ photo, onUpdate, onRotate, onDelete, onClose }: PhotoInspectorProps) {
  const presetValue = photo.sizeMode === 'preset' && photo.printPreset ? photo.printPreset : 'auto';

  return (
    <div
      className="fixed bottom-4 left-1/2 z-20 flex -translate-x-1/2 flex-wrap items-center gap-2 rounded-[8px] border px-3 py-2 paper-sheet-shadow"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
      }}
    >
      <span className="max-w-[140px] truncate text-[12px] font-medium" title={photo.filename}>
        {photo.filename}
      </span>

      <div className="h-4 w-px" style={{ backgroundColor: 'var(--border)' }} />

      <select
        aria-label="Photo size preset"
        value={presetValue}
        onChange={(e) => {
          const val = e.target.value;
          if (val === 'auto') onUpdate({ sizeMode: 'auto', printPreset: undefined });
          else onUpdate({ sizeMode: 'preset', printPreset: val as PrintPresetId });
        }}
        className="h-7 rounded-[6px] border px-1.5 text-[11px]"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
      >
        <option value="auto">Auto-fit</option>
        {PRINT_PRESET_LIST.map((p) => (
          <option key={p.id} value={p.id}>
            {p.shortLabel}
          </option>
        ))}
      </select>

      {photo.sizeMode === 'auto' && (
        <div className="flex items-center gap-1.5">
          <input
            type="range"
            min={0.5}
            max={3}
            step={0.1}
            value={photo.sizeWeight}
            aria-label="Selected photo size weight"
            onChange={(e) => onUpdate({ sizeWeight: Number(e.target.value) })}
            className="sf-range w-20"
          />
          <span className="font-mono-tabular w-7 text-[10px]" style={{ color: 'var(--ink-muted)' }}>
            {photo.sizeWeight.toFixed(1)}×
          </span>
        </div>
      )}

      <button
        type="button"
        onClick={() => onUpdate({ fitMode: photo.fitMode === 'contain' ? 'cover' : 'contain' })}
        className="flex h-7 items-center gap-1 rounded-[6px] border px-2 text-[11px] font-medium sf-transition"
        style={{
          backgroundColor: photo.fitMode === 'cover' ? 'var(--accent-surface)' : 'var(--surface)',
          borderColor: photo.fitMode === 'cover' ? 'var(--accent-border)' : 'var(--border)',
          color: photo.fitMode === 'cover' ? 'var(--accent)' : 'var(--ink)',
        }}
      >
        {photo.fitMode === 'cover' ? <Crop className="h-3.5 w-3.5" strokeWidth={1.6} /> : <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.6} />}
        <span>{photo.fitMode === 'cover' ? 'Crop (drag sheet)' : 'Full photo'}</span>
      </button>

      {photo.fitMode === 'cover' && (
        <div className="flex items-center gap-1.5">
          <span className="micro-label">Zoom</span>
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={photo.cropZoom}
            aria-label="Crop zoom"
            onChange={(e) => onUpdate({ cropZoom: Number(e.target.value) })}
            className="sf-range w-16"
          />
          <button
            type="button"
            onClick={() => onUpdate({ cropPan: { x: 0, y: 0 }, cropZoom: 1 })}
            className="text-[10px] underline"
            style={{ color: 'var(--ink-muted)' }}
          >
            Reset
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={onRotate}
        title="Rotate 90° clockwise (R)"
        className="flex h-7 w-7 items-center justify-center rounded-[6px] border sf-transition"
        style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
      >
        <RotateCw className="h-3.5 w-3.5" strokeWidth={1.6} />
      </button>

      <button
        type="button"
        onClick={onDelete}
        title="Remove photo (Delete)"
        className="flex h-7 w-7 items-center justify-center rounded-[6px] border sf-transition"
        style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
      >
        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.6} />
      </button>

      <button
        type="button"
        onClick={onClose}
        title="Close inspector (Esc)"
        className="flex h-7 w-7 items-center justify-center rounded-[6px] sf-transition"
        style={{ color: 'var(--ink-muted)' }}
      >
        <X className="h-3.5 w-3.5" strokeWidth={1.6} />
      </button>
    </div>
  );
}
