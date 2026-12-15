import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {defaultConfigs, type PropDesc, type PropGroupDesc} from '../../block/Descriptor.ts';
import {BlockConfig} from '../../block/BlockProperty.ts';
import {getInputsArray} from '../../block/FunctonData.ts';

function appendFormValue(formData: FormData, key: string, value: unknown): void {
  if (value === undefined || value === null || !key) return;
  if (Array.isArray(value)) {
    for (const item of value) {
      appendFormValue(formData, key, item);
    }
    return;
  }
  if (typeof File !== 'undefined' && value instanceof File) {
    formData.append(key, value, value.name);
    return;
  }
  if (typeof Blob !== 'undefined' && value instanceof Blob) {
    formData.append(key, value);
    return;
  }
  if (typeof value === 'object') {
    formData.append(key, JSON.stringify(value));
    return;
  }
  formData.append(key, String(value));
}

export class CreateFormDataFunction extends PureFunction {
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
    const formData = new FormData();
    const baseObj = this._data.getValue('#extend');
    if (baseObj && typeof baseObj === 'object' && !Array.isArray(baseObj)) {
      for (const [key, val] of Object.entries(baseObj as Record<string, unknown>)) {
        appendFormValue(formData, key, val);
      }
    }
    const custom = this._data.getValue('#custom') as (PropDesc | PropGroupDesc)[];
    if (Array.isArray(custom)) {
      for (const prop of custom) {
        if (!prop) continue;
        if (prop.type === 'group') {
          let fields = prop.properties.map((p) => p.name);
          if (fields.length === 1 && fields[0] === prop.name) {
            fields = null;
          }
          appendFormValue(formData, prop.name, getInputsArray(this._data, prop.name, prop.defaultLen, fields));
        } else {
          appendFormValue(formData, prop.name, this._data.getValue(prop.name));
        }
      }
    }
    this._data.output(formData);
  }
}

globalFunctions.addFactory(
  CreateFormDataFunction,
  {
    name: 'create-form-data',
    icon: ':F',
    properties: [{name: '#output', pinned: true, type: 'object', readonly: true}],
    configs: ([{name: '#extend', type: 'object'}] as (string | PropDesc)[]).concat(defaultConfigs),
  },
  'http'
);
