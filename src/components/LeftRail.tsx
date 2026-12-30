import { ChevronDown, ChevronRight, CloudDownload, Frame, Maximize2, Minimize2, Upload, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { computeFillSheetAddCount, getPhotoBlobKey } from '../core/duplicate';
import type { CaptionMode, CutMarkMode, LayoutWarning, PageLayout, PhotoItem, SheetStyle } from '../core/types';
import { MiniPrintPreview } from './MiniPrintPreview';
import { PhotoTrayItem } from './PhotoTrayItem';

interface LeftRailProps {
  photos: PhotoItem[];
  pages: PageLayout[];
  photosById: Map<string, PhotoItem>;
  imagesById: Map<string, HTMLImageElement>;
  warnings: LayoutWarning[];
  imageVersion: number;
  thumbUrls: Map<string, string>;
  selectedPhotoId: string | null;
  warningsByPhoto: Map<string, LayoutWarning[]>;
  style: SheetStyle;
  showSafeAreaGuide: boolean;
  mobileOpen: boolean;
  expanded: boolean;
  onCloseMobile: () => void;
  onToggleExpanded: () => void;
  onToggleSafeAreaGuide: () => void;
  onFilesAdded: (files: FileList | File[]) => void;
  onOpenImmich: () => void;
  onSelectPhoto: (id: string | null) => void;
  onUpdatePhoto: (id: string, patch: Partial<PhotoItem>) => void;
  onRotatePhoto: (id: string) => void;
  onDuplicatePhoto: (id: string, count: number) => void;
  onDeletePhoto: (id: string) => void;
  onReorderPhotos: (fromIndex: number, toIndex: number) => void;
  onStyleChange: (patch: Partial<SheetStyle>) => void;
}

const BG_SWATCHES = [
  { label: 'White', value: '#FFFFFF' },
  { label: 'Warm Paper', value: '#F7F5F0' },
  { label: 'Matte Black', value: '#141518' },
];

export function LeftRail({
  photos,
  pages,
  photosById,
  imagesById,
  warnings,
  imageVersion,
  thumbUrls,
  selectedPhotoId,
  warningsByPhoto,
  style,
  showSafeAreaGuide,
  mobileOpen,
  expanded,
  onCloseMobile,
  onToggleExpanded,
  onToggleSafeAreaGuide,
  onFilesAdded,
  onOpenImmich,
  onSelectPhoto,
  onUpdatePhoto,
  onRotatePhoto,
  onDuplicatePhoto,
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

  const uploadSection = (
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
        className={`flex w-full flex-col items-center justify-center gap-1.5 rounded-[8px] border border-dashed px-3 ${
          expanded ? 'py-3' : 'py-4'
        } text-center sf-transition`}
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
  );

  const photoCards = photos.map((photo, index) => (
    <PhotoTrayItem
      key={photo.id}
      photo={photo}
      thumbUrl={thumbUrls.get(getPhotoBlobKey(photo)) ?? thumbUrls.get(photo.id)}
      selected={photo.id === selectedPhotoId}
      warnings={warningsByPhoto.get(photo.id) ?? []}
      fillSheetInfo={computeFillSheetAddCount(photo, photos, style)}
      index={index}
      total={photos.length}
      onSelect={() => onSelectPhoto(photo.id)}
      onUpdate={(patch) => onUpdatePhoto(photo.id, patch)}
      onRotate={() => onRotatePhoto(photo.id)}
      onDuplicate={(count) => onDuplicatePhoto(photo.id, count)}
      onMoveUp={() => {
        if (index > 0) onReorderPhotos(index, index - 1);
      }}
      onMoveDown={() => {
        if (index < photos.length - 1) onReorderPhotos(index, index + 1);
      }}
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
  ));

  const styleSection = (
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
          {/* Preview-only print safe-area guide toggle */}
          <button
            type="button"
            role="switch"
            aria-checked={showSafeAreaGuide}
            onClick={onToggleSafeAreaGuide}
            className="flex h-8 w-full items-center justify-between rounded-[6px] border px-2.5 text-[11px] font-medium sf-transition"
            style={{
              backgroundColor: showSafeAreaGuide ? 'var(--accent-surface)' : 'var(--surface)',
              borderColor: showSafeAreaGuide ? 'var(--accent-border)' : 'var(--border)',
              color: showSafeAreaGuide ? 'var(--accent)' : 'var(--ink)',
            }}
          >
            <span className="flex items-center gap-1.5">
              <Frame className="h-3.5 w-3.5" strokeWidth={1.6} />
              <span>Safe-area guide</span>
            </span>
            <span className="font-mono-tabular text-[10px] uppercase">
              {showSafeAreaGuide ? 'On · preview' : 'Off'}
            </span>
          </button>
        </div>
      )}
    </div>
  );

  const footerSection = (
    <div
      className="flex items-center justify-between border-t px-3 py-1.5"
      style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
    >
      <span className="micro-label">Local-first · mm accurate</span>
      <span className="micro-label">Rinl</span>
    </div>
  );

  if (expanded) {
    return (
      <aside
        id="sheetfit-left-rail"
        aria-label="Full-screen photo manager"
        className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row"
        style={{ backgroundColor: 'var(--surface)' }}
      >
        {/* Left pinned column: live mini print preview + upload + sheet style */}
        <div
          className="flex shrink-0 flex-col overflow-y-auto border-b lg:w-[300px] lg:border-b-0 lg:border-r xl:w-[320px]"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
        >
          <MiniPrintPreview
            pages={pages}
            photosById={photosById}
            imagesById={imagesById}
            style={style}
            warnings={warnings}
            selectedPhotoId={selectedPhotoId}
            imageVersion={imageVersion}
            showSafeAreaGuide={showSafeAreaGuide}
            onSelectPhoto={onSelectPhoto}
            onExitExpanded={onToggleExpanded}
          />
          {uploadSection}
          <div className="mt-auto">
            {styleSection}
            {footerSection}
          </div>
        </div>

        {/* Right full-screen photo grid */}
        <div
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
          style={{ backgroundColor: 'var(--bg)' }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
              e.preventDefault();
              onFilesAdded(e.dataTransfer.files);
            }
          }}
        >
          <div
            className="flex shrink-0 items-center justify-between border-b px-4 py-2.5"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
          >
            <div className="flex items-center gap-3">
              <span className="micro-label">Photos ({photos.length})</span>
              {photos.length > 1 && (
                <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  Drag cards or use arrows to reorder
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={onToggleExpanded}
              title="Exit full-screen photo manager (Esc)"
              aria-label="Exit full-screen photo manager"
              className="flex h-7 items-center gap-1.5 rounded-[6px] border px-2.5 text-[11px] font-medium sf-transition"
              style={{
                backgroundColor: 'var(--accent-surface)',
                borderColor: 'var(--accent-border)',
                color: 'var(--accent)',
              }}
            >
              <Minimize2 className="h-3.5 w-3.5" strokeWidth={1.6} />
              <span>Exit Full Screen</span>
            </button>
          </div>

          <div
            className="sf-cutting-mat flex-1 overflow-y-auto p-4 pb-20"
            onClick={(e) => {
              if (e.target === e.currentTarget) onSelectPhoto(null);
            }}
          >
            {photos.length === 0 ? (
              <div
                className="mx-auto mt-10 max-w-md rounded-[8px] border px-6 py-10 text-center text-[13px]"
                style={{
                  borderColor: 'var(--border)',
                  backgroundColor: 'var(--surface)',
                  color: 'var(--ink-muted)',
                }}
              >
                No photos added yet. Drop images anywhere here, upload files, or import an album from Immich.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {photoCards}
              </div>
            )}
          </div>
        </div>
      </aside>
    );
  }

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside
        id="sheetfit-left-rail"
        aria-label="Photos and sheet style"
        className={`${
          mobileOpen ? 'fixed inset-y-0 left-0 z-40 flex shadow-xl' : 'hidden'
        } w-[min(300px,86vw)] shrink-0 flex-col border-r lg:static lg:z-auto lg:flex lg:w-[300px] lg:shadow-none`}
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
        }}
      >
        <div
          className="flex items-center justify-between border-b px-3 py-2 lg:hidden"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
        >
          <span className="micro-label">Photos &amp; Sheet Style</span>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close photos and style panel"
            className="flex h-7 w-7 items-center justify-center rounded-[6px]"
            style={{ color: 'var(--ink-muted)' }}
          >
            <X className="h-4 w-4" strokeWidth={1.6} />
          </button>
        </div>

        {uploadSection}

        {/* Photo Tray */}
        <div className="flex-1 overflow-y-auto p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="micro-label">Photos ({photos.length})</span>
            <div className="flex items-center gap-1.5">
              {photos.length > 1 && (
                <span className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                  Drag to reorder
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  onCloseMobile();
                  onToggleExpanded();
                }}
                title="Expand photo manager full screen"
                aria-label="Expand photo manager full screen"
                className="flex h-6 w-6 items-center justify-center rounded-[5px] border sf-transition"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink-muted)',
                }}
              >
                <Maximize2 className="h-3 w-3" strokeWidth={1.6} />
              </button>
            </div>
          </div>

          {photos.length === 0 ? (
            <div
              className="rounded-[8px] border px-3 py-6 text-center text-[12px]"
              style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
            >
              No photos added yet. Upload files or import an album from Immich.
            </div>
          ) : (
            <div className="flex flex-col gap-2">{photoCards}</div>
          )}
        </div>

        {styleSection}
        {footerSection}
      </aside>
    </>
  );
}
