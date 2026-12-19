import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {getInputsArray} from '../../block/FunctonData.ts';

/** Pure function that concatenates multiple arrays into one new array. */
export class ArrayConcatFunction extends PureFunction {
  run(): void {
    const rawInputs = getInputsArray(this._data, '', 2);
    let foundArray = false;
    const result: unknown[] = [];

    for (let i = 0; i < rawInputs.length; ++i) {
      const entry = rawInputs[i];
      if (Array.isArray(entry)) {
        foundArray = true;
        for (let j = 0; j < entry.length; ++j) {
          result.push(entry[j]);
        }
      }
    }

    this._data.output(foundArray ? result : undefined);
  }
}

globalFunctions.addFactory(ArrayConcatFunction, {
  id: 'array:concat',
  name: 'concat',
  icon: '14^:++',
  priority: 1,
  recipient: '0',
  category: 'array',
  properties: [
    {
      name: '',
      type: 'group',
      defaultLen: 2,
      properties: [{name: '', type: 'array', pinned: true}],
    },
    {name: '#output', pinned: true, type: 'array', readonly: true},
  ],
});
