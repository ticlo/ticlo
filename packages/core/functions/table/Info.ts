import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {openValidTable} from '../../util/Table.ts';

/** Pure function that inspects table metadata (row count, column count, names, format, and schema). */
export class TableInfoFunction extends PureFunction {
  private _clearOutputs(): void {
    this._data.output(undefined, 'rowCount');
    this._data.output(undefined, 'columnCount');
    this._data.output(undefined, 'columns');
    this._data.output(undefined, 'format');
    this._data.output(undefined, 'schema');
  }

  run(): void {
    const adapter = openValidTable(this._data.getValue('input'));
    if (!adapter) {
      this._clearOutputs();
      return;
    }

    const columns = adapter.columns.map((col) => col.name);
    const schema = adapter.columns.map((col) => (col.desc ? {...col.desc} : {name: col.name, type: 'any'}));
    this._data.output(adapter.rows.length, 'rowCount');
    this._data.output(adapter.columns.length, 'columnCount');
    this._data.output(columns, 'columns');
    this._data.output(adapter.format, 'format');
    this._data.output(schema, 'schema');
  }

  cleanup(): void {
    this._clearOutputs();
  }
}

globalFunctions.addFactory(TableInfoFunction, {
  id: 'table:info',
  name: 'info',
  category: 'table',
  icon: 'svg:table-frame  10+2:I',
  recipient: 'input',
  properties: [
    {name: 'input', type: 'table', pinned: true},
    {name: 'rowCount', type: 'number', readonly: true, pinned: true},
    {name: 'columnCount', type: 'number', readonly: true, pinned: true},
    {name: 'columns', type: 'array', readonly: true, pinned: true},
    {name: 'format', type: 'string', readonly: true},
  ],
  optional: {
    schema: {name: 'schema', type: 'array', readonly: true},
  },
});
