import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';

/** Pure function that flattens nested arrays up to `depth`. */
export class ArrayFlattenFunction extends PureFunction {
  run(): void {
    const input = this._data.getValue('input');
    if (!Array.isArray(input)) {
      this._data.output(undefined);
      return;
    }

    const rawDepth = this._data.getValue('depth');
    const depth =
      rawDepth === Infinity
        ? Infinity
        : typeof rawDepth === 'number' && Number.isFinite(rawDepth)
          ? Math.max(0, Math.trunc(rawDepth))
          : 1;
    this._data.output(input.flat(depth));
  }
}

globalFunctions.addFactory(ArrayFlattenFunction, {
  id: 'array:flatten',
  name: 'flatten',
  icon: '16-2:[=]',
  priority: 1,
  recipient: 'input',
  category: 'array',
  properties: [
    {name: 'input', pinned: true, type: 'array'},
    {name: 'depth', type: 'number', default: 1, min: 0, step: 1},
    {name: '#output', pinned: true, type: 'array', readonly: true},
  ],
});
