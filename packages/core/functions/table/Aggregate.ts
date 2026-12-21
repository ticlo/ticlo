import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {openValidTable} from '../../util/Table.ts';
import {AGGREGATE_METHODS, aggregateRows, isAggregateMethod} from './AggregateHelper.ts';

/** Pure function that aggregates a single table column into a scalar value. */
export class TableAggregateFunction extends PureFunction {
  run(): void {
    const adapter = openValidTable(this._data.getValue('input'));
    const column = this._data.getValue('column');
    if (!adapter || typeof column !== 'string' || column === '') {
      this._data.output(undefined);
      return;
    }

    const rawMethod = this._data.getValue('method');
    const method = rawMethod === undefined ? 'sum' : rawMethod;
    if (!isAggregateMethod(method)) {
      this._data.output(undefined);
      return;
    }

    const rawSep = this._data.getValue('separator');
    const separator = typeof rawSep === 'string' ? rawSep : ',';
    const key = adapter.colKey(column);
    this._data.output(aggregateRows(adapter.rows, adapter, key, method, separator));
  }
}

globalFunctions.addFactory(TableAggregateFunction, {
  id: 'table:aggregate',
  name: 'aggregate',
  category: 'table',
  icon: 'svg:table-frame  11+1:🞥',
  priority: 1,
  recipient: 'input',
  properties: [
    {name: 'input', type: 'table', pinned: true},
    {name: 'column', type: 'string', pinned: true},
    {name: 'method', type: 'select', options: AGGREGATE_METHODS, default: 'sum', pinned: true},
    {name: '#output', type: 'any', readonly: true, pinned: true},
  ],
  optional: {
    separator: {name: 'separator', type: 'string', default: ','},
  },
});
