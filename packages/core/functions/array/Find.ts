import {PureFunction} from '../../block/BlockFunction.ts';
import {ErrorEvent} from '../../block/Event.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {ELEMENT_MATCH_MODES, INVALID_MATCH_MODE, createArrayMatcher} from '../base/Match.ts';

/** Pure function that finds the first element of an array matching a search value and mode. */
export class ArrayFindFunction extends PureFunction {
  private _clearOutputs(): void {
    this._data.output(undefined);
    this._data.output(undefined, 'index');
    this._data.output(undefined, 'found');
  }

  run(): any {
    const input = this._data.getValue('input');
    if (!Array.isArray(input)) {
      this._clearOutputs();
      return;
    }

    const search = this._data.getValue('search');
    const mode = this._data.getValue('mode');
    const start = this._data.getValue('start');

    const len = input.length;
    let fromIndex = typeof start === 'number' && !Number.isNaN(start) ? Math.trunc(start) : 0;
    if (fromIndex < 0) {
      fromIndex = len + fromIndex;
      if (fromIndex < 0) {
        fromIndex = 0;
      }
    }

    let foundIdx = -1;
    if (mode == null || mode === '=') {
      for (let i = fromIndex; i < len; ++i) {
        if (input[i] === search) {
          foundIdx = i;
          break;
        }
      }
    } else {
      const matcher = createArrayMatcher(mode, search);
      if (matcher === INVALID_MATCH_MODE) {
        this._clearOutputs();
        return;
      }
      if (matcher instanceof ErrorEvent) {
        this._clearOutputs();
        return matcher;
      }
      if (matcher !== null) {
        for (let i = fromIndex; i < len; ++i) {
          if (matcher(input[i])) {
            foundIdx = i;
            break;
          }
        }
      }
    }

    if (foundIdx >= 0) {
      this._data.output(input[foundIdx]);
      this._data.output(foundIdx, 'index');
      this._data.output(true, 'found');
    } else {
      this._data.output(undefined);
      this._data.output(-1, 'index');
      this._data.output(false, 'found');
    }
  }

  cleanup(): void {
    this._clearOutputs();
  }
}

globalFunctions.addFactory(ArrayFindFunction, {
  id: 'array:find',
  name: 'find',
  icon: 'svg:magnifying-glass',
  priority: 1,
  recipient: 'input',
  category: 'array',
  properties: [
    {name: 'input', pinned: true, type: 'array'},
    {name: 'search', pinned: true, type: 'any'},
    {name: 'mode', pinned: true, type: 'select', options: ELEMENT_MATCH_MODES, default: '='},
    {name: '#output', pinned: true, type: 'any', readonly: true},
  ],
  optional: {
    start: {name: 'start', type: 'number', default: 0, step: 1},
    index: {name: 'index', type: 'number', readonly: true},
    found: {name: 'found', type: 'toggle', readonly: true},
  },
});
