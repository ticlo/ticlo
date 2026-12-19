import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {type TableKey, isPlainRecord, openValidTable, parseColumnNames} from '../../util/Table.ts';

const DISTINCT_KEEP_MODES = ['first', 'last'] as const;

interface TrieNode {
  primitives?: Map<unknown, TrieNode>;
  objects?: Map<string, TrieNode>;
  done?: boolean;
}

function canonicalObjectKey(value: unknown, visiting: WeakSet<object>): string {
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

function stepTrie(node: TrieNode, value: unknown): TrieNode {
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

/** Pure function that removes duplicate rows by specified columns or whole row while preserving format. */
export class TableDistinctFunction extends PureFunction {
  run(): void {
    const adapter = openValidTable(this._data.getValue('input'));
    if (!adapter) {
      this._data.output(undefined);
      return;
    }

    const selected = parseColumnNames(this._data.getValue('columns'));
    const keepLast = this._data.getValue('keep') === 'last';
    const rows = adapter.rows;
    const rowLen = rows.length;
    const nextRows: unknown[] = [];

    const start = keepLast ? rowLen - 1 : 0;
    const end = keepLast ? -1 : rowLen;
    const step = keepLast ? -1 : 1;

    if (selected.length === 1) {
      const key = adapter.colKey(selected[0]);
      const seenPrimitives = new Set<unknown>();
      const seenObjects = new Set<string>();

      for (let i = start; i !== end; i += step) {
        const row = rows[i];
        const val = adapter.readCell(row, key);
        if (val !== null && typeof val === 'object') {
          const objKey = canonicalObjectKey(val, new WeakSet<object>());
          if (seenObjects.has(objKey)) continue;
          seenObjects.add(objKey);
        } else {
          if (seenPrimitives.has(val)) continue;
          seenPrimitives.add(val);
        }
        nextRows.push(row);
      }
    } else if (selected.length > 1) {
      const keys: (TableKey | undefined)[] = selected.map((name) => adapter.colKey(name));
      const keyLen = keys.length;
      const root: TrieNode = {};

      for (let i = start; i !== end; i += step) {
        const row = rows[i];
        let node = root;
        for (let j = 0; j < keyLen; ++j) {
          node = stepTrie(node, adapter.readCell(row, keys[j]));
        }
        if (node.done) continue;
        node.done = true;
        nextRows.push(row);
      }
    } else if (adapter.format === 'matrix') {
      const colCount = adapter.columns.length;
      const root: TrieNode = {};

      for (let i = start; i !== end; i += step) {
        const row = rows[i];
        let node = root;
        for (let j = 0; j < colCount; ++j) {
          node = stepTrie(node, adapter.readCell(row, j));
        }
        if (node.done) continue;
        node.done = true;
        nextRows.push(row);
      }
    } else {
      // whole-row deduplication for object and legacy array tables
      const seen = new Set<string>();
      for (let i = start; i !== end; i += step) {
        const row = rows[i];
        const rowKey = canonicalObjectKey(row, new WeakSet<object>());
        if (seen.has(rowKey)) continue;
        seen.add(rowKey);
        nextRows.push(row);
      }
    }

    if (keepLast) {
      nextRows.reverse();
    }

    this._data.output(adapter.wrap(nextRows));
  }
}

globalFunctions.addFactory(TableDistinctFunction, {
  id: 'table:distinct',
  name: 'distinct',
  category: 'table',
  icon: '12^:uniq',
  priority: 1,
  recipient: 'input',
  properties: [
    {name: 'input', type: 'table', pinned: true},
    {name: 'columns', type: 'any', types: ['array', 'string'], pinned: true},
    {name: 'keep', type: 'select', options: DISTINCT_KEEP_MODES, default: 'first'},
    {name: '#output', type: 'table', readonly: true, pinned: true},
  ],
});
