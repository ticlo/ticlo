import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import {
  FONT_AWESOME_COMMENT,
  REMIX_ICON_COMMENT,
  detectSvgSource,
  normalizeUploadedSvg,
  validateSvgName,
} from '../svg-normalize.ts';
import {saveUploadedSvg} from '../svg-upload.ts';

describe('svg-normalize', () => {
  it('detects Font Awesome and Remix Icon license comments', () => {
    expect(detectSvgSource('<svg><!--! Font Awesome Free 6.3.0 by @fontawesome --><path d="M0 0"/></svg>')).toBe(
      'fontawesome'
    );
    expect(detectSvgSource('<svg><!-- Remix Icon v4.0 --><path d="M0 0"/></svg>')).toBe('remixicon');
    expect(detectSvgSource('<svg viewBox="0 0 24 24"><path d="M0 0"/></svg>')).toBeNull();
  });

  it('validates icon slugs safely', () => {
    expect(validateSvgName('clock')).toBeNull();
    expect(validateSvgName('arrow_up-2')).toBeNull();
    expect(validateSvgName('')).toBeTruthy();
    expect(validateSvgName('bad name')).toBeTruthy();
    expect(validateSvgName('icon.svg')).toBeTruthy();
    expect(validateSvgName('../escape')).toBeTruthy();
    expect(validateSvgName('-leading-hyphen')).toBeTruthy();
  });

  it('normalizes Font Awesome SVGs without existing fill or comment', () => {
    const out = normalizeUploadedSvg('<svg viewBox="0 0 512 512"><path d="M1 1"/></svg>', 'fontawesome');
    expect(out).toBe(
      `<svg fill="currentColor" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${FONT_AWESOME_COMMENT}<path d="M1 1"/></svg>`
    );
  });

  it('preserves existing Font Awesome license comment instead of duplicating', () => {
    const existing = '<!--! Font Awesome Free 6.3.0 by @fontawesome - CC BY 4.0 -->';
    const out = normalizeUploadedSvg(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${existing}<path d="M1 1"/></svg>`,
      'fontawesome'
    );
    expect(out).toBe(
      `<svg fill="currentColor" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${existing}<path d="M1 1"/></svg>`
    );
    expect(out.match(/<!--[\s\S]*?-->/g)).toHaveLength(1);
  });

  it('normalizes Remix Icon black fill, strips fixed dimensions when viewBox exists, and adds Apache 2.0 comment', () => {
    const raw =
      '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="rgba(0, 0, 0, 1)"><path d="M1 1"/></svg>';
    const out = normalizeUploadedSvg(raw, 'remixicon');
    expect(out).toBe(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">${REMIX_ICON_COMMENT}<path d="M1 1"/></svg>`
    );
  });

  it('preserves explicit non-black colors and fill="none"', () => {
    const colored = normalizeUploadedSvg('<svg viewBox="0 0 24 24" fill="#ff0000"><path d="M1 1"/></svg>', 'remixicon');
    expect(colored).toContain('fill="#ff0000"');
    const none = normalizeUploadedSvg(
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M1 1"/></svg>',
      'remixicon'
    );
    expect(none).toContain('fill="none"');
  });

  it('rejects non-SVG and unsafe content', () => {
    expect(() => normalizeUploadedSvg('<div>nope</div>', 'fontawesome')).toThrow(/<svg>/);
    expect(() => normalizeUploadedSvg('<svg><script>alert(1)</script></svg>', 'fontawesome')).toThrow(/<script>/);
    expect(() => normalizeUploadedSvg('<svg><foreignObject/></svg>', 'fontawesome')).toThrow(/<foreignObject>/);
    expect(() => normalizeUploadedSvg('<svg onload="alert(1)"></svg>', 'fontawesome')).toThrow(/event handlers/);
    expect(() => normalizeUploadedSvg('<svg><a href="javascript:alert(1)"></a></svg>', 'fontawesome')).toThrow(
      /javascript:/
    );
  });
});

describe('saveUploadedSvg', () => {
  it('saves normalized SVG, rejects duplicates with 409, and supports overwrite', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticlo-svg-upload-'));
    try {
      const first = saveUploadedSvg(tmpDir, {
        name: 'upload-test',
        source: 'remixicon',
        svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="#000"><path d="M1 1"/></svg>',
      });
      expect(first.file).toBe('icons/functions/upload-test.svg');
      expect(fs.readFileSync(first.absPath, 'utf8')).toContain(REMIX_ICON_COMMENT);
      expect(fs.readFileSync(first.absPath, 'utf8')).toContain('fill="currentColor"');

      let conflictErr: (Error & {statusCode?: number}) | undefined;
      try {
        saveUploadedSvg(tmpDir, {
          name: 'upload-test',
          source: 'fontawesome',
          svg: '<svg viewBox="0 0 24 24"><path d="M2 2"/></svg>',
        });
      } catch (err) {
        conflictErr = err as Error & {statusCode?: number};
      }
      expect(conflictErr?.statusCode).toBe(409);

      const overwritten = saveUploadedSvg(tmpDir, {
        name: 'upload-test',
        source: 'fontawesome',
        svg: '<svg viewBox="0 0 24 24"><path d="M2 2"/></svg>',
        overwrite: true,
      });
      const content = fs.readFileSync(overwritten.absPath, 'utf8');
      expect(content).toContain(FONT_AWESOME_COMMENT);
      expect(content).toContain('M2 2');
    } finally {
      fs.rmSync(tmpDir, {recursive: true, force: true});
    }
  });
});
