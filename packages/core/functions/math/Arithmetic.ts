import {globalFunctions} from '../../block/FunctionModule.ts';
import {PureFunction} from '../../block/BlockFunction.ts';
import {FunctionDesc} from '../../block/Descriptor.ts';
import {getInputsArray} from '../../block/FunctonData.ts';

const descriptorN: FunctionDesc = {
  name: '',
  icon: '',
  properties: [
    {
      name: '',
      type: 'group',
      defaultLen: 2,
      properties: [{name: '', type: 'number', pinned: true}],
    },
    {name: '#output', pinned: true, type: 'number', readonly: true},
  ],
  recipient: '0',
  tags: ['math', 'math-n'],
  category: 'math',
};
const descriptor2: FunctionDesc = {
  name: '',
  icon: '',
  properties: [
    {name: '0', type: 'number', pinned: true},
    {name: '1', type: 'number', pinned: true},
    {name: '#output', pinned: true, type: 'number', readonly: true},
  ],
  recipient: '0',
  tags: ['math', 'math-2'],
  category: 'math',
};
const descriptor1: FunctionDesc = {
  name: '',
  icon: '',
  properties: [
    {name: 'input', type: 'number', pinned: true},
    {name: '#output', pinned: true, type: 'number', readonly: true},
  ],
  recipient: 'input',
  tags: ['math', 'math-1'],
  category: 'math',
};

export class AddFunction extends PureFunction {
  // REFACTOR(design.md): MUST read event inputs for this delivery; MUST retain prior values only as declared state.
  run(): any {
    let sum = 0;
    for (const val of getInputsArray(this._data)) {
      if (val == null) {
        this._data.output(undefined);
        return;
      }
      sum += Number(val);
    }
    this._data.output(sum);
  }
}

globalFunctions.addFactory(AddFunction, {
  ...descriptorN,
  name: 'add',
  icon: '23:🞥',
});

export class MultiplyFunction extends PureFunction {
  // REFACTOR(design.md): MUST read event inputs for this delivery; MUST retain prior values only as declared state.
  run(): any {
    let product = 1;
    for (const val of getInputsArray(this._data)) {
      if (val == null) {
        this._data.output(undefined);
        return;
      }
      product *= Number(val);
    }
    this._data.output(product);
  }
}

globalFunctions.addFactory(MultiplyFunction, {
  ...descriptorN,
  name: 'multiply',
  icon: '23:×',
});

export class SubtractFunction extends PureFunction {
  // REFACTOR(design.md): MUST read event inputs for this delivery; MUST retain prior values only as declared state.
  run(): any {
    const v0 = this._data.getValue('0');
    const v1 = this._data.getValue('1');
    if (v0 == null || v1 == null) {
      this._data.output(undefined);
    } else {
      this._data.output(Number(v0) - Number(v1));
    }
  }
}

globalFunctions.addFactory(SubtractFunction, {
  ...descriptor2,
  name: 'subtract',
  icon: ':−',
});

export class DivideFunction extends PureFunction {
  // REFACTOR(design.md): MUST read event inputs for this delivery; MUST retain prior values only as declared state.
  run(): any {
    const v0 = this._data.getValue('0');
    const v1 = this._data.getValue('1');
    if (v0 == null || v1 == null) {
      this._data.output(undefined);
    } else {
      this._data.output(Number(v0) / Number(v1));
    }
  }
}

globalFunctions.addFactory(DivideFunction, {
  ...descriptor2,
  name: 'divide',
  icon: '23:÷',
});

export class ModuloFunction extends PureFunction {
  // REFACTOR(design.md): MUST read event inputs for this delivery; MUST retain prior values only as declared state.
  run(): any {
    const v0 = this._data.getValue('0');
    const v1 = this._data.getValue('1');
    if (v0 == null || v1 == null) {
      this._data.output(undefined);
    } else {
      this._data.output(Number(v0) % Number(v1));
    }
  }
}

globalFunctions.addFactory(ModuloFunction, {
  ...descriptor2,
  name: 'modulo',
  icon: ':%',
});

