import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';

/** Pure function that finds the first index of a substring within a string input. */
export class StringIndexOfFunction extends PureFunction {
  run(): void {
    const input = this._data.getValue('input');
    const search = this._data.getValue('search');
    if (typeof input === 'string' && typeof search === 'string') {
      const start = this._data.getValue('start');
      this._data.output(input.indexOf(search, typeof start === 'number' ? start : 0));
    } else {
      this._data.output(undefined);
    }
  }
}

globalFunctions.addFactory(StringIndexOfFunction, {
  id: 'string:index-of',
  name: 'index-of',
  icon: '14-1:idx',
  properties: [
    {name: 'input', pinned: true, type: 'string'},
    {name: 'search', pinned: true, type: 'string'},
    {name: 'start', type: 'number', default: 0, step: 1},
    {name: '#output', pinned: true, type: 'number', readonly: true},
  ],
  recipient: 'input',
  category: 'string',
});
