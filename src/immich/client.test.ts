import { describe, expect, it } from 'vitest';
import { mergeUniqueAssets, parseNextPage, type ImmichAsset } from './client';

function makeAsset(id: string, name = `${id}.jpg`): ImmichAsset {
  return { id, originalFileName: name, type: 'IMAGE' };
}

describe('parseNextPage', () => {
  it('parses integer numbers and numeric strings > 1', () => {
    expect(parseNextPage(2)).toBe(2);
    expect(parseNextPage('3')).toBe(3);
    expect(parseNextPage(' 4 ')).toBe(4);
  });

  it('returns null for nullish, empty, page <= 1, or invalid values', () => {
    expect(parseNextPage(null)).toBeNull();
    expect(parseNextPage(undefined)).toBeNull();
    expect(parseNextPage('')).toBeNull();
    expect(parseNextPage(1)).toBeNull();
    expect(parseNextPage('1')).toBeNull();
    expect(parseNextPage(0)).toBeNull();
    expect(parseNextPage(-2)).toBeNull();
    expect(parseNextPage('2.5')).toBeNull();
    expect(parseNextPage('abc')).toBeNull();
  });
});

describe('mergeUniqueAssets', () => {
  it('appends new assets while deduplicating overlapping IDs and preserving order', () => {
    const existing = [makeAsset('a'), makeAsset('b')];
    const incoming = [makeAsset('b', 'b-dup.jpg'), makeAsset('c'), makeAsset('d')];
    const merged = mergeUniqueAssets(existing, incoming);

    expect(merged.map((a) => a.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(merged[1].originalFileName).toBe('b.jpg');
  });

  it('returns the existing array reference when incoming is empty', () => {
    const existing = [makeAsset('a')];
    expect(mergeUniqueAssets(existing, [])).toBe(existing);
  });
});
