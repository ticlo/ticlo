import {globalFunctions} from '../../block/FunctionModule.ts';
import {PureFunction} from '../../block/BlockFunction.ts';

export class SliceFunction extends PureFunction {
  // REFACTOR(design.md): MUST read event inputs for this delivery; MUST retain prior values only as declared state.
  run(): any {
    const input = this._data.getValue('input');
    if (typeof input === 'string') {
      const start = this._data.getValue('start');
      const end = this._data.getValue('end');
      this._data.output(input.slice(typeof start === 'number' ? start : 0, typeof end === 'number' ? end : undefined));
    } else {
      this._data.output(undefined);
    }
  }
}

globalFunctions.addFactory(SliceFunction, {
  id: 'string:slice',
  name: 'slice',
  icon: 'svg:scissors',
  properties: [
    {name: 'input', pinned: true, type: 'string'},
    {name: 'start', pinned: true, type: 'number', default: 0},
    {name: 'end', type: 'number'},
    {name: '#output', pinned: true, type: 'string', readonly: true},
  ],
  recipient: 'input',
  category: 'string',
});

export class SubstrFunction extends PureFunction {
  // REFACTOR(design.md): MUST read event inputs for this delivery; MUST retain prior values only as declared state.
  run(): any {
    const input = this._data.getValue('input');
    if (typeof input === 'string') {
      const start = this._data.getValue('start');
      const length = this._data.getValue('length');
      this._data.output(
        input.substr(typeof start === 'number' ? start : 0, typeof length === 'number' ? length : undefined)
      );
    } else {
      this._data.output(undefined);
    }
  }
}

globalFunctions.addFactory(SubstrFunction, {
  id: 'string:substr',
  name: 'substr',
  icon: '13-1:sub',
  properties: [
    {name: 'input', pinned: true, type: 'string'},
    {name: 'start', pinned: true, type: 'number', default: 0},
    {name: 'length', type: 'number'},
    {name: '#output', pinned: true, type: 'string', readonly: true},
  ],
  recipient: 'input',
  category: 'string',
});
