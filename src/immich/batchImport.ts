export const LARGE_BATCH_THRESHOLD = 20;
export const FULL_ALBUM_WARN_THRESHOLD = 10;
export const DEFAULT_IMPORT_CONCURRENCY = 4;

export interface BatchImportProgress {
  completed: number;
  failed: number;
  processed: number;
  total: number;
}

export interface BatchImportFailure<T> {
  item: T;
  error: Error;
}

export interface BatchImportResult<T, R> {
  completed: R[];
  failed: Array<BatchImportFailure<T>>;
  cancelled: boolean;
}

export function shouldWarnLargeBatch(
  count: number,
  options?: { isFullAlbum?: boolean }
): boolean {
  if (count > LARGE_BATCH_THRESHOLD) return true;
  if (options?.isFullAlbum && count > FULL_ALBUM_WARN_THRESHOLD) return true;
  return false;
}

function isAbortError(err: unknown): boolean {
  return (
    err instanceof DOMException
      ? err.name === 'AbortError'
      : err instanceof Error && err.name === 'AbortError'
  );
}

export async function runBatchImport<T, R>(
  items: readonly T[],
  worker: (item: T, signal: AbortSignal) => Promise<R>,
  options?: {
    concurrency?: number;
    signal?: AbortSignal;
    onProgress?: (progress: BatchImportProgress) => void;
  }
): Promise<BatchImportResult<T, R>> {
  const total = items.length;
  if (total === 0) {
    return { completed: [], failed: [], cancelled: false };
  }

  const signal = options?.signal ?? new AbortController().signal;
  if (signal.aborted) {
    return { completed: [], failed: [], cancelled: true };
  }

  const requestedConcurrency = options?.concurrency;
  const validConcurrency =
    typeof requestedConcurrency === 'number' && Number.isFinite(requestedConcurrency)
      ? Math.floor(requestedConcurrency)
      : DEFAULT_IMPORT_CONCURRENCY;
  const concurrency = Math.max(1, Math.min(validConcurrency, total));

  const orderedResults: Array<{ ok: true; value: R } | { ok: false } | undefined> =
    new Array(total);
  const failed: Array<BatchImportFailure<T>> = [];

  let nextIndex = 0;
  let completedCount = 0;
  let failedCount = 0;

  const emitProgress = () => {
    options?.onProgress?.({
      completed: completedCount,
      failed: failedCount,
      processed: completedCount + failedCount,
      total,
    });
  };

  emitProgress();

  const runWorker = async () => {
    while (true) {
      if (signal.aborted) return;
      const idx = nextIndex++;
      if (idx >= total) return;

      const item = items[idx];
      try {
        const value = await worker(item, signal);
        if (signal.aborted) return;
        orderedResults[idx] = { ok: true, value };
        completedCount++;
        emitProgress();
      } catch (err) {
        if (signal.aborted || isAbortError(err)) return;
        orderedResults[idx] = { ok: false };
        failed.push({
          item,
          error: err instanceof Error ? err : new Error(String(err)),
        });
        failedCount++;
        emitProgress();
      }
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => runWorker()));

  const completed: R[] = [];
  for (const entry of orderedResults) {
    if (entry && entry.ok) {
      completed.push(entry.value);
    }
  }

  return {
    completed,
    failed,
    cancelled: signal.aborted,
  };
}
