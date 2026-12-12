import {
  DEFAULT_MAX_MULTI_WORKER_INSTANCES,
  DEFAULT_MAX_WORKER_INSTANCES,
  FunctionModule,
  globalFunctions,
} from '../block/FunctionModule.ts';
import {BaseFunction, createFunctionFactory, FunctionFactory, StatefulFunction} from '../block/BlockFunction.ts';
import {deepEqual} from '../util/Compare.ts';
import {collectFlowIOProperties, defaultConfigs, FunctionDesc, PropDesc, PropGroupDesc} from '../block/Descriptor.ts';
import {BlockIO} from '../block/BlockProperty.ts';
import {Flow} from '../block/Flow.ts';
import {DataMap} from '../util/DataTypes.ts';
import {WorkerFlow} from './WorkerFlow.ts';
import {Block} from '../block/Block.ts';
import {Library} from '../block/Library.ts';
import {FlowFunctionModule, LibraryFunctionModule} from '../block/LibraryFunctionModule.ts';

export {DEFAULT_MAX_MULTI_WORKER_INSTANCES, DEFAULT_MAX_WORKER_INSTANCES};

const inheritedReturnTags = ['react-comp', 'react-svg', 'react-overlay'];

export class WorkerFunctionGen extends BaseFunction<Block> {
  declare readonly type: string;
  declare _library: string;
  declare _funcFlow: WorkerFlow;

  inputChanged(input: BlockIO, val: any): boolean {
    return false;
  }

  run(): any {
    const applyChange = (flow: Flow) => WorkerFunctionGen.applyChangeToFunc(flow, null);
    this._funcFlow = this._data.createOutputFlow(WorkerFlow, '#worker', this.type, this._data, applyChange);
    this._funcFlow.updateInput(this._data);
  }

  cleanup(): void {
    this._data.deleteValue('#worker');
  }

  // REFACTOR(design.md): MUST generate fixed type and stable port identities from worker definitions.
  static generate(data: DataMap, funcId: string, library?: string): FunctionFactory {
    const desc = WorkerFunctionGen.collectDesc(funcId, data);
    class CustomWorkerFunction extends WorkerFunctionGen {
      _library = library;
    }

    if (!desc.priority) {
      desc.priority = 1;
    }
    desc.src = 'worker';
    const rawMax = (data['#inputs'] as DataMap)?.['#maxInstance'];
    const maxInstances = typeof rawMax === 'number' && Number.isInteger(rawMax) && rawMax >= 1 ? rawMax : undefined;
    return createFunctionFactory(CustomWorkerFunction, desc, {
      ticlWorkerData: data,
      maxInstances,
      save() {
        return {
          type: 'worker',
          worker: data,
        };
      },
      equals(other: DataMap) {
        return other['type'] === 'worker' && deepEqual(other['worker'], data);
      },
    });
  }

  // REFACTOR(design.md): MUST register a new versioned type without mutating existing block instances.
  static registerType(data: DataMap, desc: FunctionDesc, library?: string, functionModule?: FunctionModule) {
    const fullId = desc.id ?? `${library}::${desc.name}`;
    let functions: FunctionModule = functionModule;
    if (!functions) {
      if (fullId.startsWith('+')) {
        functions = Library.getFunctionModule(fullId);
      } else {
        functions = globalFunctions;
      }
    }

    const factory = WorkerFunctionGen.generate(data, fullId, library);
    functions.add({...factory, desc: {...desc, ...factory.desc}}, library);
  }

