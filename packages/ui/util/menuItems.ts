import {renderUiNode} from './UiValues.ts';

function isPlainMenuRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Recursively normalize an Ant Design menu item entry (`item`, `submenu`, `group`, or `divider`),
 * converting Ticlo node slots (`label`, `icon`, `extra`, non-function `expandIcon`) via `renderUiNode`.
 */
export function normalizeMenuItem<T = Record<string, unknown>>(item: unknown): T | undefined {
  if (!isPlainMenuRecord(item)) return undefined;
  const next: Record<string, unknown> = {...item};
  if (item.label !== undefined) next.label = renderUiNode(item.label);
  if (item.icon !== undefined) next.icon = renderUiNode(item.icon);
  if (item.extra !== undefined) next.extra = renderUiNode(item.extra);
  if (item.expandIcon !== undefined && typeof item.expandIcon !== 'function') {
    next.expandIcon = renderUiNode(item.expandIcon);
  }
  if (Array.isArray(item.children)) {
    next.children = item.children
      .map((child) => normalizeMenuItem(child))
      .filter((entry): entry is Record<string, unknown> => entry !== undefined);
  }
  return next as T;
}

/** Normalize an array of menu item descriptors, filtering out non-object entries. */
export function normalizeMenuItems<T = Record<string, unknown>>(
  items: readonly unknown[] | undefined
): T[] | undefined {
  if (!items) return undefined;
  const result: T[] = [];
  for (const item of items) {
    const normalized = normalizeMenuItem<T>(item);
    if (normalized !== undefined) result.push(normalized);
  }
  return result;
}
