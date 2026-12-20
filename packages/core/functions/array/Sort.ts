import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {SORT_MODES, SORT_ORDERS, type SortMode, compareValues} from '../base/CompareValue.ts';

/** Pure function that stably sorts elements of an array. */
export class ArraySortFunction extends PureFunction {
  run(): void {
    const input = this._data.getValue('input');
    if (!Array.isArray(input)) {
      this._data.output(undefined);
      return;
    }

    const dir: 1 | -1 = this._data.getValue('order') === 'desc' ? -1 : 1;
    const rawMode = this._data.getValue('mode');
    const mode: SortMode = rawMode === 'number' || rawMode === 'string' || rawMode === 'natural' ? rawMode : 'auto';

    const next = input.slice();
    next.sort((a, b) => compareValues(a, b, mode, dir));
    this._data.output(next);
  }
}

globalFunctions.addFactory(ArraySortFunction, {
  id: 'array:sort',
  name: 'sort',
  icon: 'svg:arrow-down-a-z',
  priority: 1,
  recipient: 'input',
  category: 'array',
  properties: [
    {name: 'input', pinned: true, type: 'array'},
    {name: 'order', pinned: true, type: 'select', options: SORT_ORDERS, default: 'asc'},
    {name: 'mode', type: 'select', options: SORT_MODES, default: 'auto'},
    {name: '#output', pinned: true, type: 'array', readonly: true},
  ],
});
