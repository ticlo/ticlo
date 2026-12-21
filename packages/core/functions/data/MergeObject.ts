import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {getInputsArray} from '../../block/FunctonData.ts';
import {isPlainRecord, isUnsafeKey} from '../../util/Table.ts';

const MAX_MERGE_DEPTH = 64;

function mergeInto(
  target: Record<string, unknown>,
  source: Record<string, unknown>,
  deep: boolean,
  depth: number
): void {
  const keys = Object.keys(source);
  for (let i = 0; i < keys.length; ++i) {
    const key = keys[i];
    if (isUnsafeKey(key)) continue;
    const srcVal = Reflect.get(source, key);
    if (deep && depth < MAX_MERGE_DEPTH && isPlainRecord(srcVal)) {
      const existing = Object.hasOwn(target, key) ? Reflect.get(target, key) : undefined;
      if (isPlainRecord(existing)) {
        const cloned: Record<string, unknown> = {...existing};
        mergeInto(cloned, srcVal, true, depth + 1);
        target[key] = cloned;
        continue;
      }
      const cloned: Record<string, unknown> = {};
      mergeInto(cloned, srcVal, true, depth + 1);
      target[key] = cloned;
      continue;
    }
    target[key] = srcVal;
  }
}

/** Pure function that shallow- or deep-merges multiple plain objects. */
export class MergeObjectFunction extends PureFunction {
  run(): void {
    const rawInputs = getInputsArray(this._data, '', 2);
    const deep = Boolean(this._data.getValue('deep'));
    let found = false;
    const result: Record<string, unknown> = {};

    for (let i = 0; i < rawInputs.length; ++i) {
      const entry = rawInputs[i];
      if (isPlainRecord(entry)) {
        found = true;
        mergeInto(result, entry, deep, 0);
      }
    }

    this._data.output(found ? result : undefined);
  }
}

globalFunctions.addFactory(MergeObjectFunction, {
  id: 'data:merge-object',
  name: 'merge-object',
  category: 'data',
  icon: '12-1:{+}',
  priority: 1,
  recipient: '0',
  properties: [
    {name: 'deep', type: 'toggle', default: false},
    {
      name: '',
      type: 'group',
      defaultLen: 2,
      properties: [{name: '', type: 'object', pinned: true}],
    },
    {name: '#output', type: 'object', readonly: true, pinned: true},
  ],
});
