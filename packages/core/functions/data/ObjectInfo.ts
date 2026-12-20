import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {isPlainRecord, isUnsafeKey} from '../../util/Table.ts';

/** Pure function that inspects own keys, values, entries, and size of a plain object. */
export class ObjectInfoFunction extends PureFunction {
  private _clearOutputs(): void {
    this._data.output(undefined, 'keys');
    this._data.output(undefined, 'values');
    this._data.output(undefined, 'size');
    this._data.output(undefined, 'entries');
  }

  run(): void {
    const input = this._data.getValue('input');
    if (!isPlainRecord(input)) {
      this._clearOutputs();
      return;
    }

    const keys: string[] = [];
    const values: unknown[] = [];
    const entries: {key: string; value: unknown}[] = [];
    for (const key of Object.keys(input)) {
      if (isUnsafeKey(key)) continue;
      const value = Reflect.get(input, key);
      keys.push(key);
      values.push(value);
      entries.push({key, value});
    }

    this._data.output(keys, 'keys');
    this._data.output(values, 'values');
    this._data.output(keys.length, 'size');
    this._data.output(entries, 'entries');
  }

  cleanup(): void {
    this._clearOutputs();
  }
}

globalFunctions.addFactory(ObjectInfoFunction, {
  id: 'data:object-info',
  name: 'object-info',
  category: 'data',
  icon: 'antd:info-circle',
  recipient: 'input',
  properties: [
    {name: 'input', type: 'object', pinned: true},
    {name: 'keys', type: 'array', readonly: true, pinned: true},
    {name: 'values', type: 'array', readonly: true, pinned: true},
    {name: 'size', type: 'number', readonly: true, pinned: true},
  ],
  optional: {
    entries: {name: 'entries', type: 'array', readonly: true},
  },
});
