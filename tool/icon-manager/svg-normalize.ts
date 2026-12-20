import {type SvgIconSource} from './types.ts';

export const FONT_AWESOME_COMMENT =
  '<!--! Font Awesome Free by @fontawesome - https://fontawesome.com License - https://fontawesome.com/license/free (Icons: CC BY 4.0) -->';

export const REMIX_ICON_COMMENT =
  '<!--! Remix Icon - https://remixicon.com License - https://github.com/Remix-Design/RemixIcon/blob/master/License (Apache License 2.0) -->';

export const SVG_NAME_REGEX = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

export function getSvgSourceComment(source: SvgIconSource): string {
  return source === 'fontawesome' ? FONT_AWESOME_COMMENT : REMIX_ICON_COMMENT;
}

export function isSvgIconSource(value: unknown): value is SvgIconSource {
  return value === 'fontawesome' || value === 'remixicon';
}

export function detectSvgSource(rawSvg: string): SvgIconSource | null {
  if (/<!--[\s\S]*?font\s*awesome[\s\S]*?-->/i.test(rawSvg)) return 'fontawesome';
  if (/<!--[\s\S]*?remix\s*icon[\s\S]*?-->/i.test(rawSvg)) return 'remixicon';
  return null;
}

export function validateSvgName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Icon name is required.';
  if (!SVG_NAME_REGEX.test(trimmed)) {
    return 'Icon name must start with a letter or digit and use only letters, digits, hyphens, or underscores (max 64 chars).';
  }
  return null;
}

function isSolidBlackFill(value: string): boolean {
  const normalized = value.trim().toLowerCase().replace(/\s+/g, '');
  return (
    normalized === '#000' ||
    normalized === '#000000' ||
    normalized === 'black' ||
    normalized === 'rgb(0,0,0)' ||
    normalized === 'rgba(0,0,0,1)'
  );
}

export function normalizeUploadedSvg(rawSvg: string, source: SvgIconSource): string {
  if (!isSvgIconSource(source)) {
    throw new Error('Source must be either "fontawesome" or "remixicon".');
  }

  let cleaned = rawSvg.replace(/^\uFEFF/, '').trim();
  cleaned = cleaned.replace(/^(?:<\?xml[\s\S]*?\?>\s*|<!DOCTYPE[\s\S]*?>\s*)+/i, '').trim();

  const match = /^<svg\b([^>]*)>([\s\S]*)<\/svg>$/i.exec(cleaned);
  if (!match) {
    throw new Error('Input must be a complete <svg>...</svg> element.');
  }

  if (/<script\b/i.test(cleaned)) {
    throw new Error('SVG must not contain <script> elements.');
  }
  if (/<foreignObject\b/i.test(cleaned)) {
    throw new Error('SVG must not contain <foreignObject> elements.');
  }
  if (/\son[a-z]+\s*=/i.test(cleaned)) {
    throw new Error('SVG must not contain inline event handlers.');
  }
  if (/javascript\s*:/i.test(cleaned)) {
    throw new Error('SVG must not contain javascript: URLs.');
  }

  let attrs = match[1];
  const inner = match[2];

  // Ensure xmlns is present
  if (!/\bxmlns\s*=/i.test(attrs)) {
    attrs = ` xmlns="http://www.w3.org/2000/svg"${attrs}`;
  }

  // Ensure fill="currentColor" when missing or solid black
  const fillMatch = /\bfill\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
  if (!fillMatch) {
    attrs = ` fill="currentColor"${attrs}`;
  } else {
    const fillValue = fillMatch[1] ?? fillMatch[2] ?? '';
    if (isSolidBlackFill(fillValue)) {
      attrs = attrs.replace(fillMatch[0], 'fill="currentColor"');
    }
  }

  // Remove fixed width/height when viewBox is present so CSS contain scaling works cleanly
  if (/\bviewBox\s*=/i.test(attrs)) {
    attrs = attrs.replace(/\s+\bwidth\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');
    attrs = attrs.replace(/\s+\bheight\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');
  }

  const detected = detectSvgSource(cleaned);
  const licensePrefix = detected === source ? '' : getSvgSourceComment(source);

  return `<svg${attrs}>${licensePrefix}${inner}</svg>`;
}
