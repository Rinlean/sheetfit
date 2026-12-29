import { describe, expect, it } from 'vitest';
import { buildPrintDocumentHtml } from './print';

describe('buildPrintDocumentHtml', () => {
  it('emits named @page rules with exact physical mm sizes for mixed orientations', () => {
    const html = buildPrintDocumentHtml([
      { widthMm: 210, heightMm: 297, imageSrc: 'blob:page-1', label: 'SheetFit page 1' },
      { widthMm: 297, heightMm: 210, imageSrc: 'blob:page-2', label: 'SheetFit page 2' },
    ]);

    expect(html).toContain('@page sf-page-0 { size: 210mm 297mm; margin: 0; }');
    expect(html).toContain('@page sf-page-1 { size: 297mm 210mm; margin: 0; }');
    expect(html).toContain('.sf-sheet-0 { page: sf-page-0; width: 210mm; height: 297mm; }');
    expect(html).toContain('.sf-sheet-1 { page: sf-page-1; width: 297mm; height: 210mm; }');
    expect(html).toContain('print-color-adjust: exact;');
    expect(html).toContain('break-after: page;');
    expect(html).toContain('<img src="blob:page-1" alt="SheetFit page 1" />');
    expect(html).toContain('<img src="blob:page-2" alt="SheetFit page 2" />');
  });

  it('escapes HTML special characters in attributes', () => {
    const html = buildPrintDocumentHtml([
      { widthMm: 100, heightMm: 150, imageSrc: 'blob:x&y"z', label: 'Page <1> & "test"' },
    ]);

    expect(html).toContain('src="blob:x&amp;y&quot;z"');
    expect(html).toContain('alt="Page &lt;1&gt; &amp; &quot;test&quot;"');
  });
});
