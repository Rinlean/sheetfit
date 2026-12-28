import {
  Check,
  FolderOpen,
  Loader2,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  fetchImmichAssetBlob,
  getImmichAlbumAssets,
  listImmichAlbums,
  pingImmich,
  searchImmichAssets,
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
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [thumbMap, setThumbMap] = useState<Map<string, string>>(new Map());
  const [importing, setImporting] = useState(false);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      for (const u of thumbMap.values()) URL.revokeObjectURL(u);
    };
  }, []);

  // Load thumbnails lazily for visible assets
  useEffect(() => {
    if (!configured || assets.length === 0) return;
    let cancelled = false;
    for (const asset of assets.slice(0, 60)) {
      if (thumbMap.has(asset.id)) continue;
      fetchImmichAssetBlob(settings, asset.id, 'thumbnail')
        .then((blob) => {
          if (cancelled) return;
          const url = URL.createObjectURL(blob);
          setThumbMap((prev) => {
            if (prev.has(asset.id)) {
              URL.revokeObjectURL(url);
              return prev;
            }
            const next = new Map(prev);
            next.set(asset.id, url);
            return next;
          });
        })
        .catch(() => {
          // Ignore individual thumbnail failures
        });
    }
    return () => {
      cancelled = true;
    };
  }, [assets, settings, configured]);

  useEffect(() => {
    if (!configured || tab === 'settings') return;
    setErrorMsg(null);
    setBusy(true);

    const load = async () => {
      try {
        if (tab === 'recent') {
          const items = await searchImmichAssets(settings, '', 1, 60);
          setAssets(items);
        } else if (tab === 'albums') {
          const list = await listImmichAlbums(settings);
          setAlbums(list);
          if (activeAlbumId) {
            const items = await getImmichAlbumAssets(settings, activeAlbumId);
            setAssets(items);
          } else {
            setAssets([]);
          }
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to load Immich data.');
      } finally {
        setBusy(false);
      }
    };
    void load();
  }, [tab, activeAlbumId, configured, settings]);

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
    setErrorMsg(null);
    setBusy(true);
    try {
      const items = await searchImmichAssets(settings, searchQuery, 1, 60);
      setAssets(items);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setBusy(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleImportSelected = async () => {
    const picked = assets.filter((a) => selectedIds.has(a.id));
    if (picked.length === 0) return;
    setImporting(true);
    setErrorMsg(null);
    try {
      const loaded: Array<{ asset: ImmichAsset; blob: Blob }> = [];
      for (const asset of picked) {
        const blob = await fetchImmichAssetBlob(settings, asset.id, 'original');
        loaded.push({ asset, blob });
      }
      await onImportAssets(loaded);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to import selected photos.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex h-[82vh] w-full max-w-[820px] flex-col overflow-hidden rounded-[8px] border paper-sheet-shadow"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b px-4 py-3" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center gap-3">
            <h2 className="text-[14px] font-semibold tracking-[-0.01em]">Immich Library</h2>
            <div className="flex items-center gap-1 rounded-[6px] border p-0.5" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}>
              {(['recent', 'albums', 'search', 'settings'] as Tab[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className="flex h-6.5 items-center gap-1 rounded-[4px] px-2 text-[11px] font-medium capitalize sf-transition"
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
            onClick={onClose}
            aria-label="Close Immich modal"
            className="flex h-7 w-7 items-center justify-center rounded-[6px]"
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
                  style={{ backgroundColor: 'var(--accent)' }}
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
                    placeholder="Search by filename (e.g. IMG_2026)"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-8 flex-1 rounded-[6px] border px-2.5 text-[12px]"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
                  />
                  <button
                    type="submit"
                    className="h-8 rounded-[6px] border px-3 text-[12px] font-medium"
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
                      onClick={() => setActiveAlbumId(album.id)}
                      className="rounded-[6px] border px-2.5 py-1.5 text-[12px] sf-transition"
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
                        onClick={() => toggleSelect(asset.id)}
                        className="group relative aspect-square overflow-hidden rounded-[6px] border text-left"
                        style={{
                          backgroundColor: 'var(--surface-subtle)',
                          borderColor: selected ? 'var(--accent)' : 'var(--border)',
                        }}
                      >
                        {thumb && <img src={thumb} alt={asset.originalFileName} className="h-full w-full object-cover" />}
                        <span
                          className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full border"
                          style={{
                            backgroundColor: selected ? 'var(--accent)' : 'rgba(17,22,24,0.45)',
                            borderColor: selected ? 'var(--accent)' : 'rgba(255,255,255,0.6)',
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
            </div>
          )}
        </div>

        {/* Footer */}
        {tab !== 'settings' && (
          <div className="flex items-center justify-between border-t px-4 py-2.5" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}>
            <span className="font-mono-tabular text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              {selectedIds.size} selected
            </span>
            <button
              type="button"
              disabled={selectedIds.size === 0 || importing}
              onClick={handleImportSelected}
              className="flex h-8 items-center gap-1.5 rounded-[6px] px-3 text-[12px] font-semibold text-white disabled:opacity-40"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              {importing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Import Selected</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
