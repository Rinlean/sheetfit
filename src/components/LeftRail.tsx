import { ChevronDown, ChevronRight, CloudDownload, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import type { CaptionMode, CutMarkMode, LayoutWarning, PhotoItem, SheetStyle } from '../core/types';
import { PhotoTrayItem } from './PhotoTrayItem';

interface LeftRailProps {
  photos: PhotoItem[];
  thumbUrls: Map<string, string>;
  selectedPhotoId: string | null;
  warningsByPhoto: Map<string, LayoutWarning[]>;
  style: SheetStyle;
  onFilesAdded: (files: FileList | File[]) => void;
  onOpenImmich: () => void;
  onSelectPhoto: (id: string) => void;
  onUpdatePhoto: (id: string, patch: Partial<PhotoItem>) => void;
  onRotatePhoto: (id: string) => void;
  onDeletePhoto: (id: string) => void;
  onReorderPhotos: (fromIndex: number, toIndex: number) => void;
  onStyleChange: (patch: Partial<SheetStyle>) => void;
}

const BG_SWATCHES = [
  { label: 'White', value: '#FFFFFF' },
  { label: 'Parchment', value: '#F6F4EE' },
  { label: 'Black', value: '#111618' },
];

export function LeftRail({
  photos,
  thumbUrls,
  selectedPhotoId,
  warningsByPhoto,
  style,
  onFilesAdded,
  onOpenImmich,
  onSelectPhoto,
  onUpdatePhoto,
  onRotatePhoto,
  onDeletePhoto,
  onReorderPhotos,
  onStyleChange,
}: LeftRailProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [styleOpen, setStyleOpen] = useState(true);

  const handleDropZoneDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesAdded(e.dataTransfer.files);
    }
  };

  return (
    <aside
      className="flex w-[300px] shrink-0 flex-col border-r"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
      }}
    >
      {/* Upload Dropzone */}
      <div className="border-b p-3" style={{ borderColor: 'var(--border)' }}>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onFilesAdded(e.target.files);
              e.target.value = '';
            }
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDropZoneDrop}
          className="flex w-full flex-col items-center justify-center gap-1.5 rounded-[8px] border border-dashed px-3 py-4 text-center sf-transition"
          style={{
            backgroundColor: isDragOver ? 'var(--accent-surface)' : 'var(--surface-subtle)',
            borderColor: isDragOver ? 'var(--accent)' : 'var(--border)',
            color: isDragOver ? 'var(--accent)' : 'var(--ink)',
          }}
        >
          <Upload className="h-4 w-4" strokeWidth={1.6} />
          <span className="text-[12px] font-medium">Drop photos or click to upload</span>
          <span className="micro-label">PNG · JPEG · WebP</span>
        </button>

        <button
          type="button"
          onClick={onOpenImmich}
          className="mt-2 flex h-8 w-full items-center justify-center gap-1.5 rounded-[6px] border text-[12px] font-medium sf-transition"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--ink)',
          }}
        >
          <CloudDownload className="h-3.5 w-3.5" strokeWidth={1.6} style={{ color: 'var(--accent)' }} />
          <span>Import from Immich</span>
        </button>
      </div>

      {/* Photo Tray */}
      <div className="flex-1 overflow-y-auto p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="micro-label">Photos ({photos.length})</span>
          {photos.length > 1 && <span className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>Drag to reorder</span>}
        </div>

        {photos.length === 0 ? (
          <div className="rounded-[8px] border px-3 py-6 text-center text-[12px]" style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}>
            No photos added yet. Upload files or import an album from Immich.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {photos.map((photo, index) => (
              <PhotoTrayItem
                key={photo.id}
                photo={photo}
                thumbUrl={thumbUrls.get(photo.id)}
                selected={photo.id === selectedPhotoId}
                warnings={warningsByPhoto.get(photo.id) ?? []}
                index={index}
                total={photos.length}
                onSelect={() => onSelectPhoto(photo.id)}
                onUpdate={(patch) => onUpdatePhoto(photo.id, patch)}
                onRotate={() => onRotatePhoto(photo.id)}
                onDelete={() => onDeletePhoto(photo.id)}
                onDragStart={(idx) => setDragIndex(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(toIdx) => {
                  if (dragIndex !== null && dragIndex !== toIdx) {
                    onReorderPhotos(dragIndex, toIdx);
                  }
                  setDragIndex(null);
                }}
              />
            ))}
          </div>
        )}
      </div>

      {/* Collapsible Sheet Style Panel */}
      <div className="border-t" style={{ borderColor: 'var(--border)' }}>
        <button
          type="button"
          onClick={() => setStyleOpen((o) => !o)}
          className="flex w-full items-center justify-between px-3 py-2.5 text-left sf-transition"
          style={{ backgroundColor: 'var(--surface-subtle)' }}
        >
          <span className="micro-label">Sheet Style & Print Helpers</span>
          {styleOpen ? (
            <ChevronDown className="h-3.5 w-3.5" style={{ color: 'var(--ink-muted)' }} />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" style={{ color: 'var(--ink-muted)' }} />
          )}
        </button>

        {styleOpen && (
          <div className="flex flex-col gap-2.5 p-3">
            {/* Margin & Gap */}
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="flex items-center justify-between">
                  <span className="micro-label">Margin</span>
                  <span className="font-mono-tabular text-[10px]" style={{ color: 'var(--ink-muted)' }}>{style.marginMm}mm</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={25}
                  step={1}
                  value={style.marginMm}
                  onChange={(e) => onStyleChange({ marginMm: Number(e.target.value) })}
                  className="sf-range"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="flex items-center justify-between">
                  <span className="micro-label">Gap</span>
                  <span className="font-mono-tabular text-[10px]" style={{ color: 'var(--ink-muted)' }}>{style.gapMm}mm</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={16}
                  step={1}
                  value={style.gapMm}
                  onChange={(e) => onStyleChange({ gapMm: Number(e.target.value) })}
                  className="sf-range"
                />
              </label>
            </div>

            {/* Radius & Border */}
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="flex items-center justify-between">
                  <span className="micro-label">Corners</span>
                  <span className="font-mono-tabular text-[10px]" style={{ color: 'var(--ink-muted)' }}>{style.cornerRadiusMm}mm</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={10}
                  step={0.5}
                  value={style.cornerRadiusMm}
                  onChange={(e) => onStyleChange({ cornerRadiusMm: Number(e.target.value) })}
                  className="sf-range"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="flex items-center justify-between">
                  <span className="micro-label">Border</span>
                  <span className="font-mono-tabular text-[10px]" style={{ color: 'var(--ink-muted)' }}>{style.borderWidthMm}mm</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={3}
                  step={0.25}
                  value={style.borderWidthMm}
                  onChange={(e) => onStyleChange({ borderWidthMm: Number(e.target.value) })}
                  className="sf-range"
                />
              </label>
            </div>

            {/* Background & Border Color */}
            <div className="flex items-center justify-between gap-2">
              <span className="micro-label">Background</span>
              <div className="flex items-center gap-1.5">
                {BG_SWATCHES.map((swatch) => (
                  <button
                    key={swatch.value}
                    type="button"
                    title={swatch.label}
                    aria-label={`Background ${swatch.label}`}
                    onClick={() => onStyleChange({ backgroundColor: swatch.value })}
                    className="h-5 w-5 rounded-[4px] border"
                    style={{
                      backgroundColor: swatch.value,
                      borderColor: style.backgroundColor.toLowerCase() === swatch.value.toLowerCase() ? 'var(--accent)' : 'var(--border)',
                    }}
                  />
                ))}
                <input
                  type="color"
                  aria-label="Custom background color"
                  value={style.backgroundColor}
                  onChange={(e) => onStyleChange({ backgroundColor: e.target.value })}
                  className="h-5 w-6 cursor-pointer rounded-[4px] border p-0"
                  style={{ borderColor: 'var(--border)' }}
                />
              </div>
            </div>

            {/* Cut Marks & Captions */}
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="micro-label">Cut Marks</span>
                <select
                  value={style.cutMarks}
                  onChange={(e) => onStyleChange({ cutMarks: e.target.value as CutMarkMode })}
                  className="h-7 rounded-[6px] border px-1.5 text-[11px]"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
                >
                  <option value="off">Off</option>
                  <option value="ticks">Corner ticks</option>
                  <option value="dashed">Dashed grid</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="micro-label">Captions</span>
                <select
                  value={style.captions}
                  onChange={(e) => onStyleChange({ captions: e.target.value as CaptionMode })}
                  className="h-7 rounded-[6px] border px-1.5 text-[11px]"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
                >
                  <option value="off">Off</option>
                  <option value="filename">Filename</option>
                  <option value="date">Date</option>
                  <option value="both">Both</option>
                </select>
              </label>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