export class PowerFunction extends PureFunction {
  // REFACTOR(design.md): MUST read event inputs for this delivery; MUST retain prior values only as declared state.
  run(): any {
    const v0 = this._data.getValue('0');
    const v1 = this._data.getValue('1');
    if (v0 == null || v1 == null) {
      this._data.output(undefined);
    } else {
      this._data.output(Number(v0) ** Number(v1));
    }
  }
}

globalFunctions.addFactory(PowerFunction, {
  ...descriptor2,
  name: 'power',
  icon: '-2:x  r12:^',
});

export class RoundFunction extends PureFunction {
  // REFACTOR(design.md): MUST read event inputs for this delivery; MUST retain prior values only as declared state.
  run(): any {
    const input = this._data.getValue('input');
    this._data.output(input == null ? undefined : Math.round(Number(input)));
  }
}

globalFunctions.addFactory(RoundFunction, {
  ...descriptor1,
  name: 'round',
  icon: ':~',
});

export class FloorFunction extends PureFunction {
  // REFACTOR(design.md): MUST read event inputs for this delivery; MUST retain prior values only as declared state.
  run(): any {
    const input = this._data.getValue('input');
    this._data.output(input == null ? undefined : Math.floor(Number(input)));
  }
}

globalFunctions.addFactory(FloorFunction, {
  ...descriptor1,
  name: 'floor',
  icon: '15:⌊x⌋',
});

export class CeilFunction extends PureFunction {
  // REFACTOR(design.md): MUST read event inputs for this delivery; MUST retain prior values only as declared state.
  run(): any {
    const input = this._data.getValue('input');
    this._data.output(input == null ? undefined : Math.ceil(Number(input)));
  }
}

globalFunctions.addFactory(CeilFunction, {
  ...descriptor1,
  name: 'ceil',
  icon: '15-2:⌈x⌉',
});

export class AbsFunction extends PureFunction {
  // REFACTOR(design.md): MUST read event inputs for this delivery; MUST retain prior values only as declared state.
  run(): any {
    const input = this._data.getValue('input');
    this._data.output(input == null ? undefined : Math.abs(Number(input)));
  }
}

globalFunctions.addFactory(AbsFunction, {
  ...descriptor1,
  name: 'abs',
  icon: '14-1:|x|',
});

export class ClampFunction extends PureFunction {
  // REFACTOR(design.md): MUST read event inputs for this delivery; MUST retain prior values only as declared state.
  run(): any {
    const input = this._data.getValue('input');
    const min = this._data.getValue('min');
    const max = this._data.getValue('max');
    if (input == null || min == null || max == null) {
      this._data.output(undefined);
    } else {
      this._data.output(Math.min(Math.max(Number(input), Number(min)), Number(max)));
    }
  }
}

globalFunctions.addFactory(ClampFunction, {
  name: 'clamp',
  icon: '-2:[x]',
  properties: [
    {name: 'input', type: 'number', pinned: true},
    {name: 'min', type: 'number', pinned: true},
    {name: 'max', type: 'number', pinned: true},
    {name: '#output', pinned: true, type: 'number', readonly: true},
  ],
  recipient: 'input',
  tags: ['math'],
  category: 'math',
});

export class MinFunction extends PureFunction {
  // REFACTOR(design.md): MUST read event inputs for this delivery; MUST retain prior values only as declared state.
  run(): any {
    let result = Infinity;
    let hasValue = false;
    for (const val of getInputsArray(this._data)) {
      if (val == null) {
        this._data.output(undefined);
        return;
      }
      result = Math.min(result, Number(val));
      hasValue = true;
    }
    this._data.output(hasValue ? result : undefined);
  }
}

globalFunctions.addFactory(MinFunction, {
  ...descriptorN,
  name: 'min',
  icon: '11-1:min',
});

export class MaxFunction extends PureFunction {
  // REFACTOR(design.md): MUST read event inputs for this delivery; MUST retain prior values only as declared state.
  run(): any {
    let result = -Infinity;
    let hasValue = false;
    for (const val of getInputsArray(this._data)) {
      if (val == null) {
        this._data.output(undefined);
        return;
      }
      result = Math.max(result, Number(val));
      hasValue = true;
    }
    this._data.output(hasValue ? result : undefined);
  }
}

globalFunctions.addFactory(MaxFunction, {
  ...descriptorN,
  name: 'max',
  icon: '11-1:max',
});
