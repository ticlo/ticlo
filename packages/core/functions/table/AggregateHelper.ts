import {type TableAdapter, type TableKey} from '../../util/Table.ts';
import {
  AGGREGATE_METHODS,
  type AggregateMethod,
  aggregateByIndex,
  inferredAggregateColumnType,
  isAggregateMethod,
  toFiniteNumber,
} from '../base/Aggregate.ts';
import {canonicalObjectKey} from '../base/CompareValue.ts';

export {AGGREGATE_METHODS, type AggregateMethod, isAggregateMethod, toFiniteNumber, inferredAggregateColumnType};

/** Aggregate a single column across `rows` without unnecessary allocations. */
export function aggregateRows(
  rows: readonly unknown[],
  adapter: TableAdapter,
  key: TableKey | undefined,
  method: AggregateMethod,
  separator = ','
): unknown {
  return aggregateByIndex(rows.length, (i) => adapter.readCell(rows[i], key), method, separator);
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

function stepGroupTrie(node: GroupTrieNode, value: unknown): GroupTrieNode {
  if (value !== null && typeof value === 'object') {
    const key = canonicalObjectKey(value, new WeakSet<object>());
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
        const objKey = canonicalObjectKey(val, new WeakSet<object>());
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
