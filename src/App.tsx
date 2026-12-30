import { Suspense, lazy, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { ConfirmDialog } from './components/ConfirmDialog';
import { LeftRail } from './components/LeftRail';
import { PhotoInspector } from './components/PhotoInspector';
import { SheetWorkspace } from './components/SheetWorkspace';
import { ToastStack, type ToastItem, type ToastTone } from './components/ToastStack';
import { TopBar } from './components/TopBar';

const ExportModal = lazy(() =>
  import('./components/ExportModal').then((m) => ({ default: m.ExportModal }))
);
const ImmichModal = lazy(() =>
  import('./components/ImmichModal').then((m) => ({ default: m.ImmichModal }))
);
import { computeFillSheetAddCount, createPhotoDuplicates } from './core/duplicate';
import { canRedo, canUndo, createHistoryState, historyReducer } from './core/history';
import { packDocument } from './core/packer';
import {
  INITIAL_DOCUMENT,
  type CollageDocument,
  type LayoutWarning,
  type Orientation,
  type PhotoItem,
  type Rotation,
  type SheetStyle,
} from './core/types';
import { pingImmich, type ImmichAsset } from './immich/client';
import { isImmichConfigured, loadImmichSettings, saveImmichSettings, type ImmichSettings } from './immich/settings';
import { printPages } from './render/print';
import { createDownscaledThumbUrl } from './render/thumbnail';
import { clearDraft, loadDraft, saveDraft } from './storage/draftStore';

const THEME_KEY = 'sheetfit.theme';
const SAFE_AREA_KEY = 'sheetfit.safeAreaGuide';
const RULERS_KEY = 'sheetfit.rulers';

function loadImageFromBlob(blob: Blob): Promise<{ img: HTMLImageElement; url: string }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => resolve({ img, url });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to decode image file.'));
    };
    img.src = url;
  });
}

function nextRotation(rot: Rotation): Rotation {
  return ((rot + 90) % 360) as Rotation;
}

