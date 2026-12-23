import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {defaultConfigs, type PropDesc, type PropGroupDesc} from '../../block/Descriptor.ts';
import {BlockConfig} from '../../block/BlockProperty.ts';
import {getInputsArray} from '../../block/FunctonData.ts';
import type {DataMap} from '../../util/DataTypes.ts';
import {isUnsafeKey} from '../../util/Table.ts';
import {readPathValue} from '../data/Get.ts';

const TEMPLATE_RE = /\{\{\s*([^{}]+?)\s*\}\}/g;

/** Pure function that interpolates `{{path}}` placeholders using `#custom` properties and an optional `#extend` base object. */
export class StringTemplateFunction extends PureFunction {
  configChanged(config: BlockConfig): boolean {
    switch (config._name) {
      case '#custom':
      case '#extend':
        return true;
      default:
        return false;
    }
  }

  run(): void {
    const template = this._data.getValue('template');
    if (typeof template !== 'string') {
      this._data.output(undefined);
      return;
    }
    if (!template.includes('{{')) {
      this._data.output(template);
      return;
    }

    const rawFallback = this._data.getValue('fallback');
    const fallback = typeof rawFallback === 'string' ? rawFallback : '';

    const baseObj = this._data.getValue('#extend');
    const values: DataMap = baseObj && typeof baseObj === 'object' ? {...(baseObj as DataMap)} : {};
    const custom = this._data.getValue('#custom') as (PropDesc | PropGroupDesc)[];
    if (Array.isArray(custom)) {
      for (const prop of custom) {
        if (!prop || !prop.name || isUnsafeKey(prop.name)) continue;
        if (prop.type === 'group') {
          if (Array.isArray(prop.properties)) {
            let fields = prop.properties.map((p) => p.name);
            if (fields.length === 1 && fields[0] === prop.name) {
              // use flat array instead of array of Object wrapper when group name is same as field name
              fields = null;
            }
            values[prop.name] = getInputsArray(this._data, prop.name, prop.defaultLen, fields);
          }
        } else {
          const val = this._data.getValue(prop.name);
          if (val !== undefined) {
            values[prop.name] = val;
          }
        }
      }
    }

    const output = template.replace(TEMPLATE_RE, (_match, expr: string) => {
      const res = readPathValue(values, expr.split('.'));
      if (!res.found || res.value === null || res.value === undefined) {
        return fallback;
      }
      return String(res.value);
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
    {name: '#output', type: 'string', readonly: true, pinned: true},
  ],
  configs: ([{name: '#extend', type: 'object'}] as (string | PropDesc)[]).concat(defaultConfigs),
  optional: {
    fallback: {name: 'fallback', type: 'string', default: ''},
  },
});
