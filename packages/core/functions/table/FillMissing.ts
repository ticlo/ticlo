import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {isEmptyCellValue, isPlainRecord, isUnsafeKey, openValidTable, parseColumnNames} from '../../util/Table.ts';
import {toFiniteNumber} from './AggregateHelper.ts';

const FILL_MISSING_METHODS = ['constant', 'forward', 'backward', 'linear'] as const;
const fillMethodSet = new Set<string>(FILL_MISSING_METHODS);

type FillMethod = (typeof FILL_MISSING_METHODS)[number];

/** Pure function that fills missing cells (`null`/`undefined`/`''`/`NaN`) while preserving format. */
export class TableFillMissingFunction extends PureFunction {
  run(): void {
    const adapter = openValidTable(this._data.getValue('input'));
    if (!adapter) {
      this._data.output(undefined);
      return;
    }

    const rawMethod = this._data.getValue('method');
    const method = rawMethod === undefined ? 'forward' : rawMethod;
    if (typeof method !== 'string' || !fillMethodSet.has(method)) {
      this._data.output(undefined);
      return;
    }

    const rows = adapter.rows;
    const rowLen = rows.length;
    const explicitCols = parseColumnNames(this._data.getValue('columns'));
    let targetCols: string[];

    if (explicitCols.length > 0) {
      targetCols = explicitCols;
    } else if (adapter.format === 'object') {
      const seen = new Set<string>();
      targetCols = [];
      for (let i = 0; i < rowLen; ++i) {
        const row = rows[i];
        if (!isPlainRecord(row)) continue;
        for (const k of Object.keys(row)) {
          if (!isUnsafeKey(k) && !seen.has(k)) {
            seen.add(k);
            targetCols.push(k);
          }
        }
      }
    } else {
      targetCols = adapter.columns.map((col) => col.name);
    }

    const fillVal = this._data.getValue('value');
    const nextRows = rows.slice();
    const cloned = new Uint8Array(rowLen);

    const setCell = (rowIdx: number, colName: string, nextVal: unknown): void => {
      if (!cloned[rowIdx]) {
        nextRows[rowIdx] = adapter.cloneRow(nextRows[rowIdx]);
        cloned[rowIdx] = 1;
      }
      nextRows[rowIdx] = adapter.setCell(nextRows[rowIdx], colName, nextVal);
    };

    const fillMode = method as FillMethod;

    for (const colName of targetCols) {
      const key = adapter.colKey(colName);
      if (key === undefined) continue;

      switch (fillMode) {
        case 'constant': {
          for (let i = 0; i < rowLen; ++i) {
            if (isEmptyCellValue(adapter.readCell(rows[i], key))) {
              setCell(i, colName, fillVal);
            }
          }
          break;
        }
        case 'forward': {
          let hasPrev = false;
          let prevVal: unknown = undefined;
          for (let i = 0; i < rowLen; ++i) {
            const cell = adapter.readCell(rows[i], key);
            if (isEmptyCellValue(cell)) {
              if (hasPrev) setCell(i, colName, prevVal);
            } else {
              prevVal = cell;
              hasPrev = true;
            }
          }
          break;
        }
        case 'backward': {
          let hasNext = false;
          let nextVal: unknown = undefined;
          for (let i = rowLen - 1; i >= 0; --i) {
            const cell = adapter.readCell(rows[i], key);
            if (isEmptyCellValue(cell)) {
              if (hasNext) setCell(i, colName, nextVal);
            } else {
              nextVal = cell;
              hasNext = true;
            }
          }
          break;
        }
        case 'linear': {
          let prevIdx = -1;
          let prevNum = Number.NaN;
          let i = 0;
          while (i < rowLen) {
            const cell = adapter.readCell(rows[i], key);
            if (!isEmptyCellValue(cell)) {
              const num = toFiniteNumber(cell);
              if (!Number.isNaN(num)) {
                prevIdx = i;
                prevNum = num;
              } else {
                prevIdx = -1;
                prevNum = Number.NaN;
              }
              i += 1;
              continue;
            }
            const gapStart = i;
            while (i < rowLen && isEmptyCellValue(adapter.readCell(rows[i], key))) {
              i += 1;
            }
            if (prevIdx >= 0 && i < rowLen) {
              const nextNum = toFiniteNumber(adapter.readCell(rows[i], key));
              if (!Number.isNaN(nextNum)) {
                const span = i - prevIdx;
                for (let g = gapStart; g < i; ++g) {
                  setCell(g, colName, prevNum + ((nextNum - prevNum) * (g - prevIdx)) / span);
                }
                prevIdx = i;
                prevNum = nextNum;
              } else {
                prevIdx = -1;
                prevNum = Number.NaN;
              }
              i += 1;
            }
          }
          break;
        }
      }
    }

    this._data.output(adapter.wrap(nextRows));
  }
}

globalFunctions.addFactory(TableFillMissingFunction, {
  id: 'table:fill-missing',
  name: 'fill-missing',
  category: 'table',
  icon: '12^:fill',
  priority: 1,
  recipient: 'input',
  properties: [
    {name: 'input', type: 'table', pinned: true},
    {name: 'columns', type: 'any', types: ['array', 'string'], pinned: true},
    {name: 'method', type: 'select', options: FILL_MISSING_METHODS, default: 'forward', pinned: true},
    {name: 'value', type: 'any'},
    {name: '#output', type: 'table', readonly: true, pinned: true},
  ],
});
