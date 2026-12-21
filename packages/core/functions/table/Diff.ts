import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {
  type TableAdapter,
  type TableFormat,
  convertTableFormat,
  isPlainRecord,
  isUnsafeKey,
  openValidTable,
  parseColumnNames,
} from '../../util/Table.ts';
import {canonicalObjectKey} from '../base/CompareValue.ts';

const DIFF_FORMATS = ['auto', 'matrix', 'object'] as const;

function isKeyPresent(val: unknown): boolean {
  return val !== null && val !== undefined && !(typeof val === 'number' && Number.isNaN(val));
}

function cellsEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a !== null && b !== null && typeof a === 'object' && typeof b === 'object') {
    return canonicalObjectKey(a, new WeakSet<object>()) === canonicalObjectKey(b, new WeakSet<object>());
  }
  return false;
}

function formatRows(rows: unknown[], adapter: TableAdapter | null, targetFormat: TableFormat): unknown {
  if (!adapter) {
    return targetFormat === 'matrix' ? {columns: [], rows: []} : [];
  }
  const wrapped = adapter.wrap(rows);
  return targetFormat === 'array' ? rows : convertTableFormat(wrapped, targetFormat);
}

/** Pure function that diffs two tables by a primary key column into added, removed, and changed rows. */
export class TableDiffFunction extends PureFunction {
  private _clearOutputs(): void {
    this._data.output(undefined, 'added');
    this._data.output(undefined, 'removed');
    this._data.output(undefined, 'changed');
    this._data.output(undefined, 'hasChanges');
  }

  run(): void {
    const beforeAdapter = openValidTable(this._data.getValue('before'));
    const afterAdapter = openValidTable(this._data.getValue('after'));
    const keyColumn = this._data.getValue('keyColumn');

    if (
      (!beforeAdapter && !afterAdapter) ||
      typeof keyColumn !== 'string' ||
      keyColumn === '' ||
      isUnsafeKey(keyColumn)
    ) {
      this._clearOutputs();
      return;
    }

    const rawFormat = this._data.getValue('format');
    const targetFormat: TableFormat =
      rawFormat === 'matrix' || rawFormat === 'object' ? rawFormat : (afterAdapter?.format ?? beforeAdapter!.format);

    const added: unknown[] = [];
    const removed: unknown[] = [];
    const changed: unknown[] = [];

    if (!beforeAdapter) {
      for (let i = 0; i < afterAdapter!.rows.length; ++i) {
        added.push(afterAdapter!.rows[i]);
      }
    } else if (!afterAdapter) {
      for (let i = 0; i < beforeAdapter.rows.length; ++i) {
        removed.push(beforeAdapter.rows[i]);
      }
    } else {
      const explicitCols = parseColumnNames(this._data.getValue('columns'));
      let compareCols: string[];
      if (explicitCols.length > 0) {
        compareCols = explicitCols;
      } else {
        const seen = new Set<string>();
        compareCols = [];
        for (const col of beforeAdapter.columns) {
          if (!isUnsafeKey(col.name) && !seen.has(col.name)) {
            seen.add(col.name);
            compareCols.push(col.name);
          }
        }
        for (const col of afterAdapter.columns) {
          if (!isUnsafeKey(col.name) && !seen.has(col.name)) {
            seen.add(col.name);
            compareCols.push(col.name);
          }
        }
        if (beforeAdapter.format === 'object') {
          for (const row of beforeAdapter.rows) {
            if (!isPlainRecord(row)) continue;
            for (const k of Object.keys(row)) {
              if (!isUnsafeKey(k) && !seen.has(k)) {
                seen.add(k);
                compareCols.push(k);
              }
            }
          }
        }
        if (afterAdapter.format === 'object') {
          for (const row of afterAdapter.rows) {
            if (!isPlainRecord(row)) continue;
            for (const k of Object.keys(row)) {
              if (!isUnsafeKey(k) && !seen.has(k)) {
                seen.add(k);
                compareCols.push(k);
              }
            }
          }
        }
      }

      const bKeyCol = beforeAdapter.colKey(keyColumn);
      const aKeyCol = afterAdapter.colKey(keyColumn);
      const bCompareKeys = compareCols.map((name) => beforeAdapter.colKey(name));
      const aCompareKeys = compareCols.map((name) => afterAdapter.colKey(name));

      const beforeRows = beforeAdapter.rows;
      const afterRows = afterAdapter.rows;
      const beforeByKey = new Map<unknown, number>();
      const matchedBefore = new Uint8Array(beforeRows.length);

      for (let i = 0; i < beforeRows.length; ++i) {
        const k = beforeAdapter.readCell(beforeRows[i], bKeyCol);
        if (isKeyPresent(k) && !beforeByKey.has(k)) {
          beforeByKey.set(k, i);
        }
      }

      for (let i = 0; i < afterRows.length; ++i) {
        const aRow = afterRows[i];
        const k = afterAdapter.readCell(aRow, aKeyCol);
        const bIdx = isKeyPresent(k) ? beforeByKey.get(k) : undefined;
        if (bIdx === undefined) {
          added.push(aRow);
          continue;
        }
        matchedBefore[bIdx] = 1;
        const bRow = beforeRows[bIdx];
        let isDifferent = false;
        for (let c = 0; c < compareCols.length; ++c) {
          if (
            !cellsEqual(beforeAdapter.readCell(bRow, bCompareKeys[c]), afterAdapter.readCell(aRow, aCompareKeys[c]))
          ) {
            isDifferent = true;
            break;
          }
        }
        if (isDifferent) {
          changed.push(aRow);
        }
      }

      for (let i = 0; i < beforeRows.length; ++i) {
        if (!matchedBefore[i]) {
          removed.push(beforeRows[i]);
        }
      }
    }

    this._data.output(formatRows(added, afterAdapter ?? beforeAdapter, targetFormat), 'added');
    this._data.output(formatRows(removed, beforeAdapter ?? afterAdapter, targetFormat), 'removed');
    this._data.output(formatRows(changed, afterAdapter ?? beforeAdapter, targetFormat), 'changed');
    this._data.output(added.length > 0 || removed.length > 0 || changed.length > 0, 'hasChanges');
  }

  cleanup(): void {
    this._clearOutputs();
  }
}

globalFunctions.addFactory(TableDiffFunction, {
  id: 'table:diff',
  name: 'diff',
  category: 'table',
  icon: 'svg:table-frame  11+1:△',
  priority: 1,
  recipient: 'before',
  properties: [
    {name: 'before', type: 'table', pinned: true},
    {name: 'after', type: 'table', pinned: true},
    {name: 'keyColumn', type: 'string', pinned: true},
    {name: 'added', type: 'table', readonly: true, pinned: true},
    {name: 'removed', type: 'table', readonly: true, pinned: true},
    {name: 'changed', type: 'table', readonly: true, pinned: true},
  ],
  optional: {
    format: {name: 'format', type: 'select', options: DIFF_FORMATS, default: 'auto'},
    columns: {name: 'columns', type: 'any', types: ['array', 'string']},
    hasChanges: {name: 'hasChanges', type: 'toggle', readonly: true},
  },
});
