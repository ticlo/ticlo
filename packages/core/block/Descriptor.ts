import {DataMap} from '../index.ts';
import {deepClone} from '../util/Clone.ts';

export const BlockModeList = [
  'auto', // defined by function, this mode also allows block to update by itself automatically, like with internal timer
  'onLoad', // run onLoad, onChange and onCall
  'onChange', // run onChange and onCall
  'onCall', // onCall only
];
export type BlockMode = (typeof BlockModeList)[number];

export function parsePriorityOverride(value: unknown): number | undefined {
  if ((value as number) >= 0 && (value as number) <= 3) return Math.round(value as number);
}

export type ValueType =
  | 'number'
  | 'string'
  | 'toggle'
  | 'select'
  | 'multi-select'
  | 'combo-box'
  | 'radio-button'
  | 'color'
  | 'event'
  | 'date'
  | 'date-range'
  | 'file-path'
  | 'password'
  | 'js'
  | 'object'
  | 'array'
  | 'table'
  | 'none' // editor not allowed
  | 'any'
  // special editors
  | 'type'
  | 'block'
  | 'worker'
  | 'service'
  | 'schedule';

export interface FunctionCommandDesc {
  parameters: PropDesc[];
  /** Named fields returned by the command, before the connection's {result} wrapper. */
  results?: PropDesc[];
  /** Arguments or returned values may be large; the connection chooses a suitable transport. */
  largeData?: boolean;
  /** Supports execution in readonly mode; the handler receives the actual mode. */
  readonly?: boolean;
  /** Used by a dedicated UI instead of the generic command menu. */
  hidden?: boolean;
}

export interface PropDesc {
  // REFACTOR(design.md): MUST give ports stable IDs independent of editable display names.
  name: string;
  type: ValueType;
  readonly?: boolean;
  pinned?: boolean; // whether property is shown in block view

  // default value shown in editor when value is undefined
  default?: string | number | boolean;

  // initialize new block with the init value
  init?: unknown;

  // number, string
  placeholder?: string;

  // string, like javascript jsx json etc
  // used by TextEditorTab
  mime?: string;

  // number
  min?: number;
  max?: number;
  step?: number;
  unit?: string;

  // bool, select, multi-select, radio-button
  // object and service type will also use it for binding source tag matching
  options?: readonly (string | number)[];

  // color
  disableAlpha?: boolean;

  // date, date-range, default is true
  showTime?: boolean;

  // service: one creator; object: one binding Block type or a list of choices
  create?: string | readonly string[];
  // hide the Object Tools menu for binding Block conversion
  disableObjectTools?: boolean;

  // allowed types in editor for dynamic types
  types?: ValueType[];

  // tags of functions allowed as a direct child Block in this property slot
  blockTags?: readonly string[];

  // table editor
  rowType?: 'object' | 'array';
  columns?: TableColumnDesc[];

  commands?: {[key: string]: FunctionCommandDesc};
}

export interface TableColumnDesc extends Omit<PropDesc, 'name'> {
  key: string | number;
  title?: string;
}

export function getInlineProp(config: unknown, name: string): true | Partial<PropDesc> | undefined {
  if (!config || typeof config !== 'object' || Array.isArray(config) || !Object.hasOwn(config, name)) return;
  const entry = (config as DataMap)[name];
  if (entry === true) return entry;
  if (entry && typeof entry === 'object') {
    const prototype = Object.getPrototypeOf(entry);
    if (prototype === Object.prototype || prototype === null) return entry as Partial<PropDesc>;
  }
}

export interface PropGroupDesc {
  name: string;
  type: 'group';
  defaultLen: number;
  maxLen?: number;
  properties?: PropDesc[];
}

