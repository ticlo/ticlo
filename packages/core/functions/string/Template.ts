import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {getInputsArray} from '../../block/FunctonData.ts';
import {readPathValue} from '../data/Get.ts';

const TEMPLATE_RE = /\{\{\s*([^{}]+?)\s*\}\}/g;
const OVERRIDE_FIELDS = ['key', 'value'] as const;

/** Pure function that interpolates `{{path}}` placeholders using an object/array and optional key-value overrides. */
export class StringTemplateFunction extends PureFunction {
  run(): void {
    const template = this._data.getValue('template');
    if (typeof template !== 'string') {
      this._data.output(undefined);
      return;
    }

    const values = this._data.getValue('values');
    const rawFallback = this._data.getValue('fallback');
    const fallback = typeof rawFallback === 'string' ? rawFallback : '';

    const rawOverrides = getInputsArray(this._data, '', 0, OVERRIDE_FIELDS);
    let overrides: Map<string, unknown> | undefined;
    for (let i = 0; i < rawOverrides.length; ++i) {
      const entry = rawOverrides[i];
      if (!entry || typeof entry !== 'object') continue;
      const key = entry.key;
      if (typeof key === 'string' && key !== '') {
        if (!overrides) overrides = new Map();
        overrides.set(key, entry.value);
      }
    }

    const output = template.replace(TEMPLATE_RE, (_match, expr: string) => {
      let resolved: unknown;
      if (overrides && overrides.has(expr)) {
        resolved = overrides.get(expr);
      } else if (values !== null && typeof values === 'object') {
        const res = readPathValue(values, expr.split('.'));
        resolved = res.found ? res.value : undefined;
      }
      if (resolved === null || resolved === undefined) {
        return fallback;
      }
      return String(resolved);
    });

    this._data.output(output);
  }
}

globalFunctions.addFactory(StringTemplateFunction, {
  id: 'string:template',
  name: 'template',
  category: 'string',
  icon: '13-1:{{}}',
  recipient: 'template',
  properties: [
    {name: 'template', type: 'string', pinned: true},
    {name: 'values', type: 'any', types: ['object', 'array'], pinned: true},
    {
      name: '',
      type: 'group',
      defaultLen: 0,
      properties: [
        {name: 'key', type: 'string', pinned: true},
        {name: 'value', type: 'any', pinned: true},
      ],
    },
    {name: '#output', type: 'string', readonly: true, pinned: true},
  ],
  optional: {
    fallback: {name: 'fallback', type: 'string', default: ''},
  },
});
