import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {isPlainRecord, isUnsafeKey, openValidTable, parseColumnNames} from '../../util/Table.ts';
import {FILL_MISSING_METHODS, fillMissingByIndex, isFillMethod} from '../base/FillMissing.ts';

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
    if (!isFillMethod(method)) {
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

    for (const colName of targetCols) {
      const key = adapter.colKey(colName);
      if (key === undefined) continue;

      fillMissingByIndex(
        rowLen,
        (i) => adapter.readCell(rows[i], key),
        (i, nextVal) => {
          if (!cloned[i]) {
            nextRows[i] = adapter.cloneRow(nextRows[i]);
            cloned[i] = 1;
          }
          nextRows[i] = adapter.setCell(nextRows[i], colName, nextVal);
        },
        method,
        fillVal
      );
    }

    this._data.output(adapter.wrap(nextRows));
  }
}

globalFunctions.addFactory(TableFillMissingFunction, {
  id: 'table:fill-missing',
  name: 'fill-missing',
  category: 'table',
  icon: 'svg:table-frame  13-2:...',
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
