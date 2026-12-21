import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {isPlainRecord, isUnsafeKey} from '../../util/Table.ts';

function parsePathSegments(rawPath: unknown): (string | number)[] | null {
  if (typeof rawPath === 'string') {
    if (rawPath === '') return null;
    return rawPath.split('.');
  }
  if (Array.isArray(rawPath)) {
    if (rawPath.length === 0) return null;
    const out: (string | number)[] = [];
    for (let i = 0; i < rawPath.length; ++i) {
      const seg = rawPath[i];
      if (typeof seg === 'string' && seg !== '') {
        out.push(seg);
      } else if (typeof seg === 'number' && Number.isInteger(seg) && seg >= 0) {
        out.push(seg);
      } else {
        return null;
      }
    }
    return out;
  }
  return null;
}

const NON_NEG_INT_RE = /^(?:0|[1-9]\d*)$/;

export function readPathValue(root: unknown, segments: readonly (string | number)[]): {found: boolean; value: unknown} {
  let cur: unknown = root;
  for (let i = 0; i < segments.length; ++i) {
    const seg = segments[i];
    if (Array.isArray(cur)) {
      const idx = typeof seg === 'number' ? seg : NON_NEG_INT_RE.test(seg) ? Number(seg) : -1;
      if (!Number.isInteger(idx) || idx < 0 || idx >= cur.length) {
        return {found: false, value: undefined};
      }
      cur = cur[idx];
    } else if (isPlainRecord(cur)) {
      const key = String(seg);
      if (isUnsafeKey(key) || !Object.hasOwn(cur, key)) {
        return {found: false, value: undefined};
      }
      cur = Reflect.get(cur, key);
    } else {
      return {found: false, value: undefined};
    }
  }
  return {found: true, value: cur};
}

/** Pure function that safely reads a nested value from an object or array by dynamic path. */
export class DataGetFunction extends PureFunction {
  private _clearOutputs(): void {
    this._data.output(undefined);
    this._data.output(undefined, 'found');
  }

  run(): void {
    const input = this._data.getValue('input');
    const segments = parsePathSegments(this._data.getValue('path'));
    const defaultValue = this._data.getValue('defaultValue');

    if (!segments || input == null || typeof input !== 'object') {
      this._data.output(defaultValue);
      this._data.output(false, 'found');
      return;
    }

    const res = readPathValue(input, segments);
    if (res.found) {
      this._data.output(res.value === undefined ? defaultValue : res.value);
      this._data.output(true, 'found');
    } else {
      this._data.output(defaultValue);
      this._data.output(false, 'found');
    }
  }

  cleanup(): void {
    this._clearOutputs();
  }
}

globalFunctions.addFactory(DataGetFunction, {
  id: 'data:get',
  name: 'get',
  category: 'data',
  icon: '12-1:a.b',
  recipient: 'input',
  properties: [
    {name: 'input', type: 'any', types: ['object', 'array'], pinned: true},
    {name: 'path', type: 'any', types: ['string', 'array'], pinned: true},
    {name: 'defaultValue', type: 'any'},
    {name: '#output', type: 'any', readonly: true, pinned: true},
  ],
  optional: {
    found: {name: 'found', type: 'toggle', readonly: true},
  },
});
