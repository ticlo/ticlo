import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {type MatrixColumnDesc, isPlainRecord, isUnsafeKey, openValidTable, parseColumnNames} from '../../util/Table.ts';

const SELECT_COLUMN_MODES = ['include', 'exclude'] as const;

/** Pure function that selects or excludes columns from a table while preserving its format. */
export class TableSelectColumnsFunction extends PureFunction {
  run(): void {
    const adapter = openValidTable(this._data.getValue('input'));
    if (!adapter) {
      this._data.output(undefined);
      return;
    }

    const selected = parseColumnNames(this._data.getValue('columns'));
    const exclude = this._data.getValue('mode') === 'exclude';
    const rows = adapter.rows;
    const rowLen = rows.length;

    if (adapter.format === 'matrix' || adapter.format === 'array') {
      const outCols: MatrixColumnDesc[] = [];
      const srcIndices: number[] = [];

      if (exclude) {
        const excludeSet = new Set(selected);
        for (const col of adapter.columns) {
          if (col.index === undefined || excludeSet.has(col.name)) continue;
          srcIndices.push(col.index);
          if (adapter.format === 'matrix') {
            outCols.push(col.desc ? {...col.desc} : {name: col.name, type: 'any'});
          }
        }
      } else {
        for (const name of selected) {
          const col = adapter.columnByName.get(name);
          if (!col || col.index === undefined) continue;
          srcIndices.push(col.index);
          if (adapter.format === 'matrix') {
            outCols.push(col.desc ? {...col.desc} : {name: col.name, type: 'any'});
          }
        }
      }

      const colLen = srcIndices.length;
      const nextRows = new Array<unknown[]>(rowLen);
      for (let i = 0; i < rowLen; ++i) {
        const srcRow = rows[i];
        const nextRow = new Array<unknown>(colLen);
        if (Array.isArray(srcRow)) {
          for (let j = 0; j < colLen; ++j) {
            nextRow[j] = srcRow[srcIndices[j]];
          }
        }
        nextRows[i] = nextRow;
      }

      this._data.output(adapter.format === 'matrix' ? adapter.wrap(nextRows, outCols) : nextRows);
      return;
    }

    // object format: inspect own keys per row so sparse keys in middle rows are never dropped
    const nextRows = new Array<Record<string, unknown>>(rowLen);
    if (exclude) {
      const excludeSet = new Set(selected);
      for (let i = 0; i < rowLen; ++i) {
        const srcRow = rows[i];
        const nextRow: Record<string, unknown> = {};
        if (isPlainRecord(srcRow)) {
          for (const key of Object.keys(srcRow)) {
            if (!isUnsafeKey(key) && !excludeSet.has(key)) {
              nextRow[key] = Reflect.get(srcRow, key);
            }
          }
        }
        nextRows[i] = nextRow;
      }
    } else {
      const selLen = selected.length;
      for (let i = 0; i < rowLen; ++i) {
        const srcRow = rows[i];
        const nextRow: Record<string, unknown> = {};
        if (isPlainRecord(srcRow)) {
          for (let j = 0; j < selLen; ++j) {
            const name = selected[j];
            if (Object.hasOwn(srcRow, name)) {
              nextRow[name] = Reflect.get(srcRow, name);
            }
          }
        }
        nextRows[i] = nextRow;
      }
    }

    this._data.output(nextRows);
  }
}

globalFunctions.addFactory(TableSelectColumnsFunction, {
  id: 'table:select-columns',
  name: 'select-columns',
  category: 'table',
  icon: 'svg:table-frame  10+2:✓',
  priority: 1,
  recipient: 'input',
  properties: [
    {name: 'input', type: 'table', pinned: true},
    {name: 'columns', type: 'any', types: ['array', 'string'], pinned: true},
    {name: 'mode', type: 'select', options: SELECT_COLUMN_MODES, default: 'include'},
    {name: '#output', type: 'table', readonly: true, pinned: true},
  ],
});