export function App() {
  const [history, dispatch] = useReducer(historyReducer, INITIAL_DOCUMENT, createHistoryState);
  const doc = history.present;

  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });
  const [showSafeAreaGuide, setShowSafeAreaGuide] = useState<boolean>(
    () => localStorage.getItem(SAFE_AREA_KEY) === '1'
  );
  const [showRulers, setShowRulers] = useState<boolean>(
    () => localStorage.getItem(RULERS_KEY) === '1'
  );
  const [railOpen, setRailOpen] = useState(false);
  const [railExpanded, setRailExpanded] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const [immichSettings, setImmichSettings] = useState<ImmichSettings>(() => loadImmichSettings());
  const [immichConnected, setImmichConnected] = useState(false);
  const [immichLabel, setImmichLabel] = useState('Connect your local Immich server');
  const [showImmichModal, setShowImmichModal] = useState(false);
  const [exportPageIndex, setExportPageIndex] = useState<number | null | undefined>(undefined);

  // Separate binary/DOM image caches (never inside undo snapshots)
  const blobsRef = useRef<Map<string, Blob>>(new Map());
  const imagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const fullUrlsRef = useRef<Set<string>>(new Set());
  const [thumbUrls, setThumbUrls] = useState<Map<string, string>>(new Map());
  const [imageVersion, setImageVersion] = useState(0);
  const draftLoadedRef = useRef(false);
  const quotaWarnedRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const docRef = useRef(doc);
  docRef.current = doc;
  const panBeforeRef = useRef<CollageDocument | null>(null);

  const pushToast = useCallback((message: string, tone: ToastTone = 'info') => {
    setToasts((prev) => {
      if (prev.some((t) => t.message === message && t.tone === tone)) return prev;
      const next = [...prev, { id: crypto.randomUUID(), message, tone }];
      return next.slice(-4);
    });
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(SAFE_AREA_KEY, showSafeAreaGuide ? '1' : '0');
  }, [showSafeAreaGuide]);

  useEffect(() => {
    localStorage.setItem(RULERS_KEY, showRulers ? '1' : '0');
  }, [showRulers]);

  // Restore saved draft from IndexedDB on boot
  useEffect(() => {
    let cancelled = false;
    loadDraft()
      .then(async (saved) => {
        if (cancelled) return;
        if (saved && saved.doc.photos.length > 0) {
          const nextThumbs = new Map<string, string>();
          let skippedCount = 0;
          for (const [id, blob] of saved.blobs.entries()) {
            try {
              const { img, url } = await loadImageFromBlob(blob);
              fullUrlsRef.current.add(url);
              const thumb = await createDownscaledThumbUrl(img, url);
              blobsRef.current.set(id, blob);
              imagesRef.current.set(id, img);
              nextThumbs.set(id, thumb.url);
            } catch {
              skippedCount++;
            }
          }
          if (!cancelled) {
            setThumbUrls(nextThumbs);
            setImageVersion((v) => v + 1);
            dispatch({ type: 'reset', next: saved.doc });
            if (skippedCount > 0) {
              pushToast(
                `Restored draft, but ${skippedCount} cached ${skippedCount === 1 ? 'image' : 'images'} could not be decoded.`,
                'warn'
              );
            }
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          pushToast('Could not read saved draft from local browser storage.', 'warn');
        }
      })
      .finally(() => {
        draftLoadedRef.current = true;
      });
    return () => {
      cancelled = true;
    };
  }, [pushToast]);

  // Debounced auto-save to IndexedDB
  useEffect(() => {
    if (!draftLoadedRef.current) return;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      saveDraft(doc, blobsRef.current)
        .then(() => {
          quotaWarnedRef.current = false;
        })
        .catch((err) => {
          if (!quotaWarnedRef.current) {
            quotaWarnedRef.current = true;
            const isQuota =
              err instanceof DOMException &&
              (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED');
            pushToast(
              isQuota
                ? 'Browser storage quota exceeded — draft auto-save paused. Export your sheet to avoid losing work.'
                : 'Could not auto-save draft to IndexedDB.',
              'warn'
            );
          }
        });
    }, 500);
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [doc, imageVersion, pushToast]);

  // Optional silent ping if Immich settings were already saved
  useEffect(() => {
    if (!isImmichConfigured(immichSettings)) return;
    pingImmich(immichSettings)
      .then((res) => {
        setImmichConnected(true);
        setImmichLabel(`Connected as ${res.user.name}`);
      })
      .catch(() => {
        setImmichConnected(false);
        setImmichLabel('Immich unreachable — click to configure');
      });
  }, []);

  const commitDoc = useCallback((updater: (prev: CollageDocument) => CollageDocument) => {
    dispatch({ type: 'commit', next: updater });
  }, []);

  const packResult = useMemo(() => packDocument(doc), [doc]);

  const photosById = useMemo(() => new Map(doc.photos.map((p) => [p.id, p])), [doc.photos]);
  const warningsByPhoto = useMemo(() => {
    const map = new Map<string, LayoutWarning[]>();
    for (const w of packResult.warnings) {
      const list = map.get(w.photoId) ?? [];
      list.push(w);
      map.set(w.photoId, list);
    }
    return map;
  }, [packResult.warnings]);

  const selectedPhoto = selectedPhotoId ? photosById.get(selectedPhotoId) ?? null : null;

  const handleFilesAdded = useCallback(async (files: FileList | File[]) => {
    const all = Array.from(files);
    if (all.length === 0) return;
    const list = all.filter((f) => f.type.startsWith('image/'));
    const unsupportedCount = all.length - list.length;

    const newPhotos: PhotoItem[] = [];
    const addedThumbs = new Map<string, string>();
    let decodeFailedCount = 0;

    for (const file of list) {
      try {
        const { img, url } = await loadImageFromBlob(file);
        fullUrlsRef.current.add(url);
        const thumb = await createDownscaledThumbUrl(img, url);
        const id = `local-${crypto.randomUUID()}`;
        blobsRef.current.set(id, file);
        imagesRef.current.set(id, img);
        addedThumbs.set(id, thumb.url);

        newPhotos.push({
          id,
          source: 'local',
          filename: file.name,
          capturedAt: file.lastModified ? new Date(file.lastModified).toISOString() : undefined,
          naturalWidth: img.naturalWidth || 1,
          naturalHeight: img.naturalHeight || 1,
          sizeMode: 'auto',
          sizeWeight: 1,
          fitMode: 'contain',
          cropPan: { x: 0, y: 0 },
          cropZoom: 1,
          rotation: 0,
        });
      } catch {
        decodeFailedCount++;
      }
    }

    if (unsupportedCount > 0) {
      pushToast(
        `Skipped ${unsupportedCount} unsupported ${unsupportedCount === 1 ? 'file' : 'files'} (only image files are supported).`,
        'warn'
      );
    }
    if (decodeFailedCount > 0) {
      pushToast(
        `Failed to decode ${decodeFailedCount} ${decodeFailedCount === 1 ? 'image' : 'images'}.`,
        'error'
      );
    }

    if (newPhotos.length > 0) {
      setThumbUrls((prev) => {
        const next = new Map(prev);
        for (const [id, url] of addedThumbs) next.set(id, url);
        return next;
      });
      setImageVersion((v) => v + 1);
      dispatch({
        type: 'commit',
        next: (prev) => ({ ...prev, photos: [...prev.photos, ...newPhotos] }),
      });
    }
  }, [pushToast]);

  const handleImportImmichAssets = useCallback(
    async (items: Array<{ asset: ImmichAsset; blob: Blob }>) => {
      const newPhotos: PhotoItem[] = [];
      const addedThumbs = new Map<string, string>();
      let decodeFailedCount = 0;

      for (const { asset, blob } of items) {
        try {
          const { img, url } = await loadImageFromBlob(blob);
          fullUrlsRef.current.add(url);
          const thumb = await createDownscaledThumbUrl(img, url);
          const id = `immich-${asset.id}-${crypto.randomUUID().slice(0, 6)}`;
          blobsRef.current.set(id, blob);
          imagesRef.current.set(id, img);
          addedThumbs.set(id, thumb.url);

          newPhotos.push({
            id,
            source: 'immich',
            immichAssetId: asset.id,
            filename: asset.originalFileName || 'immich-photo.jpg',
            capturedAt: asset.localDateTime || asset.fileCreatedAt,
            naturalWidth: img.naturalWidth || asset.exifInfo?.exifImageWidth || 1,
            naturalHeight: img.naturalHeight || asset.exifInfo?.exifImageHeight || 1,
            sizeMode: 'auto',
            sizeWeight: 1,
            fitMode: 'contain',
            cropPan: { x: 0, y: 0 },
            cropZoom: 1,
            rotation: 0,
          });
        } catch {
          decodeFailedCount++;
        }
      }

      if (decodeFailedCount > 0) {
        pushToast(
          `${decodeFailedCount} imported Immich ${decodeFailedCount === 1 ? 'photo' : 'photos'} could not be decoded by the browser.`,
          'error'
        );
      }

      if (newPhotos.length > 0) {
        setThumbUrls((prev) => {
          const next = new Map(prev);
          for (const [id, url] of addedThumbs) next.set(id, url);
          return next;
        });
        setImageVersion((v) => v + 1);
        dispatch({
          type: 'commit',
          next: (prev) => ({ ...prev, photos: [...prev.photos, ...newPhotos] }),
        });
      }
    },
    [pushToast]
  );

  const handleStyleChange = useCallback(
    (patch: Partial<SheetStyle>) => {
      commitDoc((prev) => ({ ...prev, style: { ...prev.style, ...patch } }));
    },
    [commitDoc]
  );

  const handleUpdatePhoto = useCallback(
    (id: string, patch: Partial<PhotoItem>) => {
      commitDoc((prev) => ({
        ...prev,
        photos: prev.photos.map((p) => (p.id === id ? { ...p, ...patch } : p)),
      }));
    },
    [commitDoc]
  );

  // Panning during pointer drag updates present without flooding undo history; commits once on pointer-up
  const handlePanPhoto = useCallback((id: string, panX: number, panY: number) => {
    if (!panBeforeRef.current) {
      panBeforeRef.current = docRef.current;
    }
    dispatch({
      type: 'replace',
      next: (prev) => ({
        ...prev,
        photos: prev.photos.map((p) =>
          p.id === id ? { ...p, cropPan: { x: panX, y: panY } } : p
        ),
      }),
    });
  }, []);

  const handlePanCommit = useCallback(() => {
    const before = panBeforeRef.current;
    panBeforeRef.current = null;
    if (before && before !== docRef.current) {
      dispatch({ type: 'commitSnapshot', before, after: docRef.current });
    }
  }, []);

  const handleRotatePhoto = useCallback(
    (id: string) => {
      commitDoc((prev) => ({
        ...prev,
        photos: prev.photos.map((p) => (p.id === id ? { ...p, rotation: nextRotation(p.rotation) } : p)),
      }));
    },
    [commitDoc]
  );

  const handleDuplicatePhoto = useCallback(
    (id: string, count = 1) => {
      commitDoc((prev) => {
        const idx = prev.photos.findIndex((p) => p.id === id);
        if (idx === -1) return prev;
        const copies = createPhotoDuplicates(prev.photos[idx], count);
        if (copies.length === 0) return prev;
        const next = [...prev.photos];
        next.splice(idx + 1, 0, ...copies);
        return { ...prev, photos: next };
      });
    },
    [commitDoc]
  );

  const handleDeletePhoto = useCallback(
    (id: string) => {
      if (selectedPhotoId === id) setSelectedPhotoId(null);
      commitDoc((prev) => ({
        ...prev,
        photos: prev.photos.filter((p) => p.id !== id),
      }));
    },
    [commitDoc, selectedPhotoId]
  );

  const handleReorderPhotos = useCallback(
    (fromIndex: number, toIndex: number) => {
      commitDoc((prev) => {
        const next = [...prev.photos];
        const [moved] = next.splice(fromIndex, 1);
        if (!moved) return prev;
        next.splice(toIndex, 0, moved);
        return { ...prev, photos: next };
      });
    },
    [commitDoc]
  );

  const handleSetPageOrientation = useCallback(
    (pageIndex: number, orientation: Orientation) => {
      commitDoc((prev) => ({
        ...prev,
        pageOrientations: { ...prev.pageOrientations, [pageIndex]: orientation },
      }));
    },
    [commitDoc]
  );

  const handleConfirmClearAll = useCallback(() => {
    setConfirmClearOpen(false);
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    panBeforeRef.current = null;
    setSelectedPhotoId(null);
    for (const url of thumbUrls.values()) URL.revokeObjectURL(url);
    for (const url of fullUrlsRef.current.values()) URL.revokeObjectURL(url);
    fullUrlsRef.current.clear();
    blobsRef.current.clear();
    imagesRef.current.clear();
    setThumbUrls(new Map());
    setImageVersion((v) => v + 1);
    dispatch({ type: 'reset', next: INITIAL_DOCUMENT });
    clearDraft().catch(() => {
      pushToast('Cleared sheet, but could not clear local draft storage.', 'warn');
    });
  }, [thumbUrls, pushToast]);

  // Global keyboard shortcuts (disabled while any modal <dialog> is open)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (document.querySelector('dialog[open]') || target?.closest('dialog')) {
        return;
      }

      const typing =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);

      if (e.key === 'Escape') {
        setRailOpen(false);
        setRailExpanded(false);
        setSelectedPhotoId(null);
        setShowImmichModal(false);
        setExportPageIndex(undefined);
        return;
      }

      if (typing) return;

      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        dispatch({ type: 'undo' });
        return;
      }
      if ((mod && e.key.toLowerCase() === 'y') || (mod && e.shiftKey && e.key.toLowerCase() === 'z')) {
        e.preventDefault();
        dispatch({ type: 'redo' });
        return;
      }
      if (!selectedPhotoId) return;

      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        handleDeletePhoto(selectedPhotoId);
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        handleRotatePhoto(selectedPhotoId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedPhotoId, handleDeletePhoto, handleRotatePhoto]);

  const handlePrintAll = useCallback(async () => {
    if (printing || packResult.pages.length === 0) return;
    setPrinting(true);
    try {
      await printPages(packResult.pages, photosById, imagesRef.current, doc.style);
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to prepare sheets for printing.',
        'error'
      );
    } finally {
      setPrinting(false);
    }
  }, [printing, packResult.pages, photosById, doc.style, pushToast]);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <TopBar
        style={doc.style}
        pageCount={packResult.pages.length}
        photoCount={doc.photos.length}
        canUndo={canUndo(history)}
        canRedo={canRedo(history)}
        theme={theme}
        immichConnected={immichConnected}
        immichLabel={immichLabel}
        railOpen={railOpen}
        printing={printing}
        onToggleRail={() => setRailOpen((o) => !o)}
        onStyleChange={handleStyleChange}
        onUndo={() => dispatch({ type: 'undo' })}
        onRedo={() => dispatch({ type: 'redo' })}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onOpenImmich={() => setShowImmichModal(true)}
        onPrint={handlePrintAll}
        onOpenExport={() => setExportPageIndex(null)}
        onClearAll={() => setConfirmClearOpen(true)}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <LeftRail
          photos={doc.photos}
          pages={packResult.pages}
          photosById={photosById}
          imagesById={imagesRef.current}
          warnings={packResult.warnings}
          imageVersion={imageVersion}
          thumbUrls={thumbUrls}
          selectedPhotoId={selectedPhotoId}
          warningsByPhoto={warningsByPhoto}
          style={doc.style}
          showSafeAreaGuide={showSafeAreaGuide}
          showRulers={showRulers}
          mobileOpen={railOpen}
          expanded={railExpanded}
          onCloseMobile={() => setRailOpen(false)}
          onToggleExpanded={() => setRailExpanded((v) => !v)}
          onToggleSafeAreaGuide={() => setShowSafeAreaGuide((v) => !v)}
          onToggleRulers={() => setShowRulers((v) => !v)}
          onFilesAdded={handleFilesAdded}
          onOpenImmich={() => {
            setRailOpen(false);
            setShowImmichModal(true);
          }}
          onSelectPhoto={setSelectedPhotoId}
          onUpdatePhoto={handleUpdatePhoto}
          onRotatePhoto={handleRotatePhoto}
          onDuplicatePhoto={handleDuplicatePhoto}
          onDeletePhoto={handleDeletePhoto}
          onReorderPhotos={handleReorderPhotos}
          onStyleChange={handleStyleChange}
        />

        {!railExpanded && (
          <SheetWorkspace
            pages={packResult.pages}
            photosById={photosById}
            imagesById={imagesRef.current}
            style={doc.style}
            warnings={packResult.warnings}
            selectedPhotoId={selectedPhotoId}
            imageVersion={imageVersion}
            hasPhotos={doc.photos.length > 0}
            showSafeAreaGuide={showSafeAreaGuide}
            showRulers={showRulers}
            onToggleRulers={() => setShowRulers((v) => !v)}
            onSelectPhoto={setSelectedPhotoId}
            onSetPageOrientation={handleSetPageOrientation}
            onSwitchPhotoToAuto={(photoId) =>
              handleUpdatePhoto(photoId, { sizeMode: 'auto', printPreset: undefined })
            }
            onPanPhoto={handlePanPhoto}
            onPanCommit={handlePanCommit}
            onExportPage={(pageIdx) => setExportPageIndex(pageIdx)}
            onDropFiles={handleFilesAdded}
          />
        )}
      </div>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear sheet and remove all photos?"
        description="This removes every photo from the workspace and resets the saved local draft. This action cannot be undone."
        confirmLabel="Clear Sheet"
        cancelLabel="Cancel"
        tone="danger"
        onConfirm={handleConfirmClearAll}
        onCancel={() => setConfirmClearOpen(false)}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      {selectedPhoto && (
        <PhotoInspector
          photo={selectedPhoto}
          fillSheetInfo={computeFillSheetAddCount(selectedPhoto, doc.photos, doc.style)}
          offsetForRail={!railExpanded}
          onUpdate={(patch) => handleUpdatePhoto(selectedPhoto.id, patch)}
          onRotate={() => handleRotatePhoto(selectedPhoto.id)}
          onDuplicate={(count) => handleDuplicatePhoto(selectedPhoto.id, count)}
          onDelete={() => handleDeletePhoto(selectedPhoto.id)}
          onClose={() => setSelectedPhotoId(null)}
        />
      )}

      {showImmichModal && (
        <Suspense fallback={null}>
          <ImmichModal
            settings={immichSettings}
            onSaveSettings={(next) => {
              setImmichSettings(next);
              saveImmichSettings(next);
            }}
            onImportAssets={handleImportImmichAssets}
            onConnectionStatus={(connected, label) => {
              setImmichConnected(connected);
              setImmichLabel(label);
            }}
            onClose={() => setShowImmichModal(false)}
          />
        </Suspense>
      )}

      {exportPageIndex !== undefined && (
        <Suspense fallback={null}>
          <ExportModal
            pages={packResult.pages}
            photosById={photosById}
            imagesById={imagesRef.current}
            style={doc.style}
            initialPageIndex={exportPageIndex}
            immichSettings={immichSettings}
            onClose={() => setExportPageIndex(undefined)}
          />
        </Suspense>
      )}
    </div>
  );
}
