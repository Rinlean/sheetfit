import {
  AlertTriangle,
  Check,
  CheckSquare,
  FolderOpen,
  Loader2,
  Search,
  Settings,
  Square,
  X,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import {
  DEFAULT_IMPORT_CONCURRENCY,
  runBatchImport,
  shouldWarnLargeBatch,
  type BatchImportProgress,
} from '../immich/batchImport';
import {
  fetchImmichAssetBlob,
  getImmichAlbumAssets,
  listImmichAlbums,
  mergeUniqueAssets,
  pingImmich,
  searchImmichAssetsPage,
  type ImmichAlbum,
  type ImmichAsset,
} from '../immich/client';
import { isImmichConfigured, type ImmichSettings } from '../immich/settings';

interface ImmichModalProps {
  settings: ImmichSettings;
  onSaveSettings: (next: ImmichSettings) => void;
  onImportAssets: (items: Array<{ asset: ImmichAsset; blob: Blob }>) => Promise<void>;
  onConnectionStatus: (connected: boolean, label: string) => void;
  onClose: () => void;
}

type Tab = 'recent' | 'albums' | 'search' | 'settings';

export function ImmichModal({
  settings,
  onSaveSettings,
  onImportAssets,
  onConnectionStatus,
  onClose,
}: ImmichModalProps) {
  const configured = isImmichConfigured(settings);
  const [tab, setTab] = useState<Tab>(configured ? 'recent' : 'settings');

  // Settings form state
  const [urlInput, setUrlInput] = useState(settings.baseUrl);
  const [keyInput, setKeyInput] = useState(settings.apiKey);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Browse state
  const [albums, setAlbums] = useState<ImmichAlbum[]>([]);
  const [activeAlbumId, setActiveAlbumId] = useState<string | null>(null);
  const [assets, setAssets] = useState<ImmichAsset[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [thumbMap, setThumbMap] = useState<Map<string, string>>(new Map());
  const [importing, setImporting] = useState(false);
  const [importPhase, setImportPhase] = useState<'downloading' | 'decoding'>('downloading');
  const [cancelling, setCancelling] = useState(false);
  const [importProgress, setImportProgress] = useState<BatchImportProgress | null>(null);
  const [pendingBatch, setPendingBatch] = useState<{
    count: number;
    isFullAlbum: boolean;
    albumName?: string;
  } | null>(null);

  const modalDialogRef = useRef<HTMLDialogElement | null>(null);
  const modalPanelRef = useRef<HTMLDivElement | null>(null);
  const pressedOutsideRef = useRef(false);
  const unmountingRef = useRef(false);
  const thumbMapRef = useRef<Map<string, string>>(new Map());
  const importAbortRef = useRef<AbortController | null>(null);
  const confirmDialogRef = useRef<HTMLDialogElement | null>(null);
  const pendingAssetsRef = useRef<ImmichAsset[]>([]);
  const browseRequestRef = useRef(0);
  const activeSearchQueryRef = useRef('');
  const modalTitleId = useId();
  const progressLabelId = useId();
  const confirmTitleId = useId();
  const confirmDescId = useId();

  // Open as native modal <dialog> for focus containment, top-layer, and focus return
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

  // Clean up object URLs and abort any in-flight import on unmount
  useEffect(() => {
    return () => {
      importAbortRef.current?.abort();
      for (const u of thumbMapRef.current.values()) URL.revokeObjectURL(u);
      thumbMapRef.current.clear();
    };
  }, []);

  // Load thumbnails with bounded concurrency and abort on view change
  useEffect(() => {
    if (!configured || assets.length === 0) return;
    const toFetch = assets.filter((a) => !thumbMapRef.current.has(a.id));
    if (toFetch.length === 0) return;
    const controller = new AbortController();

    void runBatchImport(
      toFetch,
      async (asset, signal) => {
        const blob = await fetchImmichAssetBlob(settings, asset.id, 'thumbnail', signal);
        if (signal.aborted) return;
        const url = URL.createObjectURL(blob);
        if (thumbMapRef.current.has(asset.id)) {
          URL.revokeObjectURL(url);
          return;
        }
        thumbMapRef.current.set(asset.id, url);
        setThumbMap(new Map(thumbMapRef.current));
      },
      { concurrency: 6, signal: controller.signal }
    );

    return () => {
      controller.abort();
    };
  }, [assets, settings, configured]);

  useEffect(() => {
    if (!configured || tab === 'settings') return;
    let cancelled = false;
    const reqId = ++browseRequestRef.current;
    setErrorMsg(null);
    setStatusMsg(null);
    setSelectedIds(new Set());
    setNextPage(null);
    setLoadingMore(false);

    if (tab === 'search') {
      activeSearchQueryRef.current = '';
      setAssets([]);
      setBusy(false);
      return;
    }

    setBusy(true);

    const load = async () => {
      try {
        if (tab === 'recent') {
          const page = await searchImmichAssetsPage(settings, '', 1, 60);
          if (!cancelled && reqId === browseRequestRef.current) {
            setAssets(page.items);
            setNextPage(page.nextPage);
          }
        } else if (tab === 'albums') {
          const list = await listImmichAlbums(settings);
          if (cancelled || reqId !== browseRequestRef.current) return;
          setAlbums(list);
          if (activeAlbumId) {
            const items = await getImmichAlbumAssets(settings, activeAlbumId);
            if (!cancelled && reqId === browseRequestRef.current) setAssets(items);
          } else {
            setAssets([]);
          }
        }
      } catch (err) {
        if (!cancelled && reqId === browseRequestRef.current) {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to load Immich data.');
        }
      } finally {
        if (!cancelled && reqId === browseRequestRef.current) setBusy(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [tab, activeAlbumId, configured, settings.baseUrl, settings.apiKey]);

  const handleTestAndSave = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setBusy(true);
    const candidate: ImmichSettings = {
      baseUrl: urlInput.trim().replace(/\/+$/, ''),
      apiKey: keyInput.trim(),
    };
    try {
      const res = await pingImmich(candidate);
      onSaveSettings(candidate);
      onConnectionStatus(true, `Connected as ${res.user.name}`);
      setStatusMsg(`Connected as ${res.user.name}`);
      setTab('recent');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connection failed.';
      setErrorMsg(msg);
      onConnectionStatus(false, msg);
    } finally {
      setBusy(false);
    }
  };

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (importing) return;
    const reqId = ++browseRequestRef.current;
    activeSearchQueryRef.current = searchQuery;
    setErrorMsg(null);
    setStatusMsg(null);
    setSelectedIds(new Set());
    setNextPage(null);
    setLoadingMore(false);
    setBusy(true);
    try {
      const page = await searchImmichAssetsPage(settings, searchQuery, 1, 60);
      if (reqId === browseRequestRef.current) {
        setAssets(page.items);
        setNextPage(page.nextPage);
      }
    } catch (err) {
      if (reqId === browseRequestRef.current) {
        setErrorMsg(err instanceof Error ? err.message : 'Search failed.');
      }
    } finally {
      if (reqId === browseRequestRef.current) setBusy(false);
    }
  };

  const handleLoadMore = async () => {
    if (importing || busy || loadingMore || nextPage === null) return;
    const reqId = browseRequestRef.current;
    const targetPage = nextPage;
    const query = tab === 'search' ? activeSearchQueryRef.current : '';
    setLoadingMore(true);
    setErrorMsg(null);
    try {
      const page = await searchImmichAssetsPage(settings, query, targetPage, 60);
      if (reqId === browseRequestRef.current) {
        setAssets((prev) => mergeUniqueAssets(prev, page.items));
        setNextPage(page.nextPage);
      }
    } catch (err) {
      if (reqId === browseRequestRef.current) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to load more photos.');
      }
    } finally {
      if (reqId === browseRequestRef.current) setLoadingMore(false);
    }
  };

  const pickedAssets = assets.filter((a) => selectedIds.has(a.id));
  const selectedCount = pickedAssets.length;
  const allSelected = assets.length > 0 && selectedCount === assets.length;
  const activeAlbum = activeAlbumId ? albums.find((a) => a.id === activeAlbumId) ?? null : null;

  const toggleSelect = (id: string) => {
    if (importing) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectAll = () => {
    if (importing || assets.length === 0) return;
    setSelectedIds(new Set(assets.map((a) => a.id)));
  };

  const handleClearSelection = () => {
    if (importing) return;
    setSelectedIds(new Set());
  };

  const executeImport = async (picked: ImmichAsset[]) => {
    if (picked.length === 0) return;
    const controller = new AbortController();
    importAbortRef.current = controller;
    setImporting(true);
    setImportPhase('downloading');
    setCancelling(false);
    setErrorMsg(null);
    setStatusMsg(null);
    setImportProgress({ completed: 0, failed: 0, processed: 0, total: picked.length });

    try {
      const result = await runBatchImport(
        picked,
        async (asset, signal) => {
          const blob = await fetchImmichAssetBlob(settings, asset.id, 'original', signal);
          return { asset, blob };
        },
        {
          concurrency: DEFAULT_IMPORT_CONCURRENCY,
          signal: controller.signal,
          onProgress: setImportProgress,
        }
      );

      if (result.cancelled) {
        setStatusMsg('Import cancelled.');
        return;
      }

      if (result.completed.length === 0) {
        const firstErr = result.failed[0]?.error.message;
        setErrorMsg(firstErr || 'Failed to import selected photos.');
        return;
      }

      setImportPhase('decoding');
      await onImportAssets(result.completed);

      if (result.failed.length > 0) {
        const failedIds = new Set(result.failed.map((f) => f.item.id));
        setSelectedIds(failedIds);
        setErrorMsg(
          `Imported ${result.completed.length} ${result.completed.length === 1 ? 'photo' : 'photos'}; ${result.failed.length} failed to download.`
        );
        return;
      }

      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to import selected photos.');
    } finally {
      importAbortRef.current = null;
      setImporting(false);
      setCancelling(false);
      setImportProgress(null);
    }
  };

  const handleImportSelected = () => {
    if (pickedAssets.length === 0 || importing) return;
    const isFullAlbum = tab === 'albums' && activeAlbumId !== null && allSelected;
    if (shouldWarnLargeBatch(pickedAssets.length, { isFullAlbum })) {
      pendingAssetsRef.current = pickedAssets;
      setPendingBatch({
        count: pickedAssets.length,
        isFullAlbum,
        albumName: activeAlbum?.albumName,
      });
      confirmDialogRef.current?.showModal();
      return;
    }
    void executeImport(pickedAssets);
  };

  const handleConfirmDialogClose = () => {
    const dialog = confirmDialogRef.current;
    const choice = dialog?.returnValue ?? '';
    if (dialog) dialog.returnValue = '';
    const batch = pendingAssetsRef.current;
    pendingAssetsRef.current = [];
    setPendingBatch(null);
    if (choice === 'confirm' && batch.length > 0) {
      void executeImport(batch);
    }
  };

  const handleCancelImport = () => {
    if (!importAbortRef.current) return;
    setCancelling(true);
    importAbortRef.current.abort();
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
      className="sf-dialog-modal w-[820px]"
      aria-labelledby={modalTitleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!importing) onClose();
      }}
      onClose={() => {
        if (unmountingRef.current || modalDialogRef.current?.open) return;
        if (importing) {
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
        if (pressedOutsideRef.current && !importing && isOutsidePanel(e)) {
          onClose();
        }
        pressedOutsideRef.current = false;
      }}
    >
      <div
        ref={modalPanelRef}
        className="flex h-[82vh] w-full flex-col overflow-hidden rounded-[8px] border paper-sheet-shadow"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b px-4 py-3" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center gap-3">
            <h1 id={modalTitleId} className="text-[14px] font-semibold tracking-[-0.01em]">Immich Library</h1>
            <div
              role="tablist"
              aria-label="Immich views"
              className="flex items-center gap-1 rounded-[6px] border p-0.5"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
            >
              {(['recent', 'albums', 'search', 'settings'] as Tab[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  disabled={importing}
                  onClick={() => setTab(t)}
                  className="flex h-6.5 items-center gap-1 rounded-[4px] px-2 text-[11px] font-medium capitalize sf-transition disabled:opacity-50"
                  style={{
                    backgroundColor: tab === t ? 'var(--surface)' : 'transparent',
                    color: tab === t ? 'var(--accent)' : 'var(--ink-muted)',
                  }}
                >
                  {t === 'settings' && <Settings className="h-3 w-3" strokeWidth={1.6} />}
                  {t === 'search' && <Search className="h-3 w-3" strokeWidth={1.6} />}
                  {t === 'albums' && <FolderOpen className="h-3 w-3" strokeWidth={1.6} />}
                  <span>{t}</span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            aria-label="Close Immich modal"
            className="flex h-7 w-7 items-center justify-center rounded-[6px] disabled:opacity-40"
            style={{ color: 'var(--ink-muted)' }}
          >
            <X className="h-4 w-4" strokeWidth={1.6} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {errorMsg && (
            <div
              className="mb-3 rounded-[6px] border px-3 py-2 text-[12px]"
              style={{ backgroundColor: 'var(--danger-surface)', borderColor: 'var(--danger)', color: 'var(--danger)' }}
            >
              {errorMsg}
            </div>
          )}
          {statusMsg && (
            <div
              className="mb-3 rounded-[6px] border px-3 py-2 text-[12px]"
              style={{ backgroundColor: 'var(--accent-surface)', borderColor: 'var(--accent-border)', color: 'var(--accent)' }}
            >
              {statusMsg}
            </div>
          )}

          {tab === 'settings' ? (
            <div className="mx-auto flex max-w-[460px] flex-col gap-3 py-4">
              <p className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
                Connect to your local Immich server through SheetFit&apos;s built-in <span className="font-mono-tabular">127.0.0.1</span> proxy. Settings stay in your browser&apos;s local storage and are never hardcoded.
              </p>

              <label className="flex flex-col gap-1">
                <span className="micro-label">Immich Server URL</span>
                <input
                  type="url"
                  placeholder="http://192.168.1.10:2283"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  className="font-mono-tabular h-9 rounded-[6px] border px-2.5 text-[12px]"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="micro-label">API Key</span>
                <input
                  type="password"
                  placeholder="Paste Immich API key"
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  className="font-mono-tabular h-9 rounded-[6px] border px-2.5 text-[12px]"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
                />
              </label>

              <div className="mt-1 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleTestAndSave}
                  className="flex h-8 items-center gap-1.5 rounded-[6px] px-3 text-[12px] font-semibold text-white disabled:opacity-50"
                  style={{ backgroundColor: 'var(--accent-fill)' }}
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Test &amp; Save</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {tab === 'search' && (
                <form onSubmit={handleSearchSubmit} className="flex gap-2">
                  <input
                    type="text"
                    disabled={importing}
                    placeholder="Search by filename (e.g. IMG_2026)"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-8 flex-1 rounded-[6px] border px-2.5 text-[12px] disabled:opacity-50"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
                  />
                  <button
                    type="submit"
                    disabled={importing}
                    className="h-8 rounded-[6px] border px-3 text-[12px] font-medium disabled:opacity-50"
                    style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }}
                  >
                    Search
                  </button>
                </form>
              )}

              {tab === 'albums' && (
                <div className="flex flex-wrap gap-2">
                  {albums.map((album) => (
                    <button
                      key={album.id}
                      type="button"
                      disabled={importing}
                      onClick={() => setActiveAlbumId(album.id)}
                      className="rounded-[6px] border px-2.5 py-1.5 text-[12px] sf-transition disabled:opacity-50"
                      style={{
                        backgroundColor: activeAlbumId === album.id ? 'var(--accent-surface)' : 'var(--surface-subtle)',
                        borderColor: activeAlbumId === album.id ? 'var(--accent)' : 'var(--border)',
                        color: activeAlbumId === album.id ? 'var(--accent)' : 'var(--ink)',
                      }}
                    >
                      <span>{album.albumName}</span>
                      <span className="font-mono-tabular ml-1.5 text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                        {album.assetCount}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {!busy && assets.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border px-2.5 py-1.5" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}>
                  <span className="font-mono-tabular text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    {activeAlbum ? `${activeAlbum.albumName} · ` : ''}
                    {assets.length} {assets.length === 1 ? 'photo' : 'photos'} in view
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={importing || allSelected}
                      onClick={handleSelectAll}
                      className="flex h-6.5 items-center gap-1 rounded-[5px] border px-2 text-[11px] font-medium sf-transition disabled:opacity-45"
                      style={{
                        borderColor: 'var(--border)',
                        backgroundColor: 'var(--surface)',
                        color: 'var(--ink)',
                      }}
                    >
                      <CheckSquare className="h-3 w-3" strokeWidth={1.6} />
                      <span>Select All ({assets.length})</span>
                    </button>
                    <button
                      type="button"
                      disabled={importing || selectedCount === 0}
                      onClick={handleClearSelection}
                      className="flex h-6.5 items-center gap-1 rounded-[5px] border px-2 text-[11px] font-medium sf-transition disabled:opacity-45"
                      style={{
                        borderColor: 'var(--border)',
                        backgroundColor: 'var(--surface)',
                        color: 'var(--ink-muted)',
                      }}
                    >
                      <Square className="h-3 w-3" strokeWidth={1.6} />
                      <span>Clear Selection</span>
                    </button>
                  </div>
                </div>
              )}

              {busy ? (
                <div className="flex items-center justify-center py-12" style={{ color: 'var(--ink-muted)' }}>
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                  {assets.map((asset) => {
                    const selected = selectedIds.has(asset.id);
                    const thumb = thumbMap.get(asset.id);
                    return (
                      <button
                        key={asset.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleSelect(asset.id)}
                        className="relative aspect-square overflow-hidden rounded-[6px] border text-left"
                        style={{
                          backgroundColor: 'var(--surface-subtle)',
                          borderColor: selected ? 'var(--accent)' : 'var(--border)',
                        }}
                      >
                        {thumb && <img src={thumb} alt={asset.originalFileName} className="h-full w-full object-cover" />}
                        <span
                          className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full border"
                          style={{
                            backgroundColor: selected ? 'var(--accent-fill)' : 'rgba(17,22,24,0.45)',
                            borderColor: selected ? 'var(--accent-fill)' : 'rgba(255,255,255,0.6)',
                            color: '#fff',
                          }}
                        >
                          {selected && <Check className="h-3 w-3" strokeWidth={2.5} />}
                        </span>
                        <span className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-1.5 py-0.5 text-[10px] text-white">
                          {asset.originalFileName}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {!busy && (tab === 'recent' || tab === 'search') && nextPage !== null && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    disabled={loadingMore || importing}
                    onClick={handleLoadMore}
                    className="flex h-8 items-center gap-1.5 rounded-[6px] border px-3.5 text-[12px] font-medium sf-transition disabled:opacity-45"
                    style={{
                      borderColor: 'var(--border)',
                      backgroundColor: 'var(--surface-subtle)',
                      color: 'var(--ink)',
                    }}
                  >
                    {loadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>{loadingMore ? 'Loading…' : 'Load more photos'}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        {tab !== 'settings' && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-2.5" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}>
            {importing && importProgress ? (
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <progress
                  className="sf-progress h-1.5 w-36 shrink-0 sm:w-52"
                  value={importProgress.processed}
                  max={importProgress.total}
                  aria-labelledby={progressLabelId}
                />
                <span
                  id={progressLabelId}
                  role="status"
                  aria-live="polite"
                  className="font-mono-tabular truncate text-[11px]"
                  style={{ color: 'var(--ink)' }}
                >
                  {importPhase === 'decoding'
                    ? `Decoding ${importProgress.completed} ${importProgress.completed === 1 ? 'photo' : 'photos'}…`
                    : cancelling
                      ? `Cancelling… (${importProgress.processed} / ${importProgress.total})`
                      : `Importing ${importProgress.processed} / ${importProgress.total}…`}
                </span>
              </div>
            ) : (
              <span className="font-mono-tabular text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                {selectedCount} selected
              </span>
            )}

            <div className="flex items-center gap-2">
              {importing ? (
                <button
                  type="button"
                  disabled={cancelling || importPhase === 'decoding'}
                  onClick={handleCancelImport}
                  className="flex h-8 items-center gap-1.5 rounded-[6px] border px-3 text-[12px] font-medium sf-transition disabled:opacity-50"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundColor: 'var(--surface)',
                    color: 'var(--ink)',
                  }}
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.6} />
                  <span>{cancelling ? 'Cancelling…' : 'Cancel'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={selectedCount === 0}
                  onClick={handleImportSelected}
                  className="flex h-8 items-center gap-1.5 rounded-[6px] px-3 text-[12px] font-semibold text-white disabled:opacity-40"
                  style={{ backgroundColor: 'var(--accent-fill)' }}
                >
                  <span>
                    {selectedCount > 0 ? `Import Selected (${selectedCount})` : 'Import Selected'}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Large-batch warning confirmation dialog (native modal <dialog>) */}
      <dialog
        ref={confirmDialogRef}
        className="sf-dialog"
        aria-labelledby={confirmTitleId}
        aria-describedby={confirmDescId}
        onClose={handleConfirmDialogClose}
      >
        <div
          className="overflow-hidden rounded-[8px] border paper-sheet-shadow"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--warn-border)' }}
        >
          <div
            className="flex items-start gap-2.5 border-b px-4 py-3"
            style={{ backgroundColor: 'var(--warn-surface)', borderColor: 'var(--warn-border)' }}
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--warn)' }} strokeWidth={1.8} />
            <div className="min-w-0">
              <h1 id={confirmTitleId} className="text-[13px] font-semibold" style={{ color: 'var(--warn)' }}>
                {pendingBatch?.isFullAlbum
                  ? `Import full album (${pendingBatch.count} photos)?`
                  : `Import ${pendingBatch?.count ?? 0} full-resolution photos?`}
              </h1>
              {pendingBatch?.albumName && (
                <p className="font-mono-tabular mt-0.5 truncate text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {pendingBatch.albumName}
                </p>
              )}
            </div>
          </div>

          <div id={confirmDescId} className="space-y-2 px-4 py-3 text-[12px]" style={{ color: 'var(--ink)' }}>
            <p>
              SheetFit downloads full-resolution originals from Immich so prints stay sharp at 300 DPI. Importing a large batch at once can take extra time and increase:
            </p>
            <ul className="list-disc space-y-1 pl-4 text-[11.5px]" style={{ color: 'var(--ink-muted)' }}>
              <li>Browser memory usage while decoding and rendering sheets</li>
              <li>Local <span className="font-mono-tabular">IndexedDB</span> draft storage size</li>
              <li>Download time over your local network ({DEFAULT_IMPORT_CONCURRENCY} files at a time)</li>
            </ul>
          </div>

          <form
            method="dialog"
            className="flex items-center justify-end gap-2 border-t px-4 py-2.5"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
          >
            <button
              type="submit"
              value="cancel"
              autoFocus
              className="h-8 rounded-[6px] border px-3 text-[12px] font-medium"
              style={{
                borderColor: 'var(--border)',
                backgroundColor: 'var(--surface)',
                color: 'var(--ink)',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              value="confirm"
              className="h-8 rounded-[6px] px-3 text-[12px] font-semibold text-white"
              style={{ backgroundColor: 'var(--warn)' }}
            >
              Import {pendingBatch?.count ?? 0} Photos
            </button>
          </form>
        </div>
      </dialog>
    </dialog>
  );
}
