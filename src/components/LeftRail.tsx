import {
  ChevronDown,
  ChevronRight,
  CloudDownload,
  Frame,
  Maximize2,
  Minimize2,
  Ruler,
  Upload,
  X,
} from 'lucide-react';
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
  showRulers: boolean;
  mobileOpen: boolean;
  expanded: boolean;
  onCloseMobile: () => void;
  onToggleExpanded: () => void;
  onToggleSafeAreaGuide: () => void;
  onToggleRulers: () => void;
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

const CUT_MARK_OPTIONS: { value: CutMarkMode; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'ticks', label: 'Ticks' },
  { value: 'dashed', label: 'Grid' },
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
  showRulers,
  mobileOpen,
  expanded,
  onCloseMobile,
  onToggleExpanded,
  onToggleSafeAreaGuide,
  onToggleRulers,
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
  const [activeTab, setActiveTab] = useState<'photos' | 'style'>('photos');
  const [expandedStyleOpen, setExpandedStyleOpen] = useState(false);

  const hasActivePrintHelpers =
    style.cutMarks !== 'off' || style.captions !== 'off' || showSafeAreaGuide || showRulers;

  const handleDropZoneDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesAdded(e.dataTransfer.files);
    }
  };

  const uploadSection = (
    <div className="border-b p-3" style={{ borderColor: 'var(--border-subtle)' }}>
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
        className="sf-transition flex w-full flex-col items-center justify-center gap-1 rounded-[8px] border border-dashed px-3 py-3 text-center"
        style={{
          backgroundColor: isDragOver ? 'var(--accent-surface)' : 'var(--surface-subtle)',
          borderColor: isDragOver ? 'var(--accent)' : 'var(--border-strong)',
          color: isDragOver ? 'var(--accent)' : 'var(--ink)',
        }}
      >
        <Upload className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
        <span className="text-[12px] font-medium">Drop photos or browse</span>
        <span className="font-mono-tabular text-[10px]" style={{ color: 'var(--ink-muted)' }}>
          PNG · JPEG · WebP
        </span>
      </button>

      <button
        type="button"
        onClick={onOpenImmich}
        className="sf-btn sf-transition mt-2 flex h-8 w-full items-center justify-center gap-1.5 text-[12px] font-medium"
      >
        <CloudDownload className="h-3.5 w-3.5" strokeWidth={1.5} style={{ color: 'var(--accent)' }} aria-hidden="true" />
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

  const styleControls = (
    <div className="flex flex-col gap-3.5 p-3">
      {/* Spacing: Margin & Gap */}
      <div className="flex flex-col gap-2.5">
        <span className="sf-section-title">Layout spacing</span>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="flex items-center justify-between">
              <span className="sf-label">Margin</span>
              <span className="font-mono-tabular text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                {style.marginMm} mm
              </span>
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

          <label className="flex flex-col gap-1.5">
            <span className="flex items-center justify-between">
              <span className="sf-label">Gap</span>
              <span className="font-mono-tabular text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                {style.gapMm} mm
              </span>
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
      </div>

      {/* Frame: Corners & Border */}
      <div
        className="flex flex-col gap-2.5 border-t pt-3"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <span className="sf-section-title">Photo frame</span>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="flex items-center justify-between">
              <span className="sf-label">Corners</span>
              <span className="font-mono-tabular text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                {style.cornerRadiusMm} mm
              </span>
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

          <label className="flex flex-col gap-1.5">
            <span className="flex items-center justify-between">
              <span className="sf-label">Border</span>
              <span className="font-mono-tabular text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                {style.borderWidthMm} mm
              </span>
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

        {/* Paper background */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="sf-label">Paper stock</span>
          <div className="flex items-center gap-1.5">
            {BG_SWATCHES.map((swatch) => {
              const active = style.backgroundColor.toLowerCase() === swatch.value.toLowerCase();
              return (
                <button
                  key={swatch.value}
                  type="button"
                  title={swatch.label}
                  aria-label={`Paper background ${swatch.label}`}
                  aria-pressed={active}
                  onClick={() => onStyleChange({ backgroundColor: swatch.value })}
                  className="sf-transition h-5.5 w-5.5 rounded-[5px] border"
                  style={{
                    backgroundColor: swatch.value,
                    borderColor: active ? 'var(--accent)' : 'var(--border-strong)',
                    boxShadow: active ? '0 0 0 1px var(--accent)' : undefined,
                  }}
                />
              );
            })}
            <input
              type="color"
              aria-label="Custom paper background color"
              value={style.backgroundColor}
              onChange={(e) => onStyleChange({ backgroundColor: e.target.value })}
              className="h-5.5 w-6 cursor-pointer rounded-[5px] border p-0"
              style={{ borderColor: 'var(--border-strong)' }}
            />
          </div>
        </div>
      </div>

      {/* Print helpers */}
      <div
        className="flex flex-col gap-2.5 border-t pt-3"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <span className="sf-section-title">Print helpers</span>

        <div className="flex flex-col gap-1.5">
          <span className="sf-label">Cut marks</span>
          <div className="sf-segmented grid grid-cols-3" role="group" aria-label="Cut marks">
            {CUT_MARK_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onStyleChange({ cutMarks: opt.value })}
                aria-pressed={style.cutMarks === opt.value}
                data-active={style.cutMarks === opt.value || undefined}
                className="sf-segmented-btn sf-transition h-7 text-[11px] font-medium"
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="sf-label">Captions</span>
          <select
            value={style.captions}
            onChange={(e) => onStyleChange({ captions: e.target.value as CaptionMode })}
            className="sf-control sf-transition h-8 px-2 text-[12px]"
          >
            <option value="off">Off</option>
            <option value="filename">Filename</option>
            <option value="date">Date</option>
            <option value="both">Filename &amp; date</option>
          </select>
        </label>

        {/* Preview-only guides */}
        <div className="flex flex-col gap-1.5 pt-0.5">
          <button
            type="button"
            role="switch"
            aria-checked={showSafeAreaGuide}
            onClick={onToggleSafeAreaGuide}
            data-active={showSafeAreaGuide || undefined}
            className="sf-btn-ghost sf-transition flex h-8 w-full items-center justify-between border px-2.5 text-[12px] font-medium"
            style={
              showSafeAreaGuide
                ? undefined
                : { borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }
            }
          >
            <span className="flex items-center gap-2">
              <Frame className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              <span>Safe-area guide</span>
            </span>
            <span className="font-mono-tabular text-[10px]" style={{ color: showSafeAreaGuide ? 'var(--accent)' : 'var(--ink-muted)' }}>
              {showSafeAreaGuide ? 'On' : 'Off'}
            </span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={showRulers}
            onClick={onToggleRulers}
            data-active={showRulers || undefined}
            className="sf-btn-ghost sf-transition flex h-8 w-full items-center justify-between border px-2.5 text-[12px] font-medium"
            style={
              showRulers
                ? undefined
                : { borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }
            }
          >
            <span className="flex items-center gap-2">
              <Ruler className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              <span>Millimeter rulers</span>
            </span>
            <span className="font-mono-tabular text-[10px]" style={{ color: showRulers ? 'var(--accent)' : 'var(--ink-muted)' }}>
              {showRulers ? 'On' : 'Off'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );

  const footerSection = (
    <div
      className="flex items-center justify-between border-t px-3 py-2 text-[11px]"
      style={{
        borderColor: 'var(--border-subtle)',
        backgroundColor: 'var(--surface-subtle)',
        color: 'var(--ink-muted)',
      }}
    >
      <span className="font-mono-tabular text-[10px]">Local-first · mm accurate</span>
      <span className="font-mono-tabular text-[10px]">Rinl</span>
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
        {/* Left pinned column: live mini print preview + upload + collapsible sheet style */}
        <div
          className="flex shrink-0 flex-col overflow-y-auto border-b lg:w-[300px] lg:border-b-0 lg:border-r xl:w-[320px]"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface)' }}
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
            <div className="border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => setExpandedStyleOpen((o) => !o)}
                className="sf-transition flex w-full items-center justify-between px-3 py-2.5 text-left"
                style={{ backgroundColor: 'var(--surface-subtle)' }}
              >
                <span className="sf-section-title">Sheet style</span>
                <span className="flex items-center gap-1.5">
                  <span className="font-mono-tabular text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                    {style.marginMm}mm · {style.gapMm}mm
                  </span>
                  {expandedStyleOpen ? (
                    <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.5} style={{ color: 'var(--ink-muted)' }} />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.5} style={{ color: 'var(--ink-muted)' }} />
                  )}
                </span>
              </button>
              {expandedStyleOpen && styleControls}
            </div>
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
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface)' }}
          >
            <div className="flex items-center gap-3">
              <span className="sf-section-title">
                Photos <span className="font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>({photos.length})</span>
              </span>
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
              className="sf-btn sf-transition flex h-7 items-center gap-1.5 px-2.5 text-[11px] font-medium"
            >
              <Minimize2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              <span>Return to print view</span>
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
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--surface)',
                  color: 'var(--ink-muted)',
                }}
              >
                No photos added yet. Drop images anywhere here, upload files, or import an album from Immich.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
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
          className="fixed inset-0 z-30 bg-black/45 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside
        id="sheetfit-left-rail"
        aria-label="Photos and sheet style"
        className={`${
          mobileOpen ? 'fixed inset-y-0 left-0 z-40 flex shadow-xl' : 'hidden'
        } w-[min(300px,86vw)] shrink-0 flex-col border-r lg:static lg:z-auto lg:flex lg:w-[296px] lg:shadow-none`}
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* Mobile drawer header */}
        <div
          className="flex items-center justify-between border-b px-3 py-2 lg:hidden"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-subtle)' }}
        >
          <span className="sf-section-title">Workspace panel</span>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close photos and style panel"
            className="sf-btn-ghost sf-transition flex h-7 w-7 items-center justify-center"
          >
            <X className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        {/* Segmented rail switcher: Photos | Sheet style */}
        <div className="border-b px-3 py-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="sf-segmented grid grid-cols-2" role="tablist" aria-label="Left rail sections">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'photos'}
              data-active={activeTab === 'photos' || undefined}
              onClick={() => setActiveTab('photos')}
              className="sf-segmented-btn sf-transition flex h-7 items-center justify-center gap-1.5 text-[12px] font-medium"
            >
              <span>Photos</span>
              <span className="font-mono-tabular text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                {photos.length}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'style'}
              data-active={activeTab === 'style' || undefined}
              onClick={() => setActiveTab('style')}
              className="sf-segmented-btn sf-transition flex h-7 items-center justify-center gap-1.5 text-[12px] font-medium"
            >
              <span>Sheet style</span>
              {hasActivePrintHelpers && (
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: 'var(--accent)' }}
                  aria-hidden="true"
                />
              )}
            </button>
          </div>
        </div>

        {activeTab === 'photos' ? (
          <>
            {uploadSection}

            {/* Photo Tray */}
            <div className="flex-1 overflow-y-auto p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="sf-label">
                  {photos.length > 1 ? 'Click to edit · drag to reorder' : 'Photo tray'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onCloseMobile();
                    onToggleExpanded();
                  }}
                  title="Expand photo manager full screen"
                  aria-label="Expand photo manager full screen"
                  className="sf-btn-ghost sf-transition flex h-6 w-6 items-center justify-center"
                >
                  <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                </button>
              </div>

              {photos.length === 0 ? (
                <div
                  className="rounded-[8px] border px-3 py-6 text-center text-[12px]"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--ink-muted)' }}
                >
                  No photos added yet. Upload files or import an album from Immich.
                </div>
              ) : (
                <div className="flex flex-col gap-1.5">{photoCards}</div>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 overflow-y-auto">{styleControls}</div>
        )}

        {footerSection}
      </aside>
    </>
  );
}
