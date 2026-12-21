import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';

/** Pure function that linearly maps a number from `[inMin, inMax]` to `[outMin, outMax]`. */
export class MathScaleFunction extends PureFunction {
  run(): void {
    const input = this._data.getValue('input');
    const rawInMin = this._data.getValue('inMin');
    const rawInMax = this._data.getValue('inMax');
    const rawOutMin = this._data.getValue('outMin');
    const rawOutMax = this._data.getValue('outMax');

    const inMin = rawInMin === undefined ? 0 : rawInMin;
    const inMax = rawInMax === undefined ? 100 : rawInMax;
    const outMin = rawOutMin === undefined ? 0 : rawOutMin;
    const outMax = rawOutMax === undefined ? 1 : rawOutMax;

    if (
      typeof input !== 'number' ||
      !Number.isFinite(input) ||
      typeof inMin !== 'number' ||
      !Number.isFinite(inMin) ||
      typeof inMax !== 'number' ||
      !Number.isFinite(inMax) ||
      typeof outMin !== 'number' ||
      !Number.isFinite(outMin) ||
      typeof outMax !== 'number' ||
      !Number.isFinite(outMax) ||
      inMax === inMin
    ) {
      this._data.output(undefined);
      return;
    }

    let t = (input - inMin) / (inMax - inMin);
    if (this._data.getValue('clamp')) {
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
    }
    this._data.output(outMin + t * (outMax - outMin));
  }
}

globalFunctions.addFactory(MathScaleFunction, {
  id: 'math:scale',
  name: 'scale',
  category: 'math',
  icon: '11-1:map',
  recipient: 'input',
  properties: [
    {name: 'input', type: 'number', pinned: true},
    {name: 'inMin', type: 'number', default: 0, pinned: true},
    {name: 'inMax', type: 'number', default: 100, pinned: true},
    {name: 'outMin', type: 'number', default: 0, pinned: true},
    {name: 'outMax', type: 'number', default: 1, pinned: true},
    {name: 'clamp', type: 'toggle', default: false},
    {name: '#output', type: 'number', readonly: true, pinned: true},
  ],
});
