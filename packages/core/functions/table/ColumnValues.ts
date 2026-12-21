import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {isEmptyCellValue, openValidTable} from '../../util/Table.ts';

/** Pure function that extracts a single column from a table as an array. */
export class TableColumnValuesFunction extends PureFunction {
  run(): void {
    const adapter = openValidTable(this._data.getValue('input'));
    const column = this._data.getValue('column');
    if (!adapter || typeof column !== 'string' || column === '') {
      this._data.output(undefined);
      return;
    }

    const key = adapter.colKey(column);
    if (key === undefined) {
      this._data.output([]);
      return;
    }

    const unique = Boolean(this._data.getValue('unique'));
    const skipEmpty = Boolean(this._data.getValue('skipEmpty'));
    const seen = unique ? new Set<unknown>() : undefined;
    const rows = adapter.rows;
    const result: unknown[] = [];

    for (let i = 0; i < rows.length; ++i) {
      const value = adapter.readCell(rows[i], key);
      if (skipEmpty && isEmptyCellValue(value)) continue;
      if (seen) {
        if (seen.has(value)) continue;
        seen.add(value);
      }
      result.push(value);
    }

    this._data.output(result);
  }
}

globalFunctions.addFactory(TableColumnValuesFunction, {
  id: 'table:column-values',
  name: 'column-values',
  category: 'table',
  icon: 'svg:table-frame  11:c',
  priority: 1,
  recipient: 'input',
  properties: [
    {name: 'input', type: 'table', pinned: true},
    {name: 'column', type: 'string', pinned: true},
    {name: 'unique', type: 'toggle', default: false},
    {name: 'skipEmpty', type: 'toggle', default: false},
    {name: '#output', type: 'array', readonly: true, pinned: true},
  ],
});