export interface FunctionDesc {
  name: string;
  id?: string;
  icon?: string;
  /** library of the function */
  libraryId?: string;
  /**
   * how is this function defined
   * worker: defined in a worker
   * js: defined in js block function
   * category: no src, just a category description
   * hidden: no src, just description as base function
   */
  src?: 'worker' | 'js' | 'category' | 'hidden';
  help?: string;
  /**
   * 0: light function that can emit result synchronously
   * 1: heavy function that can emit result synchronously
   * 2: async function
   * 3: async function with side effect, need to avoid running it multiple times, like calling rest api
   */
  priority?: 0 | 1 | 2 | 3;
  mode?: BlockMode;
  // whether the function's output purely depends on input values.
  isPure?: boolean;
  // REFACTOR(design.md): MUST define stable input/output port identities for each fixed function type.
  properties?: (PropDesc | PropGroupDesc)[];
  /** Initial property values for new blocks, overriding property descriptor init values. */
  init?: DataMap;
  /** Block attributes exposed by this function, in addition to the common attributes. */
  attributes?: (string | PropDesc)[];
  configs?: (string | PropDesc)[];
  // optional properties defined in base function, base function can be the current function itself
  base?: string;
  optional?: {[key: string]: PropDesc};
  /** Up to ten optional property names used to seed empty search history, each with one use. */
  optionalSuggestions?: string[];
  commands?: {[key: string]: FunctionCommandDesc};
  /** recipient property will receive value or binding when parent property is converted to a binding Block of this type */
  recipient?: string;
  // used by service editor to filter global blocks
  tags?: string[];
  // tags of functions allowed as children in this component's #order
  childrenTags?: string[];
  // a React class to display special component in block UI in the editor
  // not used on server side
  view?: unknown;

  color?: string;
  // block color and icon can change with @b-style={color,icon}
  dynamicStyle?: boolean;
  // block properties can change with #props
  dynamicProps?: boolean;

  // to orginize functions in groups
  // category is not used for +library functions, their id always match their positions in function tree
  category?: string;
  /** Display in function tree and name dropped blocks as `<library>-<name>`. */
  useFullName?: boolean;
}

export type BlockTestState = 'running' | 'passed' | 'failed';

export interface BlockTestStatus {
  state: BlockTestState;
  passed?: number;
  total?: number;
}

export const blankFuncDesc: FunctionDesc = {
  name: '',
  icon: '',
  properties: [],
};
export const blankPropDesc: PropDesc = {
  name: '',
  type: 'any',
};
export const lengthPropDesc: PropDesc = {name: '[]', type: 'number', default: 2, min: 0, step: 1};
export const configDescs: {[key: string]: PropDesc} = {
  '#is': {name: '#is', type: 'type'},
  '#is(readonly)': {name: '#is', type: 'type', readonly: true},
  '#mode': {
    name: '#mode',
    type: 'select',
    options: BlockModeList,
    default: 'auto',
  },
  '#call': {name: '#call', type: 'event'},
  '#sync': {name: '#sync', type: 'toggle'},
  '#disabled': {name: '#disabled', type: 'toggle', default: false},
  '#wait': {name: '#wait', type: 'toggle', readonly: true},
  '#wait(#outputs)': {name: '#wait', type: 'toggle'},
  '#cancel': {name: '#cancel', type: 'event'},
  '#priority': {
    name: '#priority',
    type: 'select',
    options: ['auto', 0, 1, 2, 3],
    default: 'auto',
  },
  '#secret': {name: '#secret', type: 'password'},
  '#value': {name: '#value', type: 'any', readonly: true},
  '#return': {
    name: '#return',
    type: 'any',
    types: ['string', 'number', 'toggle', 'color', 'date', 'date-range', 'object', 'array', 'block'],
  },
  '#order': {name: '#order', type: 'array'},
  '#addon': {name: '#addon', type: 'array'},
  '#inputs': {name: '#inputs', type: 'any'},
  '#outputs': {name: '#outputs', type: 'any'},
  '#optional': {name: '#optional', type: 'array'},
  // used by worker function to collect user defined descriptor
  '#desc': {name: '#desc', type: 'object'},
  '#maxInstance': {name: '#maxInstance', type: 'number', min: 1, step: 1},
  '#cacheMode': {name: '#cacheMode', type: 'radio-button', options: ['auto', 'persist'], default: 'auto'},
};

export const defaultConfigs = ['#call', '#mode', '#priority', '#sync', '#disabled', '#wait'];

export const defaultConfigDescs: PropDesc[] = defaultConfigs.map((name: string) => configDescs[name]);

