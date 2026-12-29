import type { ImmichSettings } from './settings';

export interface ImmichAlbum {
  id: string;
  albumName: string;
  assetCount: number;
  albumThumbnailAssetId?: string | null;
}

export interface ImmichAsset {
  id: string;
  originalFileName: string;
  fileCreatedAt?: string;
  localDateTime?: string;
  type: 'IMAGE' | 'VIDEO' | string;
  exifInfo?: {
    exifImageWidth?: number;
    exifImageHeight?: number;
  };
}

export interface ImmichPingResult {
  ok: boolean;
  user: {
    id?: string;
    name: string;
    email?: string;
  };
}

export interface ImmichSearchPage {
  items: ImmichAsset[];
  nextPage: number | null;
}

export function parseNextPage(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = typeof raw === 'number' ? raw : Number(String(raw).trim());
  return Number.isInteger(n) && n > 1 ? n : null;
}

export function mergeUniqueAssets(existing: ImmichAsset[], incoming: ImmichAsset[]): ImmichAsset[] {
  if (incoming.length === 0) return existing;
  const seen = new Set(existing.map((a) => a.id));
  const merged = [...existing];
  for (const item of incoming) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}

function authHeaders(settings: ImmichSettings): HeadersInit {
  const headers: Record<string, string> = {};
  if (settings.baseUrl.trim()) headers['x-immich-url'] = settings.baseUrl.trim();
  if (settings.apiKey.trim()) headers['x-immich-key'] = settings.apiKey.trim();
  return headers;
}

async function parseError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string; message?: string };
    return data.error || data.message || `Request failed (${res.status})`;
  } catch {
    return `Request failed (${res.status})`;
  }
}

export async function pingImmich(settings: ImmichSettings): Promise<ImmichPingResult> {
  const res = await fetch('/api/immich/ping', { headers: authHeaders(settings) });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as ImmichPingResult;
}

export async function listImmichAlbums(settings: ImmichSettings): Promise<ImmichAlbum[]> {
  const res = await fetch('/api/immich/albums', { headers: authHeaders(settings) });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as ImmichAlbum[];
}

export async function getImmichAlbumAssets(settings: ImmichSettings, albumId: string): Promise<ImmichAsset[]> {
  const res = await fetch(`/api/immich/albums/${encodeURIComponent(albumId)}`, {
    headers: authHeaders(settings),
  });
  if (!res.ok) throw new Error(await parseError(res));
  const data = (await res.json()) as { assets?: ImmichAsset[] };
  return (data.assets ?? []).filter((a) => a.type === 'IMAGE');
}

export async function searchImmichAssetsPage(
  settings: ImmichSettings,
  query: string,
  page = 1,
  size = 60
): Promise<ImmichSearchPage> {
  const body: Record<string, unknown> = {
    type: 'IMAGE',
    page,
    size,
    order: 'desc',
  };
  if (query.trim()) {
    body.originalFileName = query.trim();
  }
  const res = await fetch('/api/immich/search', {
    method: 'POST',
    headers: {
      ...authHeaders(settings),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await parseError(res));
  const data = (await res.json()) as {
    assets?: { items?: ImmichAsset[]; nextPage?: string | number | null };
  };
  const items = (data.assets?.items ?? []).filter((a) => a.type === 'IMAGE');
  const nextPage = parseNextPage(data.assets?.nextPage);
  return { items, nextPage };
}

export async function searchImmichAssets(
  settings: ImmichSettings,
  query: string,
  page = 1,
  size = 60
): Promise<ImmichAsset[]> {
  const result = await searchImmichAssetsPage(settings, query, page, size);
  return result.items;
}

export async function fetchImmichAssetBlob(
  settings: ImmichSettings,
  assetId: string,
  kind: 'thumbnail' | 'original',
  signal?: AbortSignal
): Promise<Blob> {
  const url =
    kind === 'thumbnail'
      ? `/api/immich/assets/${encodeURIComponent(assetId)}/thumbnail`
      : `/api/immich/assets/${encodeURIComponent(assetId)}/original`;
  const res = await fetch(url, { headers: authHeaders(settings), signal });
  if (!res.ok) throw new Error(await parseError(res));
  return await res.blob();
}

export async function uploadCollageToImmich(
  settings: ImmichSettings,
  blob: Blob,
  filename: string
): Promise<{ id: string }> {
  const now = new Date().toISOString();
  const form = new FormData();
  form.append('deviceAssetId', `sheetfit-${Date.now()}-${filename}`);
  form.append('deviceId', 'sheetfit');
  form.append('fileCreatedAt', now);
  form.append('fileModifiedAt', now);
  form.append('assetData', new File([blob], filename, { type: blob.type || 'image/png' }));

  const res = await fetch('/api/immich/assets', {
    method: 'POST',
    headers: authHeaders(settings),
    body: form,
  });
  if (!res.ok) throw new Error(await parseError(res));
  const data = (await res.json()) as { id?: string };
  if (!data.id) throw new Error('Immich did not return an asset ID.');
  return { id: data.id };
}

export async function createImmichAlbum(settings: ImmichSettings, albumName: string): Promise<ImmichAlbum> {
  const res = await fetch('/api/immich/albums', {
    method: 'POST',
    headers: {
      ...authHeaders(settings),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ albumName }),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as ImmichAlbum;
}

export async function addAssetToImmichAlbum(
  settings: ImmichSettings,
  albumId: string,
  assetIds: string[]
): Promise<void> {
  const res = await fetch(`/api/immich/albums/${encodeURIComponent(albumId)}/assets`, {
    method: 'PUT',
    headers: {
      ...authHeaders(settings),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ids: assetIds }),
  });
  if (!res.ok) throw new Error(await parseError(res));
}
