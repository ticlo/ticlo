import {globalFunctions} from '../../block/FunctionModule.ts';
import {PureFunction} from '../../block/BlockFunction.ts';
import {getInputsArray} from '../../block/FunctonData.ts';

export class AndFunction extends PureFunction {
  // REFACTOR(design.md): MUST read event inputs for this delivery; MUST retain prior values only as declared state.
  run(): any {
    for (const val of getInputsArray(this._data)) {
      if (!val) {
        this._data.output(false);
        return;
      }
    }
    this._data.output(true);
  }
}

globalFunctions.addFactory(AndFunction, {
  name: 'and',
  icon: '12-1:and',
  properties: [
    {
      name: '',
      type: 'group',
      defaultLen: 2,
      properties: [{name: '', type: 'any', pinned: true}],
    },
    {name: '#output', pinned: true, type: 'toggle', readonly: true},
  ],
  recipient: '0',
  category: 'math',
});

export class OrFunction extends PureFunction {
  // REFACTOR(design.md): MUST read event inputs for this delivery; MUST retain prior values only as declared state.
  run(): any {
    for (const val of getInputsArray(this._data)) {
      if (val) {
        this._data.output(val);
        return;
      }
    }
    this._data.output(undefined);
  }
}

globalFunctions.addFactory(OrFunction, {
  name: 'or',
  icon: '15-2:or',
  properties: [
    {
      name: '',
      type: 'group',
      defaultLen: 2,
      properties: [{name: '', type: 'any', pinned: true}],
    },
    {name: '#output', pinned: true, type: 'any', readonly: true},
  ],
  recipient: '0',
  category: 'math',
});

export class XorFunction extends PureFunction {
  // REFACTOR(design.md): MUST read event inputs for this delivery; MUST retain prior values only as declared state.
  run(): any {
    let count = 0;
    for (const val of getInputsArray(this._data)) {
      if (val) {
        ++count;
      }
    }
    // return true when odd number of inputs is true
    this._data.output((count & 1) === 1);
  }
}

globalFunctions.addFactory(XorFunction, {
  name: 'xor',
  icon: '13-1:xor',
  properties: [
    {
      name: '',
      type: 'group',
      defaultLen: 2,
      properties: [{name: '', type: 'any', pinned: true}],
    },
    {name: '#output', pinned: true, type: 'toggle', readonly: true},
  ],
  recipient: '0',
  category: 'math',
});

export class NotFunction extends PureFunction {
  // REFACTOR(design.md): MUST read event inputs for this delivery; MUST retain prior values only as declared state.
  run(): any {
    const v0 = this._data.getValue('input');
    this._data.output(!v0);
  }
}

globalFunctions.addFactory(NotFunction, {
  name: 'not',
  icon: ':!',
  properties: [
    {name: 'input', type: 'toggle', pinned: true},
    {name: '#output', pinned: true, type: 'toggle', readonly: true},
  ],
  recipient: 'input',
  category: 'math',
});
