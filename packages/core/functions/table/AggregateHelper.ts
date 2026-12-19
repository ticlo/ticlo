import type {ValueType} from '../../block/Descriptor.ts';
import {type TableAdapter, type TableKey, isPlainRecord} from '../../util/Table.ts';

export const AGGREGATE_METHODS = [
  'first',
  'last',
  'sum',
  'average',
  'min',
  'max',
  'count',
  'countUnique',
  'median',
  'mode',
  'variance',
  'stdDev',
  'concat',
  'concatUnique',
] as const;

export type AggregateMethod = (typeof AGGREGATE_METHODS)[number];

const aggregateMethodSet = new Set<string>(AGGREGATE_METHODS);

export function isAggregateMethod(val: unknown): val is AggregateMethod {
  return typeof val === 'string' && aggregateMethodSet.has(val);
}

export function toFiniteNumber(val: unknown): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : Number.NaN;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed === '') return Number.NaN;
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : Number.NaN;
  }
  return Number.NaN;
}

function isPresent(val: unknown): boolean {
  return val !== null && val !== undefined && !(typeof val === 'number' && Number.isNaN(val));
}

function computeVariance(
  rows: readonly unknown[],
  adapter: TableAdapter,
  key: TableKey | undefined
): number | undefined {
  let n = 0;
  let mean = 0;
  let m2 = 0;
  for (let i = 0; i < rows.length; ++i) {
    const num = toFiniteNumber(adapter.readCell(rows[i], key));
    if (Number.isNaN(num)) continue;
    n += 1;
    const delta = num - mean;
    mean += delta / n;
    m2 += delta * (num - mean);
  }
  return n >= 2 ? m2 / n : undefined;
}

/** Aggregate a single column across `rows` without unnecessary allocations. */
export function aggregateRows(
  rows: readonly unknown[],
  adapter: TableAdapter,
  key: TableKey | undefined,
  method: AggregateMethod,
  separator = ','
): unknown {
  const len = rows.length;
  switch (method) {
    case 'first':
      return len > 0 ? adapter.readCell(rows[0], key) : undefined;
    case 'last':
      return len > 0 ? adapter.readCell(rows[len - 1], key) : undefined;
    case 'sum': {
      let sum = 0;
      for (let i = 0; i < len; ++i) {
        const num = toFiniteNumber(adapter.readCell(rows[i], key));
        if (!Number.isNaN(num)) sum += num;
      }
      return sum;
    }
    case 'average': {
      let sum = 0;
      let count = 0;
      for (let i = 0; i < len; ++i) {
        const num = toFiniteNumber(adapter.readCell(rows[i], key));
        if (!Number.isNaN(num)) {
          sum += num;
          count += 1;
        }
      }
      return count > 0 ? sum / count : undefined;
    }
    case 'min': {
      let result = Infinity;
      let found = false;
      for (let i = 0; i < len; ++i) {
        const num = toFiniteNumber(adapter.readCell(rows[i], key));
        if (!Number.isNaN(num) && (!found || num < result)) {
          result = num;
          found = true;
        }
      }
      return found ? result : undefined;
    }
    case 'max': {
      let result = -Infinity;
      let found = false;
      for (let i = 0; i < len; ++i) {
        const num = toFiniteNumber(adapter.readCell(rows[i], key));
        if (!Number.isNaN(num) && (!found || num > result)) {
          result = num;
          found = true;
        }
      }
      return found ? result : undefined;
    }
    case 'count': {
      let count = 0;
      for (let i = 0; i < len; ++i) {
        if (isPresent(adapter.readCell(rows[i], key))) count += 1;
      }
      return count;
    }
    case 'countUnique': {
      const seen = new Set<unknown>();
      for (let i = 0; i < len; ++i) {
        const val = adapter.readCell(rows[i], key);
        if (isPresent(val)) seen.add(val);
      }
      return seen.size;
    }
    case 'median': {
      const nums: number[] = [];
      for (let i = 0; i < len; ++i) {
        const num = toFiniteNumber(adapter.readCell(rows[i], key));
        if (!Number.isNaN(num)) nums.push(num);
      }
      if (nums.length === 0) return undefined;
      nums.sort((a, b) => a - b);
      const mid = nums.length >> 1;
      return nums.length & 1 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
    }
    case 'mode': {
      const counts = new Map<unknown, number>();
      let bestVal: unknown = undefined;
      let bestCount = 0;
      for (let i = 0; i < len; ++i) {
        const val = adapter.readCell(rows[i], key);
        if (!isPresent(val)) continue;
        const nextCount = (counts.get(val) ?? 0) + 1;
        counts.set(val, nextCount);
        if (nextCount > bestCount) {
          bestCount = nextCount;
          bestVal = val;
        }
      }
      return bestCount > 0 ? bestVal : undefined;
    }
    case 'variance':
      return computeVariance(rows, adapter, key);
    case 'stdDev': {
      const variance = computeVariance(rows, adapter, key);
      return variance !== undefined ? Math.sqrt(variance) : undefined;
    }
    case 'concat': {
      const parts: string[] = [];
      for (let i = 0; i < len; ++i) {
        const val = adapter.readCell(rows[i], key);
        if (isPresent(val)) parts.push(String(val));
      }
      return parts.join(separator);
    }
    case 'concatUnique': {
      const seen = new Set<string>();
      const parts: string[] = [];
      for (let i = 0; i < len; ++i) {
        const val = adapter.readCell(rows[i], key);
        if (!isPresent(val)) continue;
        const str = String(val);
        if (!seen.has(str)) {
          seen.add(str);
          parts.push(str);
        }
      }
      return parts.join(separator);
    }
  }
}

