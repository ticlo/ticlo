import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {
  type MatrixColumnDesc,
  buildTableFromMatrix,
  isEmptyCellValue,
  isPlainRecord,
  isUnsafeKey,
  openValidTable,
  parseColumnNames,
} from '../../util/Table.ts';

/** Pure function that unpivots (melts) wide table columns into key-value rows while preserving format. */
export class TableUnpivotFunction extends PureFunction {
  run(): void {
    const adapter = openValidTable(this._data.getValue('input'));
    if (!adapter) {
      this._data.output(undefined);
      return;
    }

    const idCols = parseColumnNames(this._data.getValue('idColumns'));
    const explicitValCols = parseColumnNames(this._data.getValue('valueColumns'));
    const idSet = new Set(idCols);

    const rawKeyCol = this._data.getValue('keyColumn');
    const keyColName = typeof rawKeyCol === 'string' && rawKeyCol !== '' && !isUnsafeKey(rawKeyCol) ? rawKeyCol : 'key';
    const rawValCol = this._data.getValue('valueColumn');
    const valColName =
      typeof rawValCol === 'string' && rawValCol !== '' && !isUnsafeKey(rawValCol) ? rawValCol : 'value';
    const skipEmpty = Boolean(this._data.getValue('skipEmpty'));

    const rows = adapter.rows;

    if (adapter.format === 'matrix' || adapter.format === 'array') {
      const valCols =
        explicitValCols.length > 0
          ? explicitValCols.filter((name) => adapter.columnByName.has(name))
          : adapter.columns.map((col) => col.name).filter((name) => !idSet.has(name) && !isUnsafeKey(name));

      const idKeys = idCols.map((name) => adapter.colKey(name));
      const valKeys = valCols.map((name) => adapter.colKey(name));
      const outCols: MatrixColumnDesc[] = idCols.map((name) => {
        const srcDesc = adapter.columnByName.get(name)?.desc;
        return srcDesc ? {...srcDesc} : {name, type: 'any'};
      });
      outCols.push({name: keyColName, type: 'string'}, {name: valColName, type: 'any'});

      const idLen = idCols.length;
      const outRows: unknown[][] = [];

      for (let i = 0; i < rows.length; ++i) {
        const srcRow = rows[i];
        const idVals = new Array<unknown>(idLen);
        for (let j = 0; j < idLen; ++j) {
          idVals[j] = adapter.readCell(srcRow, idKeys[j]);
        }
        for (let j = 0; j < valCols.length; ++j) {
          const cell = adapter.readCell(srcRow, valKeys[j]);
          if (skipEmpty && isEmptyCellValue(cell)) continue;
          const outRow = new Array<unknown>(idLen + 2);
          for (let k = 0; k < idLen; ++k) outRow[k] = idVals[k];
          outRow[idLen] = valCols[j];
          outRow[idLen + 1] = cell;
          outRows.push(outRow);
        }
      }

      this._data.output(buildTableFromMatrix(outCols, outRows, adapter.format));
      return;
    }

    // object format: inspect each row's own keys when valueColumns is omitted so sparse keys are kept
    const outRows: Record<string, unknown>[] = [];
    for (let i = 0; i < rows.length; ++i) {
      const srcRow = rows[i];
      if (!isPlainRecord(srcRow)) continue;

      const colsToEmit =
        explicitValCols.length > 0
          ? explicitValCols
          : Object.keys(srcRow).filter((k) => !isUnsafeKey(k) && !idSet.has(k));

      for (let j = 0; j < colsToEmit.length; ++j) {
        const colName = colsToEmit[j];
        const cell = Object.hasOwn(srcRow, colName) ? Reflect.get(srcRow, colName) : undefined;
        if (skipEmpty && isEmptyCellValue(cell)) continue;
        const nextRow: Record<string, unknown> = {};
        for (let k = 0; k < idCols.length; ++k) {
          const idName = idCols[k];
          if (Object.hasOwn(srcRow, idName)) {
            nextRow[idName] = Reflect.get(srcRow, idName);
          }
        }
        nextRow[keyColName] = colName;
        nextRow[valColName] = cell;
        outRows.push(nextRow);
      }
    }

    this._data.output(outRows);
  }
}

globalFunctions.addFactory(TableUnpivotFunction, {
  id: 'table:unpivot',
  name: 'unpivot',
  category: 'table',
  icon: 'svg:table-frame  16-2:↲',
  priority: 1,
  recipient: 'input',
  properties: [
    {name: 'input', type: 'table', pinned: true},
    {name: 'idColumns', type: 'any', types: ['array', 'string'], pinned: true},
    {name: 'valueColumns', type: 'any', types: ['array', 'string']},
    {name: 'keyColumn', type: 'string', default: 'key'},
    {name: 'valueColumn', type: 'string', default: 'value'},
    {name: '#output', type: 'table', readonly: true, pinned: true},
  ],
  optional: {
    skipEmpty: {name: 'skipEmpty', type: 'toggle', default: false},
  },
});
