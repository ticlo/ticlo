import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {AGGREGATE_METHODS, aggregateArray, isAggregateMethod} from '../base/Aggregate.ts';

/** Pure function that aggregates an array into a scalar summary value. */
export class ArrayAggregateFunction extends PureFunction {
  run(): void {
    const input = this._data.getValue('input');
    if (!Array.isArray(input)) {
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
    this._data.output(aggregateArray(input, method, separator));
  }
}

globalFunctions.addFactory(ArrayAggregateFunction, {
  id: 'array:aggregate',
  name: 'aggregate',
  icon: '14^:Σ',
  priority: 1,
  recipient: 'input',
  category: 'array',
  properties: [
    {name: 'input', pinned: true, type: 'array'},
    {name: 'method', pinned: true, type: 'select', options: AGGREGATE_METHODS, default: 'sum'},
    {name: '#output', pinned: true, type: 'any', readonly: true},
  ],
  optional: {
    separator: {name: 'separator', type: 'string', default: ','},
  },
});
