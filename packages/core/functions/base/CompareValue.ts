import {smartStrCompare} from '../../util/String.ts';
import {isPlainRecord} from '../../util/Table.ts';

export const SORT_ORDERS = ['asc', 'desc'] as const;
export const SORT_MODES = ['auto', 'number', 'string', 'natural'] as const;

export type SortMode = (typeof SORT_MODES)[number];

function isEmptySortValue(value: unknown): boolean {
  return value == null || (typeof value === 'number' && Number.isNaN(value));
}

function toSortNumber(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : Number.NaN;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') return Number.NaN;
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : Number.NaN;
  }
  return Number.NaN;
}

function isDateLike(value: unknown): value is Date | {toMillis: () => number} {
  if (value instanceof Date) return true;
  return typeof value === 'object' && value !== null && typeof (value as {toMillis?: unknown}).toMillis === 'function';
}

function toTimestamp(value: Date | {toMillis: () => number}): number {
  return value instanceof Date ? value.getTime() : value.toMillis();
}

/**
 * Compare two values according to `mode` and direction (`1` asc, `-1` desc).
 * Empty values (`null`, `undefined`, `NaN`) always sort last regardless of direction.
 */
export function compareValues(a: unknown, b: unknown, mode: SortMode, dir: 1 | -1): number {
  const aEmpty = isEmptySortValue(a);
  const bEmpty = isEmptySortValue(b);
  if (aEmpty || bEmpty) {
    if (aEmpty && bEmpty) return 0;
    return aEmpty ? 1 : -1;
  }

  switch (mode) {
    case 'number': {
      const na = toSortNumber(a);
      const nb = toSortNumber(b);
      const aInvalid = Number.isNaN(na);
      const bInvalid = Number.isNaN(nb);
      if (aInvalid || bInvalid) {
        if (aInvalid && bInvalid) return 0;
        return aInvalid ? 1 : -1;
      }
      return na < nb ? -dir : na > nb ? dir : 0;
    }
    case 'string': {
      const sa = String(a);
      const sb = String(b);
      return sa < sb ? -dir : sa > sb ? dir : 0;
    }
    case 'natural': {
      return smartStrCompare(String(a), String(b)) * dir;
    }
    case 'auto': {
      if (typeof a === 'number' && typeof b === 'number') {
        return a < b ? -dir : a > b ? dir : 0;
      }
      if (typeof a === 'boolean' && typeof b === 'boolean') {
        return a === b ? 0 : a ? dir : -dir;
      }
      if (isDateLike(a) && isDateLike(b)) {
        const ta = toTimestamp(a);
        const tb = toTimestamp(b);
        const aInvalid = Number.isNaN(ta);
        const bInvalid = Number.isNaN(tb);
        if (aInvalid || bInvalid) {
          if (aInvalid && bInvalid) return 0;
          return aInvalid ? 1 : -1;
        }
        return ta < tb ? -dir : ta > tb ? dir : 0;
      }
      return smartStrCompare(String(a), String(b)) * dir;
    }
  }
}

/**
 * Produce a cycle-safe canonical key string distinguishing primitive types,
 * arrays, dates, and plain objects (independent of own key order).
 */
export function canonicalObjectKey(value: unknown, visiting: WeakSet<object>): string {
  if (value === null) return 'n';
  const type = typeof value;
  if (type === 'undefined') return 'u';
  if (type === 'boolean') return value ? 'b1' : 'b0';
  if (type === 'number') {
    if (Number.isNaN(value)) return 'dNaN';
    if (Object.is(value, -0)) return 'd0';
    return `d${value}`;
  }
  if (type === 'bigint') return `i${value}`;
  if (type === 'string') return `s${JSON.stringify(value)}`;
  if (type === 'object') {
    const obj = value as object;
    if (visiting.has(obj)) return 'c';
    visiting.add(obj);
    try {
      if (obj instanceof Date) {
        return `D${obj.getTime()}`;
      }
      if (Array.isArray(obj)) {
        const parts = new Array<string>(obj.length);
        for (let i = 0; i < obj.length; ++i) {
          parts[i] = canonicalObjectKey(obj[i], visiting);
        }
        return `a[${parts.join(',')}]`;
      }
      if (isPlainRecord(obj)) {
        const keys = Object.keys(obj).sort();
        const parts = new Array<string>(keys.length);
        for (let i = 0; i < keys.length; ++i) {
          const k = keys[i];
          parts[i] = `${JSON.stringify(k)}:${canonicalObjectKey(Reflect.get(obj, k), visiting)}`;
        }
        return `o{${parts.join(',')}}`;
      }
      return `x${String(obj)}`;
    } finally {
      visiting.delete(obj);
    }
  }
  return `x${String(value)}`;
}