export function mapConfigDesc(configs: (string | PropDesc)[]): PropDesc[] {
  if (configs == null) {
    return undefined;
  }
  if ((configs as any).mappedConfig) {
    return configs as PropDesc[];
  }
  const result: PropDesc[] = [];
  (result as any).mappedConfig = true;
  for (const config of configs) {
    if (typeof config === 'object') {
      result.push(config);
    } else if (Object.hasOwn(configDescs, config)) {
      result.push(configDescs[config]);
    }
  }
  return result;
}

export const attributeDescs: {[key: string]: PropDesc} = {
  '#label': {name: '#label', type: 'string'},
  '@b-p': {name: '@b-p', type: 'array'},
  '@b-xyw': {name: '@b-xyw', type: 'array'},
  '@b-label-w': {name: '@b-label-w', type: 'number', min: 0, step: 1},
  '@b-view': {name: '@b-view', type: 'select', options: ['default', 'source'], default: 'default'},
  '@d-lock': {name: '@d-lock', type: 'toggle', default: false},
  '@d-seal': {name: '@d-seal', type: 'toggle', default: false},
  '@d-hide': {name: '@d-hide', type: 'toggle', default: false},
};

export function hasAttributeDesc(desc: FunctionDesc | null | undefined, name: string): boolean {
  return Boolean(desc?.attributes?.some((attr) => (typeof attr === 'string' ? attr === name : attr.name === name)));
}

export const attributeList: PropDesc[] = [
  attributeDescs['#label'],
  attributeDescs['@b-p'],
  attributeDescs['@b-xyw'],
  attributeDescs['@b-label-w'],
  attributeDescs['@b-view'],
];

export function mapAttributeDesc(attributes: (string | PropDesc)[]): PropDesc[] {
  if (attributes == null) return undefined;
  if ((attributes as any).mappedAttribute) return attributes as PropDesc[];
  const result: PropDesc[] = [];
  (result as any).mappedAttribute = true;
  for (const attribute of attributes) {
    if (typeof attribute === 'object') {
      result.push(attribute);
    } else if (Object.hasOwn(attributeDescs, attribute)) {
      result.push(attributeDescs[attribute]);
    }
  }
  return result;
}

export function buildPropDescCache(
  funcDesc: FunctionDesc,
  custom: (PropDesc | PropGroupDesc)[],
  dynamicProps?: (PropDesc | PropGroupDesc)[]
): {[key: string]: PropDesc} {
  if (!funcDesc) return null;

  const result: {[key: string]: PropDesc} = {};

  function addProps(props: (PropDesc | PropGroupDesc)[]) {
    if (!props) return;
    for (const prop of props) {
      if (prop.type === 'group') {
        result[`${prop.name}[]`] = lengthPropDesc;
        for (const gprop of (prop as PropGroupDesc).properties) {
          // add number index to the property name
          result[`${gprop.name}0`] = gprop;
        }
      } else {
        result[prop.name] = prop;
      }
    }
  }

  addProps(mapConfigDesc(funcDesc.configs));
  addProps(custom);
  addProps(dynamicProps);
  addProps(funcDesc.properties);
  addProps(mapAttributeDesc(funcDesc.attributes));

  return result;
}

export function collectFlowIOProperties(
  inputs: unknown,
  outputs: unknown,
  exclude?: ReadonlySet<string>
): (PropDesc | PropGroupDesc)[] {
  const properties: (PropDesc | PropGroupDesc)[] = [];
  const groups = new Map<string, PropGroupDesc>();

  if (Array.isArray(inputs)) {
    for (const input of inputs) {
      if (!input || typeof input !== 'object' || typeof input.name !== 'string' || exclude?.has(input.name)) {
        continue;
      }
      const copyInput = {...input} as PropDesc | PropGroupDesc;
      delete (copyInput as PropDesc).readonly;
      if (copyInput.type === 'group') {
        if (exclude && Array.isArray(copyInput.properties)) {
          copyInput.properties = copyInput.properties.filter((prop) => !exclude.has(prop.name));
        }
        groups.set(copyInput.name, copyInput);
      }
      properties.push(copyInput);
    }
  }

  let mainOutput: PropDesc | undefined;
  if (Array.isArray(outputs)) {
    for (const output of outputs) {
      if (!output || typeof output !== 'object' || typeof output.name !== 'string' || exclude?.has(output.name)) {
        continue;
      }
      const group = output.type === 'group' && groups.get(output.name);
      if (group) {
        if (Array.isArray(output.properties) && output.properties.length > 0) {
          const groupProperties = Array.isArray(group.properties)
            ? group.properties.map((prop: PropDesc) => ({...prop}))
            : [];
          group.properties = groupProperties;
          for (const prop of output.properties) {
            if (!exclude?.has(prop.name)) {
              groupProperties.push({...prop, readonly: true});
            }
          }
        }
      } else if (output.name === '#output') {
        mainOutput = {...output, readonly: true};
      } else {
        const copyOutput = {...output} as PropDesc | PropGroupDesc;
        if (copyOutput.type === 'group') {
          if (Array.isArray(copyOutput.properties)) {
            copyOutput.properties = copyOutput.properties
              .filter((prop) => !exclude?.has(prop.name))
              .map((prop) => ({...prop, readonly: true}));
          }
        } else {
          copyOutput.readonly = true;
        }
        properties.push(copyOutput);
      }
    }
  }

  if (mainOutput) {
    // #output must be the last property
    properties.push(mainOutput);
  }
  return properties;
}

