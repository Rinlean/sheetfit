import {
  Download,
  Loader2,
  Moon,
  PanelLeft,
  Printer,
  RectangleHorizontal,
  RectangleVertical,
  Redo2,
  Sun,
  Trash2,
  Undo2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { PAPER_PRESET_LIST } from '../core/paper';
import type { DpiOption, Orientation, PaperPresetId, SheetStyle } from '../core/types';

interface TopBarProps {
  style: SheetStyle;
  pageCount: number;
  photoCount: number;
  canUndo: boolean;
  canRedo: boolean;
  theme: 'light' | 'dark';
  immichConnected: boolean;
  immichLabel: string;
  railOpen: boolean;
  printing?: boolean;
  onToggleRail: () => void;
  onStyleChange: (patch: Partial<SheetStyle>) => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleTheme: () => void;
  onOpenImmich: () => void;
  onPrint: () => void;
  onOpenExport: () => void;
  onClearAll: () => void;
}

export function TopBar({
  style,
  pageCount,
  photoCount,
  canUndo,
  canRedo,
  theme,
  immichConnected,
  immichLabel,
  railOpen,
  printing = false,
  onToggleRail,
  onStyleChange,
  onUndo,
  onRedo,
  onToggleTheme,
  onOpenImmich,
  onPrint,
  onOpenExport,
  onClearAll,
}: TopBarProps) {
  const toggleDefaultOrientation = (orientation: Orientation) => {
    onStyleChange({ defaultOrientation: orientation });
  };

  return (
    <header
      className="flex h-12 shrink-0 items-center justify-between gap-2 border-b px-3 sm:gap-3 sm:px-4"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Left: Drawer toggle (narrow viewports), Brand & quiet metric readout */}
      <div className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onToggleRail}
          aria-expanded={railOpen}
          aria-controls="sheetfit-left-rail"
          aria-label={railOpen ? 'Close photos and style panel' : 'Open photos and style panel'}
          title="Photos & Sheet style"
          data-active={railOpen || undefined}
          className="sf-btn-ghost sf-transition flex h-8 items-center gap-1.5 px-2 text-[11px] font-medium lg:hidden"
        >
          <PanelLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          <span className="font-mono-tabular">{photoCount}</span>
        </button>

        <div className="flex items-center gap-2">
          <div
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              borderColor: 'var(--border)',
              color: 'var(--accent)',
            }}
            aria-hidden="true"
          >
            <svg viewBox="0 0 18 18" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3.5" y="3.5" width="11" height="11" rx="1.5" />
              <path d="M1.5 5.5V3.5a2 2 0 0 1 2-2h2M16.5 12.5v2a2 2 0 0 1-2 2h-2M9 6.2v5.6M6.2 9h5.6" />
            </svg>
          </div>
          <span className="font-display-editorial hidden text-[18px] font-semibold leading-none tracking-[-0.02em] sm:inline">
            Sheet<span style={{ color: 'var(--accent)' }}>Fit</span>
          </span>
        </div>

        <span
          className="font-mono-tabular hidden text-[11px] xl:inline"
          style={{ color: 'var(--ink-muted)' }}
        >
          {pageCount} {pageCount === 1 ? 'page' : 'pages'} · {photoCount} {photoCount === 1 ? 'photo' : 'photos'}
        </span>
      </div>

      {/* Center: Cohesive paper, orientation, and DPI instrument strip */}
      <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
        <label className="sr-only" htmlFor="paper-size-select">
          Paper size
        </label>
        <select
          id="paper-size-select"
          value={style.paperId}
          onChange={(e) => onStyleChange({ paperId: e.target.value as PaperPresetId | 'custom' })}
          className="sf-control sf-transition h-8 max-w-[132px] truncate px-2 text-[12px] font-medium sm:max-w-none"
        >
          <optgroup label="ISO">
            {PAPER_PRESET_LIST.filter((p) => p.group === 'ISO').map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </optgroup>
          <optgroup label="US">
            {PAPER_PRESET_LIST.filter((p) => p.group === 'US').map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </optgroup>
          <optgroup label="Photo Paper">
            {PAPER_PRESET_LIST.filter((p) => p.group === 'Photo').map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </optgroup>
          <option value="custom">Custom (mm)</option>
        </select>

        {style.paperId === 'custom' && (
          <div className="hidden items-center gap-1 md:flex">
            <input
              type="number"
              min={20}
              max={1500}
              value={style.customWidthMm}
              aria-label="Custom width in mm"
              onChange={(e) => onStyleChange({ customWidthMm: Number(e.target.value) || 210 })}
              className="sf-control font-mono-tabular h-8 w-16 px-2 text-[11px]"
            />
            <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>×</span>
            <input
              type="number"
              min={20}
              max={1500}
              value={style.customHeightMm}
              aria-label="Custom height in mm"
              onChange={(e) => onStyleChange({ customHeightMm: Number(e.target.value) || 297 })}
              className="sf-control font-mono-tabular h-8 w-16 px-2 text-[11px]"
            />
            <span className="font-mono-tabular text-[11px]" style={{ color: 'var(--ink-muted)' }}>mm</span>
          </div>
        )}

        <div
          className="sf-segmented hidden items-center sm:flex"
          role="group"
          aria-label="Default sheet orientation"
        >
          <button
            type="button"
            onClick={() => toggleDefaultOrientation('portrait')}
            title="Default Portrait"
            aria-label="Default Portrait"
            aria-pressed={style.defaultOrientation === 'portrait'}
            data-active={style.defaultOrientation === 'portrait' || undefined}
            className="sf-segmented-btn sf-transition flex h-6.5 w-7 items-center justify-center"
          >
            <RectangleVertical className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => toggleDefaultOrientation('landscape')}
            title="Default Landscape"
            aria-label="Default Landscape"
            aria-pressed={style.defaultOrientation === 'landscape'}
            data-active={style.defaultOrientation === 'landscape' || undefined}
            className="sf-segmented-btn sf-transition flex h-6.5 w-7 items-center justify-center"
          >
            <RectangleHorizontal className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        <div
          className="sf-segmented hidden items-center md:flex"
          role="group"
          aria-label="Export DPI"
        >
          {([150, 300] as DpiOption[]).map((dpiVal) => (
            <button
              key={dpiVal}
              type="button"
              onClick={() => onStyleChange({ dpi: dpiVal })}
              aria-pressed={style.dpi === dpiVal}
              data-active={style.dpi === dpiVal || undefined}
              title={`Export at ${dpiVal} DPI`}
              className="sf-segmented-btn sf-transition font-mono-tabular flex h-6.5 items-center px-2 text-[11px] font-medium"
            >
              {dpiVal}
            </button>
          ))}
        </div>
      </div>

      {/* Right: Quiet ghost utilities + Print + Primary Export */}
      <div className="flex shrink-0 items-center gap-1">
        <div className="hidden items-center gap-0.5 sm:flex">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            className="sf-btn-ghost sf-transition flex h-8 w-8 items-center justify-center disabled:opacity-35"
          >
            <Undo2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
            className="sf-btn-ghost sf-transition flex h-8 w-8 items-center justify-center disabled:opacity-35"
          >
            <Redo2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        <div
          className="mx-1 hidden h-4 w-px lg:block"
          style={{ backgroundColor: 'var(--border-subtle)' }}
          aria-hidden="true"
        />

        <button
          type="button"
          onClick={onOpenImmich}
          title={immichLabel}
          data-active={immichConnected || undefined}
          className="sf-btn-ghost sf-transition hidden h-8 items-center gap-1.5 px-2.5 text-[12px] font-medium lg:flex"
        >
          {immichConnected ? (
            <Wifi className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          ) : (
            <WifiOff className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          )}
          <span>{immichConnected ? 'Immich' : 'Immich'}</span>
        </button>

        <button
          type="button"
          onClick={onClearAll}
          disabled={photoCount === 0}
          title="Clear sheet"
          aria-label="Clear sheet"
          className="sf-btn-danger sf-transition hidden h-8 w-8 items-center justify-center disabled:opacity-35 sm:flex"
        >
          <Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
          aria-label="Toggle theme"
          className="sf-btn-ghost sf-transition flex h-8 w-8 items-center justify-center"
        >
          {theme === 'light' ? (
            <Moon className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          ) : (
            <Sun className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          )}
        </button>

        <div
          className="mx-0.5 hidden h-4 w-px sm:block"
          style={{ backgroundColor: 'var(--border-subtle)' }}
          aria-hidden="true"
        />

        <button
          type="button"
          onClick={onPrint}
          disabled={photoCount === 0 || printing}
          title="Print sheets"
          aria-label="Print sheets"
          className="sf-btn sf-transition flex h-8 items-center gap-1.5 px-2 text-[12px] font-medium disabled:opacity-40 sm:px-2.5"
        >
          {printing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} aria-hidden="true" />
          ) : (
            <Printer className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          )}
          <span className="hidden sm:inline">{printing ? 'Preparing…' : 'Print'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          disabled={photoCount === 0}
          className="sf-btn-primary sf-transition flex h-8 items-center gap-1.5 px-2.5 text-[12px] font-medium disabled:opacity-40 sm:px-3"
        >
          <Download className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          <span>Export</span>
        </button>
      </div>
    </header>
  );
}
