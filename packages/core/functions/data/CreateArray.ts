import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {getInputsArray} from '../../block/FunctonData.ts';

/** Pure function that collects indexed group inputs into an array output. */
export class CreateArrayFunction extends PureFunction {
  run() {
    this._data.output(getInputsArray(this._data, '', 1));
  }
}

globalFunctions.addFactory(CreateArrayFunction, {
  name: 'create-array',
  icon: '-2:[ ]',
  properties: [
    {
      name: '',
      type: 'group',
      defaultLen: 1,
      properties: [{name: '', type: 'any', pinned: true}],
    },
    {name: '#output', pinned: true, type: 'array', readonly: true},
  ],
  category: 'data',
});
