import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { ExportModal } from './components/ExportModal';
import { ImmichModal } from './components/ImmichModal';
import { LeftRail } from './components/LeftRail';
import { PhotoInspector } from './components/PhotoInspector';
import { SheetWorkspace } from './components/SheetWorkspace';
import { TopBar } from './components/TopBar';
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
import { clearDraft, loadDraft, saveDraft } from './storage/draftStore';

const THEME_KEY = 'sheetfit.theme';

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
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [immichSettings, setImmichSettings] = useState<ImmichSettings>(() => loadImmichSettings());
  const [immichConnected, setImmichConnected] = useState(false);
  const [immichLabel, setImmichLabel] = useState('Connect your local Immich server');
  const [showImmichModal, setShowImmichModal] = useState(false);
  const [exportPageIndex, setExportPageIndex] = useState<number | null | undefined>(undefined);

  // Separate binary/DOM image caches (never inside undo snapshots)
  const blobsRef = useRef<Map<string, Blob>>(new Map());
  const imagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const [thumbUrls, setThumbUrls] = useState<Map<string, string>>(new Map());
  const [imageVersion, setImageVersion] = useState(0);
  const draftLoadedRef = useRef(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  // Restore saved draft from IndexedDB on boot
  useEffect(() => {
    let cancelled = false;
    loadDraft()
      .then(async (saved) => {
        if (cancelled) return;
        if (saved && saved.doc.photos.length > 0) {
          const nextThumbs = new Map<string, string>();
          for (const [id, blob] of saved.blobs.entries()) {
            try {
              const { img, url } = await loadImageFromBlob(blob);
              blobsRef.current.set(id, blob);
              imagesRef.current.set(id, img);
              nextThumbs.set(id, url);
            } catch {
              // Skip unreadable cached image
            }
          }
          if (!cancelled) {
            setThumbUrls(nextThumbs);
            setImageVersion((v) => v + 1);
            dispatch({ type: 'reset', next: saved.doc });
          }
        }
      })
      .finally(() => {
        draftLoadedRef.current = true;
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Debounced auto-save to IndexedDB
  useEffect(() => {
    if (!draftLoadedRef.current) return;
    const timer = window.setTimeout(() => {
      saveDraft(doc, blobsRef.current).catch(() => {
        // Ignore storage quota errors
      });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [doc, imageVersion]);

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
    dispatch({ type: 'commit', next: updater(doc) });
  }, [doc]);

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
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (list.length === 0) return;

    const newPhotos: PhotoItem[] = [];
    const newThumbs = new Map(thumbUrls);

    for (const file of list) {
      try {
        const { img, url } = await loadImageFromBlob(file);
        const id = `local-${crypto.randomUUID()}`;
        blobsRef.current.set(id, file);
        imagesRef.current.set(id, img);
        newThumbs.set(id, url);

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
        // Skip unsupported files cleanly
      }
    }

    if (newPhotos.length > 0) {
      setThumbUrls(newThumbs);
      setImageVersion((v) => v + 1);
      dispatch({
        type: 'commit',
        next: { ...doc, photos: [...doc.photos, ...newPhotos] },
      });
    }
  }, [doc, thumbUrls]);

  const handleImportImmichAssets = useCallback(
    async (items: Array<{ asset: ImmichAsset; blob: Blob }>) => {
      const newPhotos: PhotoItem[] = [];
      const newThumbs = new Map(thumbUrls);

      for (const { asset, blob } of items) {
        const { img, url } = await loadImageFromBlob(blob);
        const id = `immich-${asset.id}-${crypto.randomUUID().slice(0, 6)}`;
        blobsRef.current.set(id, blob);
        imagesRef.current.set(id, img);
        newThumbs.set(id, url);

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
      }

      if (newPhotos.length > 0) {
        setThumbUrls(newThumbs);
        setImageVersion((v) => v + 1);
        dispatch({
          type: 'commit',
          next: { ...doc, photos: [...doc.photos, ...newPhotos] },
        });
      }
    },
    [doc, thumbUrls]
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

  // Panning during pointer drag updates present without flooding undo history on every pixel
  const handlePanPhoto = useCallback(
    (id: string, panX: number, panY: number) => {
      dispatch({
        type: 'replace',
        next: {
          ...doc,
          photos: doc.photos.map((p) =>
            p.id === id ? { ...p, cropPan: { x: panX, y: panY } } : p
          ),
        },
      });
    },
    [doc]
  );

  const handleRotatePhoto = useCallback(
    (id: string) => {
      commitDoc((prev) => ({
        ...prev,
        photos: prev.photos.map((p) => (p.id === id ? { ...p, rotation: nextRotation(p.rotation) } : p)),
      }));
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

  const handleClearAll = useCallback(() => {
    if (!window.confirm('Clear all photos and reset this sheet?')) return;
    setSelectedPhotoId(null);
    for (const url of thumbUrls.values()) URL.revokeObjectURL(url);
    blobsRef.current.clear();
    imagesRef.current.clear();
    setThumbUrls(new Map());
    setImageVersion((v) => v + 1);
    dispatch({ type: 'reset', next: INITIAL_DOCUMENT });
    clearDraft().catch(() => {});
  }, [thumbUrls]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);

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
      if (e.key === 'Escape') {
        setSelectedPhotoId(null);
        setShowImmichModal(false);
        setExportPageIndex(undefined);
        return;
      }
      if (typing || !selectedPhotoId) return;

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
        onStyleChange={handleStyleChange}
        onUndo={() => dispatch({ type: 'undo' })}
        onRedo={() => dispatch({ type: 'redo' })}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onOpenImmich={() => setShowImmichModal(true)}
        onOpenExport={() => setExportPageIndex(null)}
        onClearAll={handleClearAll}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <LeftRail
          photos={doc.photos}
          thumbUrls={thumbUrls}
          selectedPhotoId={selectedPhotoId}
          warningsByPhoto={warningsByPhoto}
          style={doc.style}
          onFilesAdded={handleFilesAdded}
          onOpenImmich={() => setShowImmichModal(true)}
          onSelectPhoto={setSelectedPhotoId}
          onUpdatePhoto={handleUpdatePhoto}
          onRotatePhoto={handleRotatePhoto}
          onDeletePhoto={handleDeletePhoto}
          onReorderPhotos={handleReorderPhotos}
          onStyleChange={handleStyleChange}
        />

        <SheetWorkspace
          pages={packResult.pages}
          photosById={photosById}
          imagesById={imagesRef.current}
          style={doc.style}
          warnings={packResult.warnings}
          selectedPhotoId={selectedPhotoId}
          imageVersion={imageVersion}
          hasPhotos={doc.photos.length > 0}
          onSelectPhoto={setSelectedPhotoId}
          onSetPageOrientation={handleSetPageOrientation}
          onSwitchPhotoToAuto={(photoId) =>
            handleUpdatePhoto(photoId, { sizeMode: 'auto', printPreset: undefined })
          }
          onPanPhoto={handlePanPhoto}
          onExportPage={(pageIdx) => setExportPageIndex(pageIdx)}
          onDropFiles={handleFilesAdded}
        />
      </div>

      {selectedPhoto && (
        <PhotoInspector
          photo={selectedPhoto}
          onUpdate={(patch) => handleUpdatePhoto(selectedPhoto.id, patch)}
          onRotate={() => handleRotatePhoto(selectedPhoto.id)}
          onDelete={() => handleDeletePhoto(selectedPhoto.id)}
          onClose={() => setSelectedPhotoId(null)}
        />
      )}

      {showImmichModal && (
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
      )}

      {exportPageIndex !== undefined && (
        <ExportModal
          pages={packResult.pages}
          photosById={photosById}
          imagesById={imagesRef.current}
          style={doc.style}
          initialPageIndex={exportPageIndex}
          immichSettings={immichSettings}
          onClose={() => setExportPageIndex(undefined)}
        />
      )}
    </div>
  );
}
