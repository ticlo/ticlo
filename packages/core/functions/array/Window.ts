import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {ARRAY_WINDOW_METHODS, computePartitionWindow, isArrayWindowMethod} from '../base/Window.ts';

/** Pure function that computes window/running analytics across an array. */
export class ArrayWindowFunction extends PureFunction {
  run(): void {
    const input = this._data.getValue('input');
    if (!Array.isArray(input)) {
      this._data.output(undefined);
      return;
    }

    const rawMethod = this._data.getValue('method');
    const method = rawMethod === undefined ? 'delta' : rawMethod;
    if (!isArrayWindowMethod(method)) {
      this._data.output(undefined);
      return;
    }

    const rawWinSize = this._data.getValue('windowSize');
    const winSize =
      typeof rawWinSize === 'number' && Number.isFinite(rawWinSize) && rawWinSize >= 1 ? Math.trunc(rawWinSize) : 3;

    const len = input.length;
    const indices = Array.from({length: len}, (_, i) => i);
    const out = new Array<unknown>(len);
    computePartitionWindow(indices, (i) => input[i], out, method, winSize);
    this._data.output(out);
  }
}

globalFunctions.addFactory(ArrayWindowFunction, {
  id: 'array:window',
  name: 'window',
  icon: '12^:win',
  priority: 1,
  recipient: 'input',
  category: 'array',
  properties: [
    {name: 'input', pinned: true, type: 'array'},
    {name: 'method', pinned: true, type: 'select', options: ARRAY_WINDOW_METHODS, default: 'delta'},
    {name: 'windowSize', type: 'number', min: 1, step: 1, default: 3},
    {name: '#output', pinned: true, type: 'array', readonly: true},
  ],
});