const numberReg = /[0-9]/;

export function findPropDesc(name: string, cache: {[key: string]: PropDesc}): PropDesc {
  if (!name || !cache) {
    return blankPropDesc;
  }
  const numMatch = name.match(numberReg);
  if (numMatch) {
    const baseName = name.substring(0, numMatch.index);
    name = `${baseName}0`;
  }
  if (Object.hasOwn(cache, name)) {
    return cache[name];
  }
  if (Object.hasOwn(configDescs, name)) {
    return configDescs[name];
  }
  return blankPropDesc;
}

function initBlockProperties(data: DataMap, properties: (PropDesc | PropGroupDesc)[], pinAll: boolean = false) {
  const props: string[] = [];
  for (const propDesc of properties) {
    if ((propDesc as PropGroupDesc).properties) {
      for (let i = 0; i < (propDesc as PropGroupDesc).defaultLen; ++i) {
        for (const childDesc of (propDesc as PropGroupDesc).properties) {
          const propName = `${childDesc.name}${i}`;
          if (pinAll || childDesc.pinned) {
            props.push(propName);
          }
          if (childDesc.init !== undefined) {
            data[propName] = childDesc.init;
          }
        }
      }
    } else {
      if (pinAll || (propDesc as PropDesc).pinned) {
        props.push(propDesc.name);
      }
      if ((propDesc as PropDesc).init !== undefined) {
        data[propDesc.name] = (propDesc as PropDesc).init;
      }
    }
  }
  data['@b-p'] = props;
}

export function getFuncDefaultName(desc: FunctionDesc): string {
  if (desc.useFullName && desc.id) {
    return desc.id.split(':').filter(Boolean).join('-') || desc.name;
  }
  return desc.name;
}

export function getDefaultFuncData(desc: FunctionDesc) {
  const data: DataMap = {
    '#is': desc.id,
  };
  initBlockProperties(data, desc.properties ?? []);
  return {...data, ...deepClone(desc.init)};
}
export function getBindingBlockFuncData(data: DataMap) {
  if (Array.isArray(data['@b-p']) && data['@b-p'].includes('#output')) {
    return {...data, '@b-p': data['@b-p'].filter((str) => str !== '#output')};
  }
  return data;
}

export function getDefaultDataFromCustom(
  custom: (PropDesc | PropGroupDesc)[],
  base: DataMap = {'#is': ''},
  pinAll: boolean = true
) {
  const data: DataMap = {...base, '#custom': custom};
  initBlockProperties(data, custom, pinAll);
  return data;
}

export function getOutputDesc(desc: FunctionDesc): PropDesc {
  if (desc && desc.properties?.length) {
    const last = desc.properties.at(-1);
    if (last.name === '#output' && last.type !== 'group') {
      return last;
    }
  }
  return null;
}

export function canAttachAddon(
  parentDesc: FunctionDesc | null | undefined,
  addonDesc: FunctionDesc | null | undefined
): boolean {
  const tags = addonDesc?.tags;
  if (!tags?.length) return false;
  if (tags.includes('addon')) return true;
  return tags.includes('ui-addon') && Boolean(parentDesc?.tags?.includes('react-comp'));
}
