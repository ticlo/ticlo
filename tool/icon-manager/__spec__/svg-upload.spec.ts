import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import {detectSvgSource, normalizeUploadedSvg, validateSvgName} from '../svg-normalize.ts';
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

  it('normalizes Font Awesome SVGs without embedding license comments', () => {
    const out = normalizeUploadedSvg('<svg viewBox="0 0 512 512"><path d="M1 1"/></svg>', 'fontawesome');
    expect(out).toBe(
      '<svg fill="currentColor" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path d="M1 1"/></svg>'
    );
    expect(out).not.toContain('<!--');
  });

  it('strips existing Font Awesome and Remix Icon XML comments', () => {
    const faRaw =
      '<!-- leading --><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><!--! Font Awesome Free 6.3.0 by @fontawesome - CC BY 4.0 --><path d="M1 1"/><!-- trailing --></svg><!-- end -->';
    expect(normalizeUploadedSvg(faRaw, 'fontawesome')).toBe(
      '<svg fill="currentColor" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path d="M1 1"/></svg>'
    );

    const riRaw =
      '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="rgba(0, 0, 0, 1)"><!-- Remix Icon --><path d="M1 1"/></svg>';
    expect(normalizeUploadedSvg(riRaw, 'remixicon')).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M1 1"/></svg>'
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
  it('saves into source folders, strips comments, rejects cross-folder duplicates, and moves on overwrite', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticlo-svg-upload-'));
    try {
      const first = saveUploadedSvg(tmpDir, {
        name: 'upload-test',
        source: 'remixicon',
        svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="#000"><!-- Remix Icon --><path d="M1 1"/></svg>',
      });
      expect(first.file).toBe('icons/functions/remixicon/upload-test.svg');
      const firstContent = fs.readFileSync(first.absPath, 'utf8');
      expect(firstContent).toContain('fill="currentColor"');
      expect(firstContent).not.toContain('<!--');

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
      expect(conflictErr?.message).toContain('icons/functions/remixicon/upload-test.svg');

      const overwritten = saveUploadedSvg(tmpDir, {
        name: 'upload-test',
        source: 'fontawesome',
        svg: '<svg viewBox="0 0 24 24"><!--! Font Awesome --><path d="M2 2"/></svg>',
        overwrite: true,
      });
      expect(overwritten.file).toBe('icons/functions/fontawesome/upload-test.svg');
      expect(fs.existsSync(first.absPath)).toBe(false);
      const content = fs.readFileSync(overwritten.absPath, 'utf8');
      expect(content).not.toContain('<!--');
      expect(content).toContain('M2 2');
    } finally {
      fs.rmSync(tmpDir, {recursive: true, force: true});
    }
  });
});
