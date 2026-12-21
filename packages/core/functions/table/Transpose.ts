import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {
  type MatrixColumnDesc,
  type TableKey,
  buildTableFromMatrix,
  isUnsafeKey,
  openValidTable,
  parseColumnNames,
} from '../../util/Table.ts';

/** Pure function that transposes table rows and columns while preserving table format. */
export class TableTransposeFunction extends PureFunction {
  run(): void {
    const adapter = openValidTable(this._data.getValue('input'));
    if (!adapter) {
      this._data.output(undefined);
      return;
    }

    const ignoreSet = new Set(parseColumnNames(this._data.getValue('ignoreColumns')));
    const rawHeaderCol = this._data.getValue('headerColumn');
    let headerColKey: TableKey | undefined;
    if (typeof rawHeaderCol === 'string' && rawHeaderCol !== '' && adapter.columnByName.has(rawHeaderCol)) {
      headerColKey = adapter.colKey(rawHeaderCol);
      ignoreSet.add(rawHeaderCol);
    }

    const includeHeaders = this._data.getValue('includeHeaders') !== false;
    const rawHeaderName = this._data.getValue('headerName');
    const hdrColName =
      typeof rawHeaderName === 'string' && rawHeaderName !== '' && !isUnsafeKey(rawHeaderName)
        ? rawHeaderName
        : 'column';
    const rawPrefix = this._data.getValue('headerPrefix');
    const prefix = typeof rawPrefix === 'string' ? rawPrefix : 'col';

    const rows = adapter.rows;
    const outCols: MatrixColumnDesc[] = [];
    const usedNames = new Set<string>();

    if (includeHeaders) {
      usedNames.add(hdrColName);
      outCols.push({name: hdrColName, type: 'string'});
    }

    for (let i = 0; i < rows.length; ++i) {
      let baseName = `${prefix}${i}`;
      if (headerColKey !== undefined) {
        const raw = adapter.readCell(rows[i], headerColKey);
        if (raw !== null && raw !== undefined) {
          const str = String(raw);
          if (str !== '' && !isUnsafeKey(str)) {
            baseName = str;
          }
        }
      }
      let colName = baseName;
      if (usedNames.has(colName)) {
        let seq = 1;
        while (usedNames.has(`${baseName}_${seq}`)) {
          seq += 1;
        }
        colName = `${baseName}_${seq}`;
      }
      usedNames.add(colName);
      outCols.push({name: colName, type: 'any'});
    }

    const outRows: unknown[][] = [];
    for (const col of adapter.columns) {
      if (ignoreSet.has(col.name)) continue;
      const srcKey = adapter.colKey(col.name);
      const nextRow = new Array<unknown>(outCols.length);
      let offset = 0;
      if (includeHeaders) {
        nextRow[0] = col.name;
        offset = 1;
      }
      for (let i = 0; i < rows.length; ++i) {
        nextRow[offset + i] = adapter.readCell(rows[i], srcKey);
      }
      outRows.push(nextRow);
    }

    this._data.output(buildTableFromMatrix(outCols, outRows, adapter.format));
  }
}

globalFunctions.addFactory(TableTransposeFunction, {
  id: 'table:transpose',
  name: 'transpose',
  category: 'table',
  icon: 'svg:table-frame  12+3:T',
  priority: 1,
  recipient: 'input',
  properties: [
    {name: 'input', type: 'table', pinned: true},
    {name: 'headerColumn', type: 'string'},
    {name: 'includeHeaders', type: 'toggle', default: true},
    {name: '#output', type: 'table', readonly: true, pinned: true},
  ],
  optional: {
    headerName: {name: 'headerName', type: 'string', default: 'column'},
    headerPrefix: {name: 'headerPrefix', type: 'string', default: 'col'},
    ignoreColumns: {name: 'ignoreColumns', type: 'any', types: ['array', 'string']},
  },
});
