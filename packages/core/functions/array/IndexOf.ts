import {PureFunction} from '../../block/BlockFunction.ts';
import {ErrorEvent} from '../../block/Event.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {ELEMENT_MATCH_MODES, INVALID_MATCH_MODE, createArrayMatcher} from '../base/Match.ts';

/** Pure function that finds the first index of a matching element within an array input. */
export class ArrayIndexOfFunction extends PureFunction {
  run(): any {
    const input = this._data.getValue('input');
    if (!Array.isArray(input)) {
      this._data.output(undefined);
      return;
    }

    const search = this._data.getValue('search');
    const start = this._data.getValue('start');
    const mode = this._data.getValue('mode');

    if (mode == null || mode === '=') {
      this._data.output(input.indexOf(search, typeof start === 'number' ? start : 0));
      return;
    }

    const matcher = createArrayMatcher(mode, search);
    if (matcher === INVALID_MATCH_MODE) {
      this._data.output(undefined);
      return;
    }
    if (matcher instanceof ErrorEvent) {
      this._data.output(undefined);
      return matcher;
    }
    if (matcher === null) {
      this._data.output(-1);
      return;
    }

    const len = input.length;
    let fromIndex = typeof start === 'number' && !Number.isNaN(start) ? Math.trunc(start) : 0;
    if (fromIndex < 0) {
      fromIndex = len + fromIndex;
      if (fromIndex < 0) {
        fromIndex = 0;
      }
    }

    for (let i = fromIndex; i < len; ++i) {
      if (matcher(input[i])) {
        this._data.output(i);
        return;
      }
    }
    this._data.output(-1);
  }
}

globalFunctions.addFactory(ArrayIndexOfFunction, {
  id: 'array:index-of',
  name: 'index-of',
  icon: '16-2:[ i ]',
  properties: [
    {name: 'input', pinned: true, type: 'array'},
    {name: 'search', pinned: true, type: 'any'},
    {name: 'mode', type: 'select', options: ELEMENT_MATCH_MODES, default: '='},
    {name: 'start', type: 'number', default: 0, step: 1},
    {name: '#output', pinned: true, type: 'number', readonly: true},
  ],
  recipient: 'input',
  category: 'array',
});
