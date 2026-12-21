import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {isPlainRecord, isUnsafeKey, parseColumnNames} from '../../util/Table.ts';

const SELECT_KEY_MODES = ['include', 'exclude'] as const;

/** Pure function that selects or excludes own keys of a plain object. */
export class SelectKeysFunction extends PureFunction {
  run(): void {
    const input = this._data.getValue('input');
    if (!isPlainRecord(input)) {
      this._data.output(undefined);
      return;
    }

    const selected = parseColumnNames(this._data.getValue('keys'));
    const exclude = this._data.getValue('mode') === 'exclude';
    const result: Record<string, unknown> = {};

    if (exclude) {
      const excludeSet = new Set(selected);
      for (const key of Object.keys(input)) {
        if (!isUnsafeKey(key) && !excludeSet.has(key)) {
          result[key] = Reflect.get(input, key);
        }
      }
    } else {
      for (let i = 0; i < selected.length; ++i) {
        const key = selected[i];
        if (Object.hasOwn(input, key)) {
          result[key] = Reflect.get(input, key);
        }
      }
    }

    this._data.output(result);
  }
}

globalFunctions.addFactory(SelectKeysFunction, {
  id: 'data:select-keys',
  name: 'select-keys',
  category: 'data',
  icon: 'svg:list-check',
  priority: 1,
  recipient: 'input',
  properties: [
    {name: 'input', type: 'object', pinned: true},
    {name: 'keys', type: 'any', types: ['array', 'string'], pinned: true},
    {name: 'mode', type: 'select', options: SELECT_KEY_MODES, default: 'include'},
    {name: '#output', type: 'object', readonly: true, pinned: true},
  ],
});
