import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';

/** Pure function that finds the first index of an element within an array input. */
export class ArrayIndexOfFunction extends PureFunction {
  run(): void {
    const input = this._data.getValue('input');
    if (Array.isArray(input)) {
      const search = this._data.getValue('search');
      const start = this._data.getValue('start');
      this._data.output(input.indexOf(search, typeof start === 'number' ? start : 0));
    } else {
      this._data.output(undefined);
    }
  }
}

globalFunctions.addFactory(ArrayIndexOfFunction, {
  id: 'array:index-of',
  name: 'index-of',
  icon: '14^:[i]',
  properties: [
    {name: 'input', pinned: true, type: 'array'},
    {name: 'search', pinned: true, type: 'any'},
    {name: 'start', type: 'number', default: 0, step: 1},
    {name: '#output', pinned: true, type: 'number', readonly: true},
  ],
  recipient: 'input',
  category: 'array',
});
