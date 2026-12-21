import {PureFunction} from '../../block/BlockFunction.ts';
import {ErrorEvent} from '../../block/Event.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {openValidTable} from '../../util/Table.ts';
import {ELEMENT_MATCH_MODES, INVALID_MATCH_MODE, createArrayMatcher} from '../base/Match.ts';

/** Pure function that looks up the first matching row or cell value in a table. */
export class TableLookupFunction extends PureFunction {
  private _clearOutputs(): void {
    this._data.output(undefined);
    this._data.output(undefined, 'row');
    this._data.output(undefined, 'rowIndex');
    this._data.output(undefined, 'found');
  }

  run(): any {
    const adapter = openValidTable(this._data.getValue('input'));
    if (!adapter) {
      this._clearOutputs();
      return;
    }

    const column = this._data.getValue('column');
    const rawIndex = this._data.getValue('index');
    const rows = adapter.rows;
    let foundIdx = -1;

    if (typeof column === 'string' && column !== '') {
      const key = adapter.colKey(column);
      const value = this._data.getValue('value');
      const mode = this._data.getValue('mode');

      if (mode == null || mode === '=') {
        if (key !== undefined) {
          for (let i = 0; i < rows.length; ++i) {
            if (adapter.readCell(rows[i], key) === value) {
              foundIdx = i;
              break;
            }
          }
        }
      } else {
        const matcher = createArrayMatcher(mode, value);
        if (matcher === INVALID_MATCH_MODE) {
          this._clearOutputs();
          return;
        }
        if (matcher instanceof ErrorEvent) {
          this._clearOutputs();
          return matcher;
        }
        if (matcher !== null && key !== undefined) {
          for (let i = 0; i < rows.length; ++i) {
            if (matcher(adapter.readCell(rows[i], key))) {
              foundIdx = i;
              break;
            }
          }
        }
      }
    } else if (typeof rawIndex === 'number' && Number.isFinite(rawIndex)) {
      let idx = Math.trunc(rawIndex);
      if (idx < 0) idx = rows.length + idx;
      if (idx >= 0 && idx < rows.length) {
        foundIdx = idx;
      }
    } else {
      this._data.output(undefined);
      this._data.output(undefined, 'row');
      this._data.output(-1, 'rowIndex');
      this._data.output(false, 'found');
      return;
    }

    if (foundIdx >= 0) {
      const matchedRow = rows[foundIdx];
      const rowObj = adapter.toRowObject(matchedRow);
      const returnColumn = this._data.getValue('returnColumn');
      const outVal =
        typeof returnColumn === 'string' && returnColumn !== '' ? adapter.readByName(matchedRow, returnColumn) : rowObj;
      this._data.output(outVal);
      this._data.output(rowObj, 'row');
      this._data.output(foundIdx, 'rowIndex');
      this._data.output(true, 'found');
    } else {
      this._data.output(undefined);
      this._data.output(undefined, 'row');
      this._data.output(-1, 'rowIndex');
      this._data.output(false, 'found');
    }
  }

  cleanup(): void {
    this._clearOutputs();
  }
}

globalFunctions.addFactory(TableLookupFunction, {
  id: 'table:lookup',
  name: 'lookup',
  category: 'table',
  icon: 'svg:table-frame  10+2:?',
  priority: 1,
  recipient: 'input',
  properties: [
    {name: 'input', type: 'table', pinned: true},
    {name: 'column', type: 'string', pinned: true},
    {name: 'value', type: 'any', pinned: true},
    {name: 'returnColumn', type: 'string'},
    {name: '#output', type: 'any', readonly: true, pinned: true},
  ],
  optional: {
    mode: {name: 'mode', type: 'select', options: ELEMENT_MATCH_MODES, default: '='},
    index: {name: 'index', type: 'number', step: 1},
    row: {name: 'row', type: 'object', readonly: true},
    rowIndex: {name: 'rowIndex', type: 'number', readonly: true},
    found: {name: 'found', type: 'toggle', readonly: true},
  },
});
