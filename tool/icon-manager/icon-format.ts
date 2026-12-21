import {type IconBackground, type IconText} from '@ticlo/editor/icon/IconDefinition.ts';
import {type IconAssets} from './types.ts';

function formatFontSize(fontSize: number): string {
  if (!Number.isFinite(fontSize) || fontSize <= 0) return '';
  const rounded = Math.round(fontSize * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

export function formatIcon(background: IconBackground | undefined, texts: IconText[]): string {
  const parts: string[] = [];
  if (background && background.value.trim()) {
    parts.push(`${background.type}:${background.value}`);
  }
  for (const layer of texts) {
    if (!layer.text) continue;
    const defaultSize = layer.position ? 9 : 18;
    const sizeStr = layer.fontSize !== defaultSize ? formatFontSize(layer.fontSize) : '';
    const shift = layer.shiftUp ? '^' : '';
    parts.push(`${layer.position}${sizeStr}${shift}:${layer.text}`);
  }
  return parts.join('  ');
}

export function validateIconString(icon: string, assets: IconAssets): string[] {
  if (!icon) return [];
  const issues: string[] = [];
  let hasBackground = false;

  for (const part of icon.split(/ {2,}/)) {
    const colon = part.indexOf(':');
    if (colon < 0) {
      if (part) {
        issues.push(`Invalid expression (missing ':'): "${part}"`);
      }
      continue;
    }
    const prefix = part.substring(0, colon);
    const value = part.substring(colon + 1);
    if (prefix === 'svg' || prefix === 'path' || prefix === 'antd') {
      if (hasBackground) {
        issues.push(`Multiple backgrounds supplied; only the first valid one is used: "${part}"`);
      }
      if (!value.trim()) {
        issues.push(`Empty ${prefix} background value: "${part}"`);
        continue;
      }
      if (prefix === 'svg') {
        if (!/^[\w-]+$/.test(value)) {
          issues.push(`Invalid SVG icon name: "${value}"`);
        } else if (!assets.svgIcons.includes(value)) {
          issues.push(`Missing SVG asset: icons/functions/*/${value}.svg`);
        }
      } else if (prefix === 'antd') {
        if (!/^[\w-]+$/.test(value)) {
          issues.push(`Invalid Antd icon name: "${value}"`);
        } else if (!assets.antdIcons.includes(value)) {
          issues.push(`Unregistered Antd icon: antd:${value}`);
        }
      }
      hasBackground = true;
      continue;
    }

    const match = /^([tb]?[lr]?)(\d+(?:\.\d+)?)?(\^)?$/.exec(prefix);
    if (!match || !value || /[\u0000-\u001f]/.test(value)) {
      issues.push(`Invalid expression: "${part}"`);
      continue;
    }
    const position = match[1];
    const fontSize = match[2] ? Number(match[2]) : position ? 9 : 18;
    if (!(fontSize > 0 && Number.isFinite(fontSize))) {
      issues.push(`Invalid font size in expression: "${part}"`);
    }
  }

  return issues;
}
