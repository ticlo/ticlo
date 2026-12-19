import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {type MatrixColumnDesc, isPlainRecord, isUnsafeKey, openValidTable, parseColumnNames} from '../../util/Table.ts';
import {groupRowIndices, toFiniteNumber} from './AggregateHelper.ts';

const WINDOW_METHODS = ['delta', 'cumsum', 'movingAvg', 'movingSum', 'percentOfTotal', 'rank', 'rowNumber'] as const;
const windowMethodSet = new Set<string>(WINDOW_METHODS);

type WindowMethod = (typeof WINDOW_METHODS)[number];

/** Pure function that computes window/running analytics as a new or updated column while preserving format. */
export class TableWindowFunction extends PureFunction {
  run(): void {
    const adapter = openValidTable(this._data.getValue('input'));
    if (!adapter) {
      this._data.output(undefined);
      return;
    }

    const rawMethod = this._data.getValue('method');
    const method = rawMethod === undefined ? 'delta' : rawMethod;
    if (typeof method !== 'string' || !windowMethodSet.has(method)) {
      this._data.output(undefined);
      return;
    }
    const winMethod = method as WindowMethod;

    const rawColumn = this._data.getValue('column');
    const column = typeof rawColumn === 'string' ? rawColumn : '';
    if (winMethod !== 'rowNumber' && column === '') {
      this._data.output(undefined);
      return;
    }

    const rawOutCol = this._data.getValue('outColumn');
    const outName =
      typeof rawOutCol === 'string' && rawOutCol !== '' && !isUnsafeKey(rawOutCol)
        ? rawOutCol
        : winMethod === 'rowNumber'
          ? 'rowNumber'
          : `${column}_${winMethod}`;

    const rawWinSize = this._data.getValue('windowSize');
    const winSize =
      typeof rawWinSize === 'number' && Number.isFinite(rawWinSize) && rawWinSize >= 1 ? Math.trunc(rawWinSize) : 3;

    const rows = adapter.rows;
    const rowLen = rows.length;
    const partitionCols = parseColumnNames(this._data.getValue('partitionBy'));
    const partitions: number[][] =
      partitionCols.length > 0
        ? groupRowIndices(
            rows,
            adapter,
            partitionCols.map((name) => adapter.colKey(name)),
            false
          ).map((g) => g.indices)
        : [Array.from({length: rowLen}, (_, i) => i)];

    const colKey = column !== '' ? adapter.colKey(column) : undefined;
    const computed = new Array<unknown>(rowLen);

    for (let p = 0; p < partitions.length; ++p) {
      const indices = partitions[p];
      const pLen = indices.length;

      switch (winMethod) {
        case 'rowNumber': {
          for (let i = 0; i < pLen; ++i) {
            computed[indices[i]] = i + 1;
          }
          break;
        }
        case 'delta': {
          let prevNum = Number.NaN;
          for (let i = 0; i < pLen; ++i) {
            const idx = indices[i];
            const num = toFiniteNumber(adapter.readCell(rows[idx], colKey));
            if (Number.isNaN(num)) {
              computed[idx] = undefined;
            } else {
              computed[idx] = Number.isNaN(prevNum) ? undefined : num - prevNum;
              prevNum = num;
            }
          }
          break;
        }
        case 'cumsum': {
          let sum = 0;
          for (let i = 0; i < pLen; ++i) {
            const idx = indices[i];
            const num = toFiniteNumber(adapter.readCell(rows[idx], colKey));
            if (Number.isNaN(num)) {
              computed[idx] = undefined;
            } else {
              sum += num;
              computed[idx] = sum;
            }
          }
          break;
        }
        case 'movingSum':
        case 'movingAvg': {
          const vals = new Array<number>(pLen);
          let sum = 0;
          let count = 0;
          for (let i = 0; i < pLen; ++i) {
            const idx = indices[i];
            const num = toFiniteNumber(adapter.readCell(rows[idx], colKey));
            vals[i] = num;
            if (!Number.isNaN(num)) {
              sum += num;
              count += 1;
            }
            if (i >= winSize) {
              const dropped = vals[i - winSize];
              if (!Number.isNaN(dropped)) {
                sum -= dropped;
                count -= 1;
              }
            }
            if (count === 0) {
              computed[idx] = undefined;
            } else {
              computed[idx] = winMethod === 'movingSum' ? sum : sum / count;
            }
          }
          break;
        }
        case 'percentOfTotal': {
          const vals = new Array<number>(pLen);
          let total = 0;
          for (let i = 0; i < pLen; ++i) {
            const num = toFiniteNumber(adapter.readCell(rows[indices[i]], colKey));
            vals[i] = num;
            if (!Number.isNaN(num)) total += num;
          }
          for (let i = 0; i < pLen; ++i) {
            const idx = indices[i];
            const num = vals[i];
            computed[idx] = Number.isNaN(num) || total === 0 ? undefined : (num / total) * 100;
          }
          break;
        }
        case 'rank': {
          const numericEntries: {idx: number; val: number}[] = [];
          for (let i = 0; i < pLen; ++i) {
            const idx = indices[i];
            const num = toFiniteNumber(adapter.readCell(rows[idx], colKey));
            if (Number.isNaN(num)) {
              computed[idx] = undefined;
            } else {
              numericEntries.push({idx, val: num});
            }
          }
          numericEntries.sort((a, b) => b.val - a.val);
          for (let i = 0; i < numericEntries.length; ++i) {
            const rank =
              i > 0 && numericEntries[i].val === numericEntries[i - 1].val
                ? computed[numericEntries[i - 1].idx]
                : i + 1;
            computed[numericEntries[i].idx] = rank;
          }
          break;
        }
      }
    }

    if (adapter.format === 'matrix') {
      const existingCol = adapter.columnByName.get(outName);
      const outCols: MatrixColumnDesc[] = adapter.columns.map((col) =>
        col.desc ? {...col.desc} : {name: col.name, type: 'any'}
      );
      let targetIdx: number;
      if (existingCol && existingCol.index !== undefined) {
        targetIdx = existingCol.index;
        outCols[targetIdx] = {...outCols[targetIdx], name: outName, type: 'number'};
      } else {
        targetIdx = outCols.length;
        outCols.push({name: outName, type: 'number'});
      }
      const nextRows = new Array<unknown[]>(rowLen);
      for (let i = 0; i < rowLen; ++i) {
        const srcRow = rows[i];
        const nextRow = Array.isArray(srcRow) ? srcRow.slice() : [];
        while (nextRow.length <= targetIdx) nextRow.push(undefined);
        nextRow[targetIdx] = computed[i];
        nextRows[i] = nextRow;
      }
      this._data.output({columns: outCols, rows: nextRows});
      return;
    }

    if (adapter.format === 'array') {
      const nextRows = new Array<unknown[]>(rowLen);
      for (let i = 0; i < rowLen; ++i) {
        const srcRow = rows[i];
        const nextRow = Array.isArray(srcRow) ? srcRow.slice() : [];
        nextRow.push(computed[i]);
        nextRows[i] = nextRow;
      }
      this._data.output(nextRows);
      return;
    }

    const nextRows = new Array<Record<string, unknown>>(rowLen);
    for (let i = 0; i < rowLen; ++i) {
      const srcRow = rows[i];
      const nextRow: Record<string, unknown> = isPlainRecord(srcRow) ? {...srcRow} : {};
      nextRow[outName] = computed[i];
      nextRows[i] = nextRow;
    }
    this._data.output(nextRows);
  }
}

globalFunctions.addFactory(TableWindowFunction, {
  id: 'table:window',
  name: 'window',
  category: 'table',
  icon: '12^:win',
  priority: 1,
  recipient: 'input',
  properties: [
    {name: 'input', type: 'table', pinned: true},
    {name: 'column', type: 'string', pinned: true},
    {name: 'method', type: 'select', options: WINDOW_METHODS, default: 'delta', pinned: true},
    {name: 'outColumn', type: 'string', pinned: true},
    {name: 'windowSize', type: 'number', min: 1, step: 1, default: 3},
    {name: '#output', type: 'table', readonly: true, pinned: true},
  ],
  optional: {
    partitionBy: {name: 'partitionBy', type: 'any', types: ['array', 'string']},
  },
});
