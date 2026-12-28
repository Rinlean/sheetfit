import { describe, expect, it } from 'vitest';
import { validateImmichUrl } from './immichProxy';

describe('validateImmichUrl', () => {
  it('accepts http and https URLs and strips trailing slashes', () => {
    expect(validateImmichUrl('http://127.0.0.1:2283/')).toEqual({ ok: true, url: 'http://127.0.0.1:2283' });
    expect(validateImmichUrl('https://photos.example.local///')).toEqual({ ok: true, url: 'https://photos.example.local' });
  });

  it('rejects empty, malformed, and non-http schemes', () => {
    expect(validateImmichUrl('').ok).toBe(false);
    expect(validateImmichUrl('not-a-url').ok).toBe(false);
    expect(validateImmichUrl('file:///etc/passwd').ok).toBe(false);
    expect(validateImmichUrl('javascript:alert(1)').ok).toBe(false);
  });
});
