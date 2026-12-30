import { CloudUpload, Download, Loader2, Printer, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import {
  addAssetToImmichAlbum,
  createImmichAlbum,
  listImmichAlbums,
  uploadCollageToImmich,
  type ImmichAlbum,
} from '../immich/client';
import { isImmichConfigured, type ImmichSettings } from '../immich/settings';
import {
  buildExportFilename,
  exportAllPagesAsZip,
  exportPagesAsPdf,
  exportSinglePageBlob,
  triggerDownload,
  type ExportFormat,
} from '../render/exporter';
import { printPages } from '../render/print';
import type { PageLayout, PhotoItem, SheetStyle } from '../core/types';

interface ExportModalProps {
  pages: PageLayout[];
  photosById: Map<string, PhotoItem>;
  imagesById: Map<string, HTMLImageElement>;
  style: SheetStyle;
  initialPageIndex?: number | null;
  immichSettings: ImmichSettings;
  onClose: () => void;
}

export function ExportModal({
  pages,
  photosById,
  imagesById,
  style,
  initialPageIndex = null,
  immichSettings,
  onClose,
}: ExportModalProps) {
  const [format, setFormat] = useState<ExportFormat>(pages.length > 1 && initialPageIndex === null ? 'pdf' : 'png');
  const [scope, setScope] = useState<'all' | 'single'>(initialPageIndex !== null ? 'single' : 'all');
  const [pageIdx, setPageIdx] = useState<number>(initialPageIndex ?? 0);
  const [quality, setQuality] = useState<number>(0.92);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Immich save-back
  const immichReady = isImmichConfigured(immichSettings);
  const [albums, setAlbums] = useState<ImmichAlbum[]>([]);
  const [targetAlbumId, setTargetAlbumId] = useState<string>('');
  const [newAlbumName, setNewAlbumName] = useState('');

  const modalDialogRef = useRef<HTMLDialogElement | null>(null);
  const modalPanelRef = useRef<HTMLDivElement | null>(null);
  const pressedOutsideRef = useRef(false);
  const unmountingRef = useRef(false);
  const titleId = useId();

  useEffect(() => {
    unmountingRef.current = false;
    const dialog = modalDialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
    return () => {
      unmountingRef.current = true;
      if (dialog?.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    if (!immichReady) return;
    listImmichAlbums(immichSettings)
      .then(setAlbums)
      .catch(() => {
        // Ignore silently until user clicks save-back
      });
  }, [immichReady, immichSettings]);

  const selectedPages = scope === 'single' ? [pages[pageIdx]].filter(Boolean) : pages;

  const handleDownload = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      if (format === 'pdf') {
        const blob = await exportPagesAsPdf(selectedPages, photosById, imagesById, style, quality);
        triggerDownload(blob, buildExportFilename(style, 'pdf', scope === 'single' ? pageIdx : undefined));
      } else if (selectedPages.length === 1) {
        const blob = await exportSinglePageBlob(selectedPages[0], photosById, imagesById, style, format, quality);
        const ext = format === 'png' ? 'png' : 'jpg';
        triggerDownload(blob, buildExportFilename(style, ext, selectedPages[0].pageIndex));
      } else {
        const blob = await exportAllPagesAsZip(selectedPages, photosById, imagesById, style, format, quality);
        triggerDownload(blob, buildExportFilename(style, 'zip'));
      }
      setMessage('Export downloaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePrint = async () => {
    if (selectedPages.length === 0) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await printPages(selectedPages, photosById, imagesById, style);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open print dialog.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveToImmich = async () => {
    if (!immichReady) return;
    if (targetAlbumId === '__new__' && !newAlbumName.trim()) {
      setError('Enter a name for the new Immich album.');
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    const uploadedIds: string[] = [];
    try {
      const uploadFormat = format === 'jpeg' ? 'jpeg' : 'png';
      const ext = uploadFormat === 'png' ? 'png' : 'jpg';

      for (const p of selectedPages) {
        const blob = await exportSinglePageBlob(p, photosById, imagesById, style, uploadFormat, quality);
        const res = await uploadCollageToImmich(immichSettings, blob, buildExportFilename(style, ext, p.pageIndex));
        uploadedIds.push(res.id);
      }

      if (uploadedIds.length > 0) {
        let albumId = targetAlbumId;
        if (targetAlbumId === '__new__') {
          const created = await createImmichAlbum(immichSettings, newAlbumName.trim());
          albumId = created.id;
        }
        if (albumId && albumId !== '__new__') {
          await addAssetToImmichAlbum(immichSettings, albumId, uploadedIds);
        }
      }

      setMessage(`Saved ${uploadedIds.length} ${uploadedIds.length === 1 ? 'page' : 'pages'} to Immich.`);
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Failed to save to Immich.';
      if (uploadedIds.length > 0) {
        setError(
          `Uploaded ${uploadedIds.length} of ${selectedPages.length} pages before an error occurred: ${reason}`
        );
      } else {
        setError(reason);
      }
    } finally {
      setBusy(false);
    }
  };

  const isOutsidePanel = (e: React.PointerEvent<HTMLDialogElement>) => {
    const panel = modalPanelRef.current;
    if (!panel) return false;
    const r = panel.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  return (
    <dialog
      ref={modalDialogRef}
      className="sf-dialog-modal w-[460px]"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClose={() => {
        if (unmountingRef.current || modalDialogRef.current?.open) return;
        if (busy) {
          modalDialogRef.current?.showModal();
        } else {
          onClose();
        }
      }}
      onPointerDown={(e) => {
        if (e.target === modalDialogRef.current) {
          pressedOutsideRef.current = isOutsidePanel(e);
        } else {
          pressedOutsideRef.current = false;
        }
      }}
      onPointerUp={(e) => {
        if (pressedOutsideRef.current && !busy && isOutsidePanel(e)) {
          onClose();
        }
        pressedOutsideRef.current = false;
      }}
    >
      <div
        ref={modalPanelRef}
        className="w-full rounded-[8px] border paper-sheet-shadow"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center justify-between border-b px-4 py-3" style={{ borderColor: 'var(--border)' }}>
          <h1 id={titleId} className="text-[14px] font-semibold tracking-[-0.01em]">Export Sheet</h1>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close export modal"
            className="flex h-7 w-7 items-center justify-center rounded-[6px] disabled:opacity-40"
            style={{ color: 'var(--ink-muted)' }}
          >
            <X className="h-4 w-4" strokeWidth={1.6} />
          </button>
        </div>

        <div className="flex flex-col gap-3 p-4">
          {error && (
            <div className="rounded-[6px] border px-3 py-2 text-[12px]" style={{ backgroundColor: 'var(--danger-surface)', borderColor: 'var(--danger)', color: 'var(--danger)' }}>
              {error}
            </div>
          )}
          {message && (
            <div className="rounded-[6px] border px-3 py-2 text-[12px]" style={{ backgroundColor: 'var(--accent-surface)', borderColor: 'var(--accent-border)', color: 'var(--accent)' }}>
              {message}
            </div>
          )}

          {/* Format picker */}
          <div className="flex flex-col gap-1">
            <span className="micro-label">Format</span>
            <div className="grid grid-cols-3 gap-2">
              {(['png', 'jpeg', 'pdf'] as ExportFormat[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFormat(f)}
                  className="h-9 rounded-[6px] border text-[12px] font-semibold uppercase sf-transition"
                  style={{
                    backgroundColor: format === f ? 'var(--accent-surface)' : 'var(--surface-subtle)',
                    borderColor: format === f ? 'var(--accent)' : 'var(--border)',
                    color: format === f ? 'var(--accent)' : 'var(--ink)',
                  }}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {/* Scope picker */}
          {pages.length > 1 && (
            <div className="flex flex-col gap-1">
              <span className="micro-label">Pages</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setScope('all')}
                  className="h-8 flex-1 rounded-[6px] border text-[12px] font-medium"
                  style={{
                    backgroundColor: scope === 'all' ? 'var(--accent-surface)' : 'var(--surface)',
                    borderColor: scope === 'all' ? 'var(--accent)' : 'var(--border)',
                    color: scope === 'all' ? 'var(--accent)' : 'var(--ink)',
                  }}
                >
                  All pages ({pages.length}){format !== 'pdf' ? ' · ZIP' : ''}
                </button>
                <button
                  type="button"
                  onClick={() => setScope('single')}
                  className="h-8 flex-1 rounded-[6px] border text-[12px] font-medium"
                  style={{
                    backgroundColor: scope === 'single' ? 'var(--accent-surface)' : 'var(--surface)',
                    borderColor: scope === 'single' ? 'var(--accent)' : 'var(--border)',
                    color: scope === 'single' ? 'var(--accent)' : 'var(--ink)',
                  }}
                >
                  Single page
                </button>
              </div>
              {scope === 'single' && (
                <select
                  value={pageIdx}
                  onChange={(e) => setPageIdx(Number(e.target.value))}
                  className="mt-1 h-8 rounded-[6px] border px-2 text-[12px]"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
                >
                  {pages.map((p) => (
                    <option key={p.pageIndex} value={p.pageIndex}>
                      Page {p.pageIndex + 1} ({p.orientation})
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {/* Quality slider */}
          {(format === 'jpeg' || format === 'pdf') && (
            <label className="flex flex-col gap-1">
              <span className="flex items-center justify-between">
                <span className="micro-label">JPEG Quality</span>
                <span className="font-mono-tabular text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {Math.round(quality * 100)}%
                </span>
              </span>
              <input
                type="range"
                min={0.6}
                max={1}
                step={0.02}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="sf-range"
              />
            </label>
          )}

          {/* Resolution summary */}
          <div
            className="rounded-[6px] border px-3 py-2 font-mono-tabular text-[11px]"
            style={{ backgroundColor: 'var(--surface-subtle)', borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
          >
            Resolution: {style.dpi} DPI · {selectedPages.length} {selectedPages.length === 1 ? 'sheet' : 'sheets'}
            {format === 'pdf' ? ' · Exact physical mm page size' : ''}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy || selectedPages.length === 0}
              onClick={handleDownload}
              className="flex h-9 flex-1 items-center justify-center gap-2 rounded-[6px] text-[12px] font-semibold text-white disabled:opacity-45"
              style={{ backgroundColor: 'var(--accent-fill)' }}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" strokeWidth={1.7} />}
              <span>Download {format.toUpperCase()}</span>
            </button>
            <button
              type="button"
              disabled={busy || selectedPages.length === 0}
              onClick={handlePrint}
              className="flex h-9 items-center justify-center gap-1.5 rounded-[6px] border px-3.5 text-[12px] font-semibold disabled:opacity-45"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            >
              <Printer className="h-4 w-4" strokeWidth={1.6} />
              <span>Print</span>
            </button>
          </div>

          {/* Optional Save Back to Immich */}
          {immichReady && (
            <div className="mt-1 flex flex-col gap-2 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
              <span className="micro-label">Save to Immich</span>
              <select
                value={targetAlbumId}
                onChange={(e) => setTargetAlbumId(e.target.value)}
                className="h-8 rounded-[6px] border px-2 text-[12px]"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
              >
                <option value="">Library only (no album)</option>
                {albums.map((a) => (
                  <option key={a.id} value={a.id}>
                    Add to: {a.albumName}
                  </option>
                ))}
                <option value="__new__">+ Create new album...</option>
              </select>

              {targetAlbumId === '__new__' && (
                <input
                  type="text"
                  placeholder="New album name"
                  value={newAlbumName}
                  onChange={(e) => setNewAlbumName(e.target.value)}
                  className="h-8 rounded-[6px] border px-2.5 text-[12px]"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
                />
              )}

              <button
                type="button"
                disabled={busy || selectedPages.length === 0}
                onClick={handleSaveToImmich}
                className="flex h-8 w-full items-center justify-center gap-1.5 rounded-[6px] border text-[12px] font-medium disabled:opacity-45"
                style={{
                  backgroundColor: 'var(--accent-surface)',
                  borderColor: 'var(--accent-border)',
                  color: 'var(--accent)',
                }}
              >
                <CloudUpload className="h-3.5 w-3.5" strokeWidth={1.6} />
                <span>Save {selectedPages.length === 1 ? 'page' : `${selectedPages.length} pages`} to Immich</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
