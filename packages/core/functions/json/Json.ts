import {PureFunction} from '../../block/BlockFunction.ts';
import {ErrorEvent} from '../../block/Event.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';

/** Pure function that serializes a value to a JSON string. */
export class JsonStringifyFunction extends PureFunction {
  run(): any {
    const input = this._data.getValue('input');
    if (input === undefined) {
      this._data.output(undefined);
      return;
    }
    const indent = this._data.getValue('indent');
    const space = typeof indent === 'number' && indent > 0 ? indent : undefined;
    try {
      this._data.output(JSON.stringify(input, null, space));
    } catch {
      this._data.output(undefined);
      return new ErrorEvent('invalidJson');
    }
  }
}

globalFunctions.addFactory(JsonStringifyFunction, {
  id: 'json:stringify',
  name: 'stringify',
  icon: '14^:{s}',
  properties: [
    {name: 'input', pinned: true, type: 'any'},
    {name: 'indent', type: 'number', min: 0, max: 10, step: 1, default: 0},
    {name: '#output', pinned: true, type: 'string', readonly: true},
  ],
  recipient: 'input',
  category: 'json',
});

/** Pure function that parses a JSON string into a value. */
export class JsonParseFunction extends PureFunction {
  run(): any {
    const input = this._data.getValue('input');
    if (typeof input === 'string') {
      try {
        this._data.output(JSON.parse(input));
      } catch {
        this._data.output(undefined);
        return new ErrorEvent('invalidJson');
      }
    } else {
      this._data.output(undefined);
    }
  }
}

globalFunctions.addFactory(JsonParseFunction, {
  id: 'json:parse',
  name: 'parse',
  icon: '14^:{p}',
  properties: [
    {name: 'input', pinned: true, type: 'string'},
    {name: '#output', pinned: true, type: 'any', readonly: true},
  ],
  recipient: 'input',
  category: 'json',
});