  /**
   * save the worker to a function
   */
  // REFACTOR(design.md): MUST persist worker graph edits and migrate affected instances explicitly.
  static applyChangeToFunc(flow: Flow, funcId: string) {
    const data = flow.save();

    if (!funcId) {
      funcId = flow._loadFrom;
    }
    if (!funcId) {
      return null;
    }
    // Inherit allowed tags from the block directly bound to #outputs.#return.
    // Workers declaring #order also inherit the component's accepted child tags.
    const outputs = flow.getValue('#outputs');
    const returnBinding = (data['#outputs'] as DataMap)?.['~#return'];
    if (outputs instanceof Block && typeof returnBinding === 'string') {
      const returned = outputs.queryProperty(returnBinding)?._saved;
      if (returned instanceof Block) {
        const sourceDesc = returned._funcSrc?.getValue()?.desc;
        const tags = inheritedReturnTags.filter((tag) => sourceDesc?.tags?.includes(tag));
        if (tags.length) {
          const desc = data['#desc'] as FunctionDesc;
          data['#desc'] = {...desc, tags: [...new Set([...(desc?.tags ?? []), ...tags])]};
          const inputs = (data['#inputs'] as DataMap)?.['#custom'] as PropDesc[];
          if (Array.isArray(inputs) && inputs.some((prop) => prop.name === '#order')) {
            (data['#desc'] as FunctionDesc).childrenTags = sourceDesc.childrenTags;
          }
        }
      }
    }
    const desc = data['#desc'] as FunctionDesc;
    if (desc?.tags?.includes('react-comp')) {
      const inputs = flow.getValue('#inputs');
      const style = (inputs instanceof Block ? inputs.getValue('style') : (inputs as DataMap)?.style) as
        | Block
        | DataMap;
      const width = style instanceof Block ? style.getValue('width') : style?.width;
      const height = style instanceof Block ? style.getValue('height') : style?.height;
      if (width != null && height != null) {
        data['#desc'] = {
          ...desc,
          init: {...desc.init, style: {...(desc.init?.style as DataMap), width, height}},
        };
      }
    }
    const library = flow._library;
    const factory = WorkerFunctionGen.generate(data, funcId, library);
    const functionModule = Library.getFunctions(funcId, flow);
    functionModule?.add(factory, library);
    if (functionModule instanceof LibraryFunctionModule && functionModule.pendingSave) {
      return functionModule.pendingSave.then(() => data);
    }
    return data;
  }

  static collectDesc(funcId: string, data: DataMap): FunctionDesc {
    let name: string;
    const pos = funcId.lastIndexOf(':');
    if (pos > -1) {
      name = funcId.substring(pos + 1);
    } else {
      return null;
    }
    let desc: FunctionDesc = {name, properties: WorkerFunctionGen.collectProperties(data)};
    const savedDesc = data['#desc'] as FunctionDesc;
    if (savedDesc && typeof savedDesc === 'object' && savedDesc.constructor === Object) {
      desc = {...savedDesc, ...desc};
    }
    const configs = desc.properties.filter((prop) => prop.name === '#return' || prop.name === '#order') as PropDesc[];
    const outputs = data['#outputs'] as DataMap;
    if (
      outputs &&
      (Object.hasOwn(outputs, '#return') || Object.hasOwn(outputs, '~#return')) &&
      !configs.some((prop) => prop.name === '#return')
    ) {
      configs.push({name: '#return', type: 'any', readonly: true});
    }
    if (configs.length) {
      desc.properties = desc.properties.filter((prop) => prop.name !== '#return' && prop.name !== '#order');
      const configMap = new Map(
        (desc.configs ?? defaultConfigs).map((config) => [typeof config === 'string' ? config : config.name, config])
      );
      for (const config of configs) configMap.set(config.name, config);
      desc.configs = [...configMap.values()];
    }
    if (desc.tags?.some((tag) => tag === 'react-comp' || tag === 'react-svg')) {
      const defaults = desc.childrenTags?.length ? ['@d-lock', '@d-seal', '@d-hide'] : ['@d-lock', '@d-hide'];
      const existing = desc.attributes ?? [];
      const names = new Set(existing.map((attr) => (typeof attr === 'string' ? attr : attr.name)));
      const missing = defaults.filter((name) => !names.has(name));
      if (missing.length) {
        desc.attributes = [...existing, ...missing];
      }
    }
    desc.id = funcId;
    return desc;
  }
  /**
   * collect function parameters for creating worker function
   */
  static collectProperties(data: DataMap) {
    return collectFlowIOProperties(
      (data['#inputs'] as DataMap)?.['#custom'],
      (data['#outputs'] as DataMap)?.['#custom']
    );
  }
}

FlowFunctionModule.registerType('worker', {
  load(data: DataMap, localFuncId: string, fullId: string, library?: string) {
    const workerData = data['worker'] as DataMap;
    return WorkerFunctionGen.generate(workerData, fullId, library);
  },
});
