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
      className="flex h-[52px] shrink-0 items-center justify-between gap-3 border-b px-4"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
      }}
    >
      {/* Left: Drawer toggle (narrow viewports), Brand & live metric readout */}
      <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={onToggleRail}
          aria-expanded={railOpen}
          aria-controls="sheetfit-left-rail"
          aria-label={railOpen ? 'Close photos and style panel' : 'Open photos and style panel'}
          title="Photos & Sheet Style"
          className="flex h-8 items-center gap-1.5 rounded-[6px] border px-2 text-[11px] font-medium sf-transition lg:hidden"
          style={{
            backgroundColor: railOpen ? 'var(--accent-surface)' : 'var(--surface)',
            borderColor: railOpen ? 'var(--accent-border)' : 'var(--border)',
            color: railOpen ? 'var(--accent)' : 'var(--ink)',
          }}
        >
          <PanelLeft className="h-3.5 w-3.5" strokeWidth={1.6} />
          <span className="font-mono-tabular">{photoCount}</span>
        </button>

        <div className="flex items-center gap-2">
          <div
            className="flex h-7 w-7 items-center justify-center rounded-[6px] border"
            style={{
              backgroundColor: 'var(--accent-surface)',
              borderColor: 'var(--accent-border)',
              color: 'var(--accent)',
            }}
            aria-hidden="true"
          >
            <svg viewBox="0 0 18 18" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3.5" y="3.5" width="11" height="11" rx="1.5" />
              <path d="M1.5 5.5V3.5a2 2 0 0 1 2-2h2M16.5 12.5v2a2 2 0 0 1-2 2h-2M9 6.2v5.6M6.2 9h5.6" />
            </svg>
          </div>
          <span className="font-display-editorial text-[19px] font-semibold leading-none tracking-[-0.02em]">
            Sheet<span className="italic" style={{ color: 'var(--accent)' }}>Fit</span>
          </span>
        </div>

        <div
          className="hidden items-center gap-2 rounded-full border px-2.5 py-0.5 sm:flex"
          style={{
            backgroundColor: 'var(--surface-subtle)',
            borderColor: 'var(--border)',
          }}
        >
          <span className="font-mono-tabular text-[10px] font-medium uppercase tracking-[0.06em]" style={{ color: 'var(--ink-muted)' }}>
            {pageCount} {pageCount === 1 ? 'PAGE' : 'PAGES'} · {photoCount} {photoCount === 1 ? 'PHOTO' : 'PHOTOS'} · {style.dpi} DPI
          </span>
        </div>
      </div>

      {/* Center: Paper size, orientation, DPI */}
      <div className="flex items-center gap-2">
        <label className="sr-only" htmlFor="paper-size-select">
          Paper size
        </label>
        <select
          id="paper-size-select"
          value={style.paperId}
          onChange={(e) => onStyleChange({ paperId: e.target.value as PaperPresetId | 'custom' })}
          className="h-8 rounded-[6px] border px-2 text-[12px] font-medium sf-transition"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--ink)',
          }}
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
              className="font-mono-tabular h-8 w-16 rounded-[6px] border px-2 text-[11px]"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
            />
            <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>×</span>
            <input
              type="number"
              min={20}
              max={1500}
              value={style.customHeightMm}
              aria-label="Custom height in mm"
              onChange={(e) => onStyleChange({ customHeightMm: Number(e.target.value) || 297 })}
              className="font-mono-tabular h-8 w-16 rounded-[6px] border px-2 text-[11px]"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
            />
            <span className="micro-label">mm</span>
          </div>
        )}

        <div
          className="hidden items-center rounded-[6px] border p-0.5 sm:flex"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
          role="group"
          aria-label="Default sheet orientation"
        >
          <button
            type="button"
            onClick={() => toggleDefaultOrientation('portrait')}
            title="Default Portrait"
            className="flex h-6.5 w-7 items-center justify-center rounded-[4px] sf-transition"
            style={{
              backgroundColor: style.defaultOrientation === 'portrait' ? 'var(--surface)' : 'transparent',
              color: style.defaultOrientation === 'portrait' ? 'var(--accent)' : 'var(--ink-muted)',
            }}
          >
            <RectangleVertical className="h-3.5 w-3.5" strokeWidth={1.6} />
          </button>
          <button
            type="button"
            onClick={() => toggleDefaultOrientation('landscape')}
            title="Default Landscape"
            className="flex h-6.5 w-7 items-center justify-center rounded-[4px] sf-transition"
            style={{
              backgroundColor: style.defaultOrientation === 'landscape' ? 'var(--surface)' : 'transparent',
              color: style.defaultOrientation === 'landscape' ? 'var(--accent)' : 'var(--ink-muted)',
            }}
          >
            <RectangleHorizontal className="h-3.5 w-3.5" strokeWidth={1.6} />
          </button>
        </div>

        <select
          aria-label="Export DPI"
          value={style.dpi}
          onChange={(e) => onStyleChange({ dpi: Number(e.target.value) as DpiOption })}
          className="font-mono-tabular hidden h-8 rounded-[6px] border px-2 text-[11px] font-medium md:block"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--ink)',
          }}
        >
          <option value={150}>150 DPI</option>
          <option value={300}>300 DPI</option>
        </select>
      </div>

      {/* Right: Undo/Redo, Immich, Theme, Clear, Export */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
          className="flex h-8 w-8 items-center justify-center rounded-[6px] border sf-transition disabled:opacity-35"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)', color: 'var(--ink)' }}
        >
          <Undo2 className="h-3.5 w-3.5" strokeWidth={1.6} />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo (Ctrl+Y)"
          aria-label="Redo"
          className="flex h-8 w-8 items-center justify-center rounded-[6px] border sf-transition disabled:opacity-35"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)', color: 'var(--ink)' }}
        >
          <Redo2 className="h-3.5 w-3.5" strokeWidth={1.6} />
        </button>

        <button
          type="button"
          onClick={onOpenImmich}
          title={immichLabel}
          className="hidden h-8 items-center gap-1.5 rounded-[6px] border px-2.5 text-[11px] font-medium sf-transition lg:flex"
          style={{
            backgroundColor: immichConnected ? 'var(--accent-surface)' : 'var(--surface)',
            borderColor: immichConnected ? 'var(--accent-border)' : 'var(--border)',
            color: immichConnected ? 'var(--accent)' : 'var(--ink-muted)',
          }}
        >
          {immichConnected ? <Wifi className="h-3.5 w-3.5" strokeWidth={1.6} /> : <WifiOff className="h-3.5 w-3.5" strokeWidth={1.6} />}
          <span>{immichConnected ? 'Immich' : 'Connect Immich'}</span>
        </button>

        <button
          type="button"
          onClick={onClearAll}
          disabled={photoCount === 0}
          title="Clear sheet"
          aria-label="Clear sheet"
          className="flex h-8 w-8 items-center justify-center rounded-[6px] border sf-transition disabled:opacity-35"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)', color: 'var(--ink-muted)' }}
        >
          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.6} />
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
          aria-label="Toggle theme"
          className="flex h-8 w-8 items-center justify-center rounded-[6px] border sf-transition"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)', color: 'var(--ink)' }}
        >
          {theme === 'light' ? <Moon className="h-3.5 w-3.5" strokeWidth={1.6} /> : <Sun className="h-3.5 w-3.5" strokeWidth={1.6} />}
        </button>

        <button
          type="button"
          onClick={onPrint}
          disabled={photoCount === 0 || printing}
          title="Print sheets"
          aria-label="Print sheets"
          className="flex h-8 items-center gap-1.5 rounded-[6px] border px-2.5 text-[12px] font-medium sf-transition disabled:opacity-40"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)', color: 'var(--ink)' }}
        >
          {printing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.7} />
          ) : (
            <Printer className="h-3.5 w-3.5" strokeWidth={1.6} />
          )}
          <span className="hidden sm:inline">{printing ? 'Preparing…' : 'Print'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          disabled={photoCount === 0}
          className="flex h-8 items-center gap-1.5 rounded-[6px] px-3 text-[12px] font-semibold text-white sf-transition disabled:opacity-40"
          style={{ backgroundColor: 'var(--accent-fill)' }}
        >
          <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>Export</span>
        </button>
      </div>
    </header>
  );
}
