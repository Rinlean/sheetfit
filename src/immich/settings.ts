export interface ImmichSettings {
  baseUrl: string;
  apiKey: string;
}

const STORAGE_KEY = 'sheetfit.immich.settings';

export function loadImmichSettings(): ImmichSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { baseUrl: '', apiKey: '' };
    const parsed = JSON.parse(raw) as Partial<ImmichSettings>;
    return {
      baseUrl: typeof parsed.baseUrl === 'string' ? parsed.baseUrl : '',
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
    };
  } catch {
    return { baseUrl: '', apiKey: '' };
  }
}

export function saveImmichSettings(settings: ImmichSettings): void {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      baseUrl: settings.baseUrl.trim().replace(/\/+$/, ''),
      apiKey: settings.apiKey.trim(),
    })
  );
}

export function isImmichConfigured(settings: ImmichSettings): boolean {
  return Boolean(settings.baseUrl.trim() && settings.apiKey.trim());
}
