import {type IconBackground, type IconText} from '@ticlo/editor/icon/IconDefinition.ts';
import {type IconAssets} from './types.ts';

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '';
  const rounded = Math.round(value * 100) / 100;
  return String(rounded === 0 ? 0 : rounded);
}

function formatFontSize(fontSize: number): string {
  if (!Number.isFinite(fontSize) || fontSize <= 0) return '';
  return formatNumber(fontSize);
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
    const offsetStr = layer.offsetY
      ? layer.offsetY > 0
        ? `+${formatNumber(layer.offsetY)}`
        : formatNumber(layer.offsetY)
      : '';
    parts.push(`${layer.position}${sizeStr}${offsetStr}:${layer.text}`);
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

    const match = /^([tb]?[lr]?)(\d+(?:\.\d+)?)?([+-]\d+(?:\.\d+)?)?$/.exec(prefix);
    if (!match || !value || /[\u0000-\u001f]/.test(value)) {
      issues.push(`Invalid expression: "${part}"`);
      continue;
    }
    const position = match[1];
    const fontSize = match[2] ? Number(match[2]) : position ? 9 : 18;
    const offsetY = match[3] ? Number(match[3]) || 0 : 0;
    if (!(fontSize > 0 && Number.isFinite(fontSize) && Number.isFinite(offsetY))) {
      issues.push(`Invalid expression: "${part}"`);
    }
  }

  return issues;
}
