import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {FunctionDesc} from '../../block/Descriptor.ts';

const descriptor: FunctionDesc = {
  name: '',
  icon: '',
  recipient: 'input',
  category: 'string',
  properties: [
    {name: 'input', type: 'string', pinned: true},
    {name: 'search', type: 'string', pinned: true},
    {name: '#output', pinned: true, type: 'toggle', readonly: true},
  ],
};

export class StartWithFunction extends PureFunction {
  // REFACTOR(design.md): MUST read event inputs for this delivery; MUST retain prior values only as declared state.
  run(): any {
    const v0 = this._data.getValue('input');
    const v1 = this._data.getValue('search');
    if (Array.isArray(v0)) {
      if (v0.length) {
        this._data.output(Object.is(v0[0], v1));
      } else {
        this._data.output(false);
      }
    } else if (typeof v0 === 'string' && typeof v1 === 'string') {
      this._data.output(v0.startsWith(v1));
    } else {
      this._data.output(undefined);
    }
  }
}

globalFunctions.addFactory(StartWithFunction, {
  ...descriptor,
  id: 'string:start-with',
  name: 'start-with',
  icon: '15:a~',
});

export class EndWithFunction extends PureFunction {
  // REFACTOR(design.md): MUST read event inputs for this delivery; MUST retain prior values only as declared state.
  run(): any {
    const v0 = this._data.getValue('input');
    const v1 = this._data.getValue('search');
    if (Array.isArray(v0)) {
      if (v0.length) {
        this._data.output(Object.is(v0.at(-1), v1));
      } else {
        this._data.output(false);
      }
    } else if (typeof v0 === 'string' && typeof v1 === 'string') {
      this._data.output(v0.endsWith(v1));
    } else {
      this._data.output(undefined);
    }
  }
}

globalFunctions.addFactory(EndWithFunction, {
  ...descriptor,
  id: 'string:end-with',
  name: 'end-with',
  icon: '15:~a',
});

export class ContainFunction extends PureFunction {
  // REFACTOR(design.md): MUST read event inputs for this delivery; MUST retain prior values only as declared state.
  run(): any {
    const v0 = this._data.getValue('input');
    const v1 = this._data.getValue('search');

    if (Array.isArray(v0)) {
      this._data.output(v0.includes(v1));
    } else if (typeof v0 === 'string' && typeof v1 === 'string') {
      this._data.output(v0.includes(v1));
    } else {
      this._data.output(undefined);
    }
  }
}

globalFunctions.addFactory(ContainFunction, {
  ...descriptor,
  id: 'string:contain',
  name: 'contain',
  icon: '15:.a.',
});
