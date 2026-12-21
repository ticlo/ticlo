import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {canonicalObjectKey} from '../base/CompareValue.ts';

const DISTINCT_KEEP_MODES = ['first', 'last'] as const;

/** Pure function that removes duplicate elements from an array, distinguishing types and deep objects. */
export class ArrayDistinctFunction extends PureFunction {
  run(): void {
    const input = this._data.getValue('input');
    if (!Array.isArray(input)) {
      this._data.output(undefined);
      return;
    }

    const keepLast = this._data.getValue('keep') === 'last';
    const seenPrimitives = new Set<unknown>();
    const seenObjects = new Set<string>();
    const result: unknown[] = [];

    const start = keepLast ? input.length - 1 : 0;
    const end = keepLast ? -1 : input.length;
    const step = keepLast ? -1 : 1;

    for (let i = start; i !== end; i += step) {
      const item = input[i];
      if (item !== null && typeof item === 'object') {
        const key = canonicalObjectKey(item, new WeakSet<object>());
        if (seenObjects.has(key)) continue;
        seenObjects.add(key);
      } else {
        if (seenPrimitives.has(item)) continue;
        seenPrimitives.add(item);
      }
      result.push(item);
    }

    if (keepLast) {
      result.reverse();
    }
    this._data.output(result);
  }
}

globalFunctions.addFactory(ArrayDistinctFunction, {
  id: 'array:distinct',
  name: 'distinct',
  icon: '12-1:uniq',
  priority: 1,
  recipient: 'input',
  category: 'array',
  properties: [
    {name: 'input', pinned: true, type: 'array'},
    {name: 'keep', type: 'select', options: DISTINCT_KEEP_MODES, default: 'first'},
    {name: '#output', pinned: true, type: 'array', readonly: true},
  ],
});
