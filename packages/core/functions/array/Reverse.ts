import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';

/** Pure function that returns a reversed copy of an array. */
export class ArrayReverseFunction extends PureFunction {
  run(): void {
    const input = this._data.getValue('input');
    this._data.output(Array.isArray(input) ? input.slice().reverse() : undefined);
  }
}

globalFunctions.addFactory(ArrayReverseFunction, {
  id: 'array:reverse',
  name: 'reverse',
  icon: 'svg:right-left',
  priority: 1,
  recipient: 'input',
  category: 'array',
  properties: [
    {name: 'input', pinned: true, type: 'array'},
    {name: '#output', pinned: true, type: 'array', readonly: true},
  ],
});
