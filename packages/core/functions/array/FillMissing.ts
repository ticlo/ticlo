import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {FILL_MISSING_METHODS, fillMissingByIndex, isFillMethod} from '../base/FillMissing.ts';

/** Pure function that fills missing elements (`null`/`undefined`/`''`/`NaN`) in an array. */
export class ArrayFillMissingFunction extends PureFunction {
  run(): void {
    const input = this._data.getValue('input');
    if (!Array.isArray(input)) {
      this._data.output(undefined);
      return;
    }

    const rawMethod = this._data.getValue('method');
    const method = rawMethod === undefined ? 'forward' : rawMethod;
    if (!isFillMethod(method)) {
      this._data.output(undefined);
      return;
    }

    const next = input.slice();
    const fillVal = this._data.getValue('value');
    fillMissingByIndex(
      input.length,
      (i) => input[i],
      (i, val) => {
        next[i] = val;
      },
      method,
      fillVal
    );
    this._data.output(next);
  }
}

globalFunctions.addFactory(ArrayFillMissingFunction, {
  id: 'array:fill-missing',
  name: 'fill-missing',
  icon: '16-2:[+]',
  priority: 1,
  recipient: 'input',
  category: 'array',
  properties: [
    {name: 'input', pinned: true, type: 'array'},
    {name: 'method', pinned: true, type: 'select', options: FILL_MISSING_METHODS, default: 'forward'},
    {name: 'value', type: 'any'},
    {name: '#output', pinned: true, type: 'array', readonly: true},
  ],
});
