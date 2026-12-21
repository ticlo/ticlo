import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {
  type MatrixColumnDesc,
  buildTableFromMatrix,
  isEmptyCellValue,
  isUnsafeKey,
  openValidTable,
  parseColumnNames,
} from '../../util/Table.ts';
import {
  AGGREGATE_METHODS,
  aggregateRows,
  groupRowIndices,
  inferredAggregateColumnType,
  isAggregateMethod,
} from './AggregateHelper.ts';

/** Pure function that pivots a long table into a wide table while preserving format. */
export class TablePivotFunction extends PureFunction {
  run(): void {
    const adapter = openValidTable(this._data.getValue('input'));
    if (!adapter) {
      this._data.output(undefined);
      return;
    }

    const rowKeyCols = parseColumnNames(this._data.getValue('rowKey'));
    const pivotColumn = this._data.getValue('pivotColumn');
    const valueColumn = this._data.getValue('valueColumn');
    if (
      rowKeyCols.length === 0 ||
      typeof pivotColumn !== 'string' ||
      pivotColumn === '' ||
      typeof valueColumn !== 'string' ||
      valueColumn === ''
    ) {
      this._data.output(undefined);
      return;
    }

    const rawMethod = this._data.getValue('method');
    const method = rawMethod === undefined ? 'first' : rawMethod;
    if (!isAggregateMethod(method)) {
      this._data.output(undefined);
      return;
    }

    const fillValue = this._data.getValue('fillValue');
    const rawSep = this._data.getValue('separator');
    const separator = typeof rawSep === 'string' ? rawSep : ',';

    const rowKeys = rowKeyCols.map((name) => adapter.colKey(name));
    const pivotKey = adapter.colKey(pivotColumn);
    const valueKey = adapter.colKey(valueColumn);
    const rows = adapter.rows;

    const groups = groupRowIndices(rows, adapter, rowKeys, false);
    const rowKeySet = new Set(rowKeyCols);
    const pivotNames: string[] = [];
    const pivotNameSet = new Set<string>();
    const groupBuckets: Map<string, unknown[]>[] = new Array(groups.length);

    for (let i = 0; i < groups.length; ++i) {
      const indices = groups[i].indices;
      const buckets = new Map<string, unknown[]>();
      groupBuckets[i] = buckets;

      for (let k = 0; k < indices.length; ++k) {
        const row = rows[indices[k]];
        const rawPivot = adapter.readCell(row, pivotKey);
        if (isEmptyCellValue(rawPivot)) continue;
        const pName = String(rawPivot);
        if (pName === '' || isUnsafeKey(pName) || rowKeySet.has(pName)) continue;

        if (!pivotNameSet.has(pName)) {
          pivotNameSet.add(pName);
          pivotNames.push(pName);
        }
        let bucket = buckets.get(pName);
        if (!bucket) {
          bucket = [];
          buckets.set(pName, bucket);
        }
        bucket.push(row);
      }
    }

    const valType = inferredAggregateColumnType(method, adapter.columnByName.get(valueColumn)?.desc?.type);
    const outCols: MatrixColumnDesc[] = rowKeyCols.map((name) => {
      const srcDesc = adapter.columnByName.get(name)?.desc;
      return srcDesc ? {...srcDesc} : {name, type: 'any'};
    });
    for (const pName of pivotNames) {
      outCols.push({name: pName, type: valType});
    }

    const rLen = rowKeyCols.length;
    const pLen = pivotNames.length;
    const outRows = new Array<unknown[]>(groups.length);

    for (let i = 0; i < groups.length; ++i) {
      const outRow = new Array<unknown>(rLen + pLen);
      const keyValues = groups[i].keyValues;
      for (let j = 0; j < rLen; ++j) {
        outRow[j] = keyValues[j];
      }
      const buckets = groupBuckets[i];
      for (let j = 0; j < pLen; ++j) {
        const bucket = buckets.get(pivotNames[j]);
        outRow[rLen + j] = bucket ? aggregateRows(bucket, adapter, valueKey, method, separator) : fillValue;
      }
      outRows[i] = outRow;
    }

    this._data.output(buildTableFromMatrix(outCols, outRows, adapter.format));
  }
}

globalFunctions.addFactory(TablePivotFunction, {
  id: 'table:pivot',
  name: 'pivot',
  category: 'table',
  icon: 'svg:table-frame  16+3:↱',
  priority: 1,
  recipient: 'input',
  properties: [
    {name: 'input', type: 'table', pinned: true},
    {name: 'rowKey', type: 'any', types: ['array', 'string'], pinned: true},
    {name: 'pivotColumn', type: 'string', pinned: true},
    {name: 'valueColumn', type: 'string', pinned: true},
    {name: 'method', type: 'select', options: AGGREGATE_METHODS, default: 'first'},
    {name: '#output', type: 'table', readonly: true, pinned: true},
  ],
  optional: {
    fillValue: {name: 'fillValue', type: 'any'},
    separator: {name: 'separator', type: 'string', default: ','},
  },
});
