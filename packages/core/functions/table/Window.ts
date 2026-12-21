import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {type MatrixColumnDesc, isPlainRecord, isUnsafeKey, openValidTable, parseColumnNames} from '../../util/Table.ts';
import {TABLE_WINDOW_METHODS, computePartitionWindow, isTableWindowMethod} from '../base/Window.ts';
import {groupRowIndices} from './AggregateHelper.ts';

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
    if (!isTableWindowMethod(method)) {
      this._data.output(undefined);
      return;
    }

    const rawColumn = this._data.getValue('column');
    const column = typeof rawColumn === 'string' ? rawColumn : '';
    if (method !== 'rowNumber' && column === '') {
      this._data.output(undefined);
      return;
    }

    const rawOutCol = this._data.getValue('outColumn');
    const outName =
      typeof rawOutCol === 'string' && rawOutCol !== '' && !isUnsafeKey(rawOutCol)
        ? rawOutCol
        : method === 'rowNumber'
          ? 'rowNumber'
          : `${column}_${method}`;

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
    const getAt = (idx: number) => adapter.readCell(rows[idx], colKey);

    for (let p = 0; p < partitions.length; ++p) {
      computePartitionWindow(partitions[p], getAt, computed, method, winSize);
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
  icon: 'svg:table-frame  14:|',
  priority: 1,
  recipient: 'input',
  properties: [
    {name: 'input', type: 'table', pinned: true},
    {name: 'column', type: 'string', pinned: true},
    {name: 'method', type: 'select', options: TABLE_WINDOW_METHODS, default: 'delta', pinned: true},
    {name: 'outColumn', type: 'string', pinned: true},
    {name: 'windowSize', type: 'number', min: 1, step: 1, default: 3},
    {name: '#output', type: 'table', readonly: true, pinned: true},
  ],
  optional: {
    partitionBy: {name: 'partitionBy', type: 'any', types: ['array', 'string']},
  },
});
