import { describe, expect, it } from 'vitest';
import {
  DEFAULT_IMPORT_CONCURRENCY,
  LARGE_BATCH_THRESHOLD,
  runBatchImport,
  shouldWarnLargeBatch,
  type BatchImportProgress,
} from './batchImport';

describe('shouldWarnLargeBatch', () => {
  it('warns above LARGE_BATCH_THRESHOLD regardless of view', () => {
    expect(shouldWarnLargeBatch(LARGE_BATCH_THRESHOLD)).toBe(false);
    expect(shouldWarnLargeBatch(LARGE_BATCH_THRESHOLD + 1)).toBe(true);
  });

  it('warns on full-album mass imports above 10 photos, but not tiny albums', () => {
    expect(shouldWarnLargeBatch(5, { isFullAlbum: true })).toBe(false);
    expect(shouldWarnLargeBatch(10, { isFullAlbum: true })).toBe(false);
    expect(shouldWarnLargeBatch(11, { isFullAlbum: true })).toBe(true);
    expect(shouldWarnLargeBatch(15, { isFullAlbum: false })).toBe(false);
  });
});

describe('runBatchImport', () => {
  it('enforces bounded concurrency and preserves original item order', async () => {
    const items = Array.from({ length: 10 }, (_, i) => i);
    let active = 0;
    let peakActive = 0;
    const progressEvents: BatchImportProgress[] = [];

    const result = await runBatchImport(
      items,
      async (item) => {
        active++;
        peakActive = Math.max(peakActive, active);
        // Vary resolution order to ensure output still preserves input order
        await new Promise((r) => setTimeout(r, (10 - item) * 4));
        active--;
        return `item-${item}`;
      },
      {
        concurrency: 3,
        onProgress: (p) => progressEvents.push(p),
      }
    );

    expect(peakActive).toBeLessThanOrEqual(3);
    expect(peakActive).toBe(3);
    expect(result.cancelled).toBe(false);
    expect(result.failed).toHaveLength(0);
    expect(result.completed).toEqual(items.map((i) => `item-${i}`));
    expect(progressEvents[0]).toEqual({ completed: 0, failed: 0, processed: 0, total: 10 });
    expect(progressEvents[progressEvents.length - 1]).toEqual({
      completed: 10,
      failed: 0,
      processed: 10,
      total: 10,
    });
  });

  it('stops pulling new work and marks cancelled when aborted', async () => {
    const items = Array.from({ length: 12 }, (_, i) => i);
    const controller = new AbortController();
    let started = 0;

    const result = await runBatchImport(
      items,
      async (item, signal) => {
        started++;
        return await new Promise<number>((resolve, reject) => {
          const timer = setTimeout(() => {
            if (item === 1) controller.abort();
            resolve(item);
          }, 15);
          signal.addEventListener(
            'abort',
            () => {
              clearTimeout(timer);
              reject(new DOMException('Aborted', 'AbortError'));
            },
            { once: true }
          );
        });
      },
      {
        concurrency: DEFAULT_IMPORT_CONCURRENCY,
        signal: controller.signal,
      }
    );

    expect(result.cancelled).toBe(true);
    expect(result.failed).toHaveLength(0);
    expect(started).toBeLessThan(items.length);
  });

  it('collects non-abort failures without aborting remaining items', async () => {
    const items = ['ok-1', 'bad', 'ok-2'];
    const result = await runBatchImport(
      items,
      async (item) => {
        if (item === 'bad') throw new Error('Network error');
        return item.toUpperCase();
      },
      { concurrency: 2 }
    );

    expect(result.cancelled).toBe(false);
    expect(result.completed).toEqual(['OK-1', 'OK-2']);
    expect(result.failed).toHaveLength(1);
    expect(result.failed[0].item).toBe('bad');
    expect(result.failed[0].error.message).toBe('Network error');
  });

  it('handles pre-aborted signals and invalid concurrency values safely', async () => {
    const controller = new AbortController();
    controller.abort();
    let calls = 0;
    const aborted = await runBatchImport(
      [1, 2, 3],
      async (n) => {
        calls++;
        return n;
      },
      { signal: controller.signal }
    );
    expect(aborted).toEqual({ completed: [], failed: [], cancelled: true });
    expect(calls).toBe(0);

    const nanConcurrency = await runBatchImport([1, 2], async (n) => n * 2, {
      concurrency: Number.NaN,
    });
    expect(nanConcurrency.completed).toEqual([2, 4]);
    expect(nanConcurrency.cancelled).toBe(false);
  });
});