export function inferredAggregateColumnType(method: AggregateMethod, srcType?: ValueType): ValueType {
  switch (method) {
    case 'sum':
    case 'average':
    case 'min':
    case 'max':
    case 'count':
    case 'countUnique':
    case 'median':
    case 'variance':
    case 'stdDev':
      return 'number';
    case 'concat':
    case 'concatUnique':
      return 'string';
    case 'first':
    case 'last':
    case 'mode':
      return srcType ?? 'any';
  }
}

export interface RowGroup {
  keyValues: unknown[];
  indices: number[];
}

interface GroupTrieNode {
  primitives?: Map<unknown, GroupTrieNode>;
  objects?: Map<string, GroupTrieNode>;
  group?: RowGroup;
}

function canonicalKey(value: unknown, visiting: WeakSet<object>): string {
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
      if (obj instanceof Date) return `D${obj.getTime()}`;
      if (Array.isArray(obj)) {
        return `a[${obj.map((item) => canonicalKey(item, visiting)).join(',')}]`;
      }
      if (isPlainRecord(obj)) {
        const keys = Object.keys(obj).sort();
        return `o{${keys.map((k) => `${JSON.stringify(k)}:${canonicalKey(Reflect.get(obj, k), visiting)}`).join(',')}}`;
      }
      return `x${String(obj)}`;
    } finally {
      visiting.delete(obj);
    }
  }
  return `x${String(value)}`;
}

function stepGroupTrie(node: GroupTrieNode, value: unknown): GroupTrieNode {
  if (value !== null && typeof value === 'object') {
    const key = canonicalKey(value, new WeakSet<object>());
    let map = node.objects;
    if (!map) {
      map = new Map();
      node.objects = map;
    }
    let next = map.get(key);
    if (!next) {
      next = {};
      map.set(key, next);
    }
    return next;
  }
  let map = node.primitives;
  if (!map) {
    map = new Map();
    node.primitives = map;
  }
  let next = map.get(value);
  if (!next) {
    next = {};
    map.set(value, next);
  }
  return next;
}

function isEmptyGroupKey(value: unknown): boolean {
  return value === null || value === undefined || value === '' || (typeof value === 'number' && Number.isNaN(value));
}

/**
 * Group row indices by one or more columns while preserving first-seen group order
 * and keeping distinct types (e.g. `1` vs `"1"`, objects vs strings) separate.
 */
export function groupRowIndices(
  rows: readonly unknown[],
  adapter: TableAdapter,
  keys: readonly (TableKey | undefined)[],
  skipEmpty: boolean
): RowGroup[] {
  const groups: RowGroup[] = [];
  const keyLen = keys.length;

  if (keyLen === 1) {
    const key = keys[0];
    const primMap = new Map<unknown, RowGroup>();
    const objMap = new Map<string, RowGroup>();

    for (let i = 0; i < rows.length; ++i) {
      const val = adapter.readCell(rows[i], key);
      if (skipEmpty && isEmptyGroupKey(val)) continue;
      if (val !== null && typeof val === 'object') {
        const objKey = canonicalKey(val, new WeakSet<object>());
        let grp = objMap.get(objKey);
        if (!grp) {
          grp = {keyValues: [val], indices: []};
          objMap.set(objKey, grp);
          groups.push(grp);
        }
        grp.indices.push(i);
      } else {
        let grp = primMap.get(val);
        if (!grp) {
          grp = {keyValues: [val], indices: []};
          primMap.set(val, grp);
          groups.push(grp);
        }
        grp.indices.push(i);
      }
    }
    return groups;
  }

  const root: GroupTrieNode = {};
  for (let i = 0; i < rows.length; ++i) {
    const row = rows[i];
    const keyValues = new Array<unknown>(keyLen);
    let skip = false;
    for (let j = 0; j < keyLen; ++j) {
      const val = adapter.readCell(row, keys[j]);
      if (skipEmpty && isEmptyGroupKey(val)) {
        skip = true;
        break;
      }
      keyValues[j] = val;
    }
    if (skip) continue;

    let node = root;
    for (let j = 0; j < keyLen; ++j) {
      node = stepGroupTrie(node, keyValues[j]);
    }
    if (!node.group) {
      node.group = {keyValues, indices: []};
      groups.push(node.group);
    }
    node.group.indices.push(i);
  }
  return groups;
}
