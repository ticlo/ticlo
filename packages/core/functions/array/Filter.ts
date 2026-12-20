import {PureFunction} from '../../block/BlockFunction.ts';
import {ErrorEvent} from '../../block/Event.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {ELEMENT_MATCH_MODES, INVALID_MATCH_MODE, createArrayMatcher} from '../base/Match.ts';

/** Pure function that filters elements of an array matching a search value and mode. */
export class ArrayFilterFunction extends PureFunction {
  run(): any {
    const input = this._data.getValue('input');
    if (!Array.isArray(input)) {
      this._data.output(undefined);
      return;
    }

    const search = this._data.getValue('search');
    const mode = this._data.getValue('mode');
    const negate = Boolean(this._data.getValue('negate'));

    if (mode == null || mode === '=') {
      const result: unknown[] = [];
      for (let i = 0; i < input.length; ++i) {
        const item = input[i];
        const matched = item === search;
        if (negate ? !matched : matched) {
          result.push(item);
        }
      }
      this._data.output(result);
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
      this._data.output(negate ? input.slice() : []);
      return;
    }

    const result: unknown[] = [];
    for (let i = 0; i < input.length; ++i) {
      const item = input[i];
      const matched = matcher(item);
      if (negate ? !matched : matched) {
        result.push(item);
      }
    }
    this._data.output(result);
  }
}

globalFunctions.addFactory(ArrayFilterFunction, {
  id: 'array:filter',
  name: 'filter',
  icon: 'antd:filter',
  properties: [
    {name: 'input', pinned: true, type: 'array'},
    {name: 'search', pinned: true, type: 'any'},
    {name: 'mode', pinned: true, type: 'select', options: ELEMENT_MATCH_MODES, default: '='},
    {name: '#output', pinned: true, type: 'array', readonly: true},
  ],
  optional: {
    negate: {name: 'negate', type: 'toggle', default: false},
  },
  recipient: 'input',
  category: 'array',
});
