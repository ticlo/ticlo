import {Block, BlockChildWatch, Runnable} from './Block.ts';
import {InputsBlock} from './FlowIO.ts';
import {BlockConfig, BlockIO, BlockProperty, ContextProperty} from './BlockProperty.ts';
import {Resolver} from './Resolver.ts';
import {BlockConstConfig, ConstTypeConfig} from './BlockConfigs.ts';
import {
  FlowConfigGenerators,
  FlowFolderConfigGenerators,
  FlowLibraryConfigGenerators,
  FlowModuleConfigGenerators,
  GlobalConfigGenerators,
} from './FlowConfigs.ts';
import {Event} from './Event.ts';
import {DataMap} from '../util/DataTypes.ts';
import {FunctionDesc} from './Descriptor.ts';
import {FunctionModule, globalFunctions, type DescListener} from './FunctionModule.ts';
import {FlowStorage} from './Storage.ts';
import {FlowHistory} from './FlowHistory.ts';
import {getDefaultZone, updateGlobalSettings} from '../util/Settings.ts';
import {DataWrapper, FunctionOutput} from './FunctonData.ts';
import {Library} from './Library.ts';
import {LibraryFunctionModule, FlowFunctionModule} from './LibraryFunctionModule.ts';
import {deepEqual} from '../util/Compare.ts';
import {voidFunction} from '../util/Functions.ts';
import {FlowRuntime, type StartOptions, type FlowRef, type UnloadOptions} from './FlowRuntime.ts';
import {DefinedBlock} from './DefinedBlock.ts';
import {validateNodePath} from '../util/Path.ts';

export enum FlowState {
  enabled,
  disabled,
  destroyed,
}
export interface FlowLoader {
  createFlow?(path: string, prop: BlockProperty): Flow;
  createFolder?(path: string, prop: BlockProperty): FlowFolder;
  applyChange?(flow: Flow): DataMap | Promise<DataMap>;
  onStateChange?(flow: Flow, state: FlowState): void;
}

function parseFlowModulePath(path: string): [string, string] | null {
  if (path?.startsWith(':') && !path.includes('.')) return ['+#root', path.slice(1)];
  const modulePos = path?.indexOf('.:');
  if (modulePos > 0 && path.charCodeAt(0) === 43 /* + */ && path.indexOf('.', modulePos + 2) === -1) {
    return [path.substring(0, modulePos), path.substring(modulePos + 2)];
  }
  return null;
}

// Flow is the persistence and execution boundary around a block tree. It is a
// Block for binding and property traversal, but it queues work through its parent
// flow/root and is saved explicitly rather than as a child property value.
export class Flow extends Block {
  pendingCreate?: Promise<void>;
  _library: string;
  // function id, when Flow is loaded from a function
  _loadFrom: string;
  _funcModule: FunctionModule;
  getFuncModule(): FunctionModule {
    if (!this._funcModule) {
      this._funcModule = new FlowFunctionModule(this, this._library);
      this.getProperty('#functions', true);
    }
    return this._funcModule;
  }

  _enabled: boolean = true;
  _runtimeDisabled?: boolean;
  _loading: boolean = false;

  // REFACTOR(design.md): MUST deliver worker outputs without retaining their event payloads on the flow.
  _outputObj?: FunctionOutput;
  private _outputFields = new Set<string>();

  // REFACTOR(design.md): History snapshots MUST contain graph metadata but no transient event payloads.
  _history: FlowHistory;

  readonly _depth: number;

  constructor(parent: Block = Root.instance, output?: FunctionOutput, property?: BlockProperty) {
    super(null, null, property);
    this._flow = this;
    this._parent = parent;
    this._depth = parent ? parent._flow._depth + 1 : 0;
    this._outputObj = output;
    if (!property) {
      this._prop = new BlockProperty(this, '');
    }
    if (parent) {
      this._disabled = this._parent._flow._disabled;
    }
  }

  _createConfig(field: string): BlockProperty {
    if (field in FlowConfigGenerators) {
      return new FlowConfigGenerators[field](this, field);
    } else {
      return new BlockConfig(this, field);
    }
  }

  _disabledChanged(disabled: unknown) {
    const newDisabled = this._parent._flow._disabled || (this._runtimeDisabled ?? Boolean(disabled));
    if (newDisabled !== this._disabled) {
      this._disabled = newDisabled;
      if (newDisabled) {
        this._disableBlock();
      } else {
        this._enabledBlock();
      }
    }
  }

  // override default behavior, dont directly call _flowDisabled on children
  _flowDisabled() {
    this._disabledChanged(true);
  }

  // override default behavior, dont directly call _flowEnabled on children
  _flowEnabled() {
    this._disabledChanged(this.getValue('#disabled'));
  }

  _disableBlock() {
    if (this._funcModule instanceof LibraryFunctionModule && this._funcModule.flow === this)
      this._funcModule.setAvailable(false);
    this._onStateChange?.(this, FlowState.disabled);
    for (const [key, prop] of this._props) {
      const val = prop._value;
      if (val instanceof Block && val._prop === prop) {
        val._flowDisabled();
      }
    }
  }

  _enabledBlock() {
    if (this._funcModule instanceof LibraryFunctionModule && this._funcModule.flow === this)
      this._funcModule.setAvailable(true);
    this._onStateChange?.(this, FlowState.enabled);
    for (const [key, prop] of this._props) {
      const val = prop._value;
      if (val instanceof Block && val._prop === prop) {
        val._flowEnabled();
      }
    }
  }

  createContextProperty(name: string): BlockProperty {
    const prop = new ContextProperty(this, name);
    this._props.set(name, prop);
    return prop;
  }

  getContextProperty(name: string): BlockProperty {
    return this.getProperty(name);
  }

  getParentContextProperty(name: string): BlockProperty {
    return this._parent._flow.getContextProperty(name);
  }

  queueBlock(block: Runnable) {
    this._parent._flow.queueBlock(block);
  }

  // return true when the related output block need to be put in queue
  // REFACTOR(design.md): MUST route output deliveries through explicit wires without retaining their values.
  outputChanged(input: BlockIO, val: unknown): boolean {
    if (this._outputObj) {
      this._outputFields.add(input._name);
      this._outputObj.output(val, input._name);
    }
    return false;
  }

  // REFACTOR(design.md): MUST NOT retain the last worker input unless its function declares state.
  _lastInput: unknown;
  // REFACTOR(design.md): MUST admit worker input as a transient delivery and release it after handling.
  updateInput(val: unknown) {
    this._lastInput = val;
    const prop = this.getProperty('#inputs');
    if (prop._value instanceof InputsBlock) {
      prop._value._setInputValue(val);
    } else {
      prop.updateValue(val);
    }
  }

  cancel() {
    this.getProperty('#cancel').updateValue(new Event('cancel'));
  }

  _save(): DataMap {
    // flow shouldn't be saved within parent Block
    return undefined;
  }

  // REFACTOR(design.md): MUST save a versioned graph with stable block/port IDs and ordered routed wires.
  save(): DataMap {
    return super._save();
  }

  _applyChange: FlowLoader['applyChange'];
  _onStateChange: (flow: Flow, state: FlowState) => void;

  _loaded: boolean;
  // REFACTOR(design.md): MUST load or explicitly migrate the saved format before constructing fixed-type blocks.
  load(
    src?: DataMap,
    funcId?: string,
    applyChange?: FlowLoader['applyChange'],
    onStateChange?: (flow: Flow, state: FlowState) => void,
    library?: string,
    funcModule?: FunctionModule
  ): boolean {
    if (this._loaded) {
      throw new Error('can not load flow twice');
    }
    this._loading = true;
    let loaded = false;

    if (library) {
      this._library = library;
    } else {
      this._library = this._parent?._flow?._library;
    }
    if (funcModule) {
      this._funcModule = funcModule;
    }
    this._disabledChanged(this.getValue('#disabled'));

    if (funcId) {
      // load from worker class for editing
      const functions = this.getFuncModule();
      const workerData = functions.getWorkerData(funcId);
      if (workerData) {
        const desc = functions.getDesc(funcId);
        this._library = desc?.libraryId;
        this._loadFrom = funcId;
        this._loadFlowData(workerData, funcId);
        loaded = true;
      } else if (src) {
        const colonIndex = funcId.indexOf(':');
        if (colonIndex >= 0) {
          this._library = funcId.substring(0, colonIndex);
        } else {
          this._library = null;
        }
        this._loadFrom = funcId;
        this._loadFlowData(src, funcId);
        loaded = true;
      }
    } else {
      this._loadFrom = null;
      if (src) {
        this._loadFlowData(src);
        loaded = true;
      }
    }
    if (loaded) {
      this._applyChange = applyChange;
      this._onStateChange = onStateChange;
      this._loaded = true;
    }
    this._loading = false;
    return loaded;
  }
  // load data but not update applyChange or onStateChange
  loadData(data: DataMap) {
    this.load(data, null, this._applyChange, this._onStateChange);
  }

  // REFACTOR(design.md): MUST apply migrated graph data without changing existing block types implicitly.
  _loadFlowData(map: DataMap, funcId?: string) {
    if ('#disabled' in map) this._disabledChanged(map['#disabled']);
    super._load(map);
    if (this._history) {
      this.destroyHistory();
      this._history = new FlowHistory(this, map);
      this.deleteValue('@has-change');
    }
  }

  startHistory() {
    if (!this._history) {
      this._history = new FlowHistory(this);
    }
  }

  destroyHistory() {
    if (this._history) {
      this._history.destroy();
      this._history = null;
    }
    this.deleteValue('@has-undo');
    this.deleteValue('@has-redo');
    this.deleteValue('@has-change');
  }

  // REFACTOR(design.md): MUST track structural edits, wire order, and route points without recording deliveries.
  trackChange() {
    if (this._applyChange) {
      if (this._history) {
        this._history.trackChange();
      } else {
        this.updateValue('@has-change', true);
      }
    }
  }

  // REFACTOR(design.md): MUST restore graph identity and wire metadata without replaying transient values.
  undo() {
    this._history?.undo();
  }

  // REFACTOR(design.md): MUST reapply graph identity and wire metadata without replaying transient values.
  redo() {
    this._history?.redo();
  }

  watch(watcher: BlockChildWatch) {
    if (watcher.watchHistory) {
      this.startHistory();
    }
    super.watch(watcher);
  }

  unwatch(watcher: BlockChildWatch) {
    super.unwatch(watcher);

    if (this._history) {
      // check if history is still needed
      let needHistory = false;
      if (this._watchers) {
        for (const watcher of this._watchers) {
          if (watcher.watchHistory) {
            needHistory = true;
            break;
          }
        }
      }
      if (!needHistory) {
        this.destroyHistory();
        this.cancelChange();
      }
    }
  }

  private saveCompleted(savedData: DataMap, asynchronous: boolean) {
    // The callback may destroy this flow when editing live worker data.
    if (savedData && !this._destroyed) {
      this.deleteValue('@save-error');
      if (this._history) {
        savedData = asynchronous ? this._history.saveCompleted(savedData) : this._history.save(savedData);
      } else if (asynchronous) {
        this.updateValue('@has-change', !deepEqual(this.save(), savedData) || undefined);
      } else {
        this.deleteValue('@has-change');
      }
    }
    return savedData;
  }

  private saveFailed(error: unknown): never {
    if (!this._destroyed) {
      this.updateValue('@save-error', String(error));
      this.trackChange();
    }
    throw error;
  }

  // REFACTOR(design.md): MUST persist the versioned graph snapshot after edits and preserve migration failures.
  applyChange(): DataMap | Promise<DataMap> {
    if (this._applyChange) {
      try {
        const savedData = this._applyChange(this);
        if (savedData instanceof Promise) {
          const pending = savedData.then(
            (data) => this.saveCompleted(data, true),
            (error) => this.saveFailed(error)
          );
          // Automatic saves have no caller to await them; retain the error on the flow.
          pending.catch(voidFunction);
          return pending;
        }
        // Synchronous saves cannot overlap later edits; reuse the saved snapshot.
        return this.saveCompleted(savedData, false);
      } catch (error) {
        return this.saveFailed(error);
      }
    }
    return null;
  }

  cancelChange() {}

  // REFACTOR(design.md): MUST update connections and listeners atomically when applying graph history.
  liveUpdate(map: DataMap) {
    this._loading = true;
    this._liveUpdate(map);
    this._loading = false;
  }

  _applyFuncid(funcId: string) {
    // function must be fixed and only destroyed during destroy()
  }

  destroy(): void {
    if (!(this._outputObj instanceof Block) || !this._outputObj._destroyed) {
      for (const field of this._outputFields) this._outputObj?.output(undefined, field);
    }
    this._outputFields.clear();
    if (this._history) {
      this._history.destroy();
      this._history = null;
    }

    this._onStateChange?.(this, FlowState.destroyed);
    super.destroy();
  }
}

export const FlowConstConfigGenerators: {[key: string]: typeof BlockProperty} = {
  ...FlowConfigGenerators,
  '#is': ConstTypeConfig('flow:const'),
};

class ConstBlock extends Flow {
  _createConfig(field: string): BlockProperty {
    if (field in FlowConstConfigGenerators) {
      return new FlowConstConfigGenerators[field](this, field);
    } else {
      return new BlockConfig(this, field);
    }
  }
}

class GlobalBlock extends Flow {
  _createConfig(field: string): BlockProperty {
    if (field === '#timezone') {
      return new BlockConstConfig(this, '#timezone', getDefaultZone());
    }
    if (field in GlobalConfigGenerators) {
      return new GlobalConfigGenerators[field](this, field);
    } else {
      return new BlockConfig(this, field);
    }
  }
  createContextProperty(name: string): BlockProperty {
    // inside the GlobalBlock, context Property is normal property
    const prop = new BlockIO(this, name);
    this._props.set(name, prop);
    return prop;
  }
}

export class FlowFolder extends Flow {
  _createConfig(field: string): BlockProperty {
    if (field in FlowFolderConfigGenerators) {
      return new FlowFolderConfigGenerators[field](this, field);
    } else {
      return new BlockConfig(this, field);
    }
  }
}

export class FlowModule extends Flow {
  constructor(parent: Block, output?: FunctionOutput, property?: BlockProperty) {
    super(parent, output, property);
    // FlowModule should always initialize #functions property
    this.getProperty('#functions', true);
  }

  getFuncModule(): FunctionModule {
    return this._funcModule;
  }

  _createConfig(field: string): BlockProperty {
    if (field in FlowModuleConfigGenerators) {
      return new FlowModuleConfigGenerators[field](this, field);
    } else {
      return new BlockConfig(this, field);
    }
  }
}

const ContextTypeConfig = ConstTypeConfig('flow:context');

export class LibraryContextFlow extends Flow {
  _createConfig(field: string): BlockProperty {
    return field === '#is' ? new ContextTypeConfig(this, field) : super._createConfig(field);
  }

  getParentContextProperty(name: string): BlockProperty {
    return Library.rootOf(this).getContextProperty(name);
  }

  unload() {
    this._runtimeDisabled = true;
    this._disabledChanged(true);
    this.liveUpdate({});
    this.destroyHistory();
    this._loaded = false;
    this._applyChange = undefined;
  }
}

export class FlowLibrary extends FlowFolder {
  readonly _contextRoot: LibraryContextFlow;

  constructor(parent: Block = Root.instance, output?: FunctionOutput, property?: BlockProperty) {
    super(parent, output, property);
    this._library = property._name;
    this._contextRoot = this._createConstBlock('#context', (prop) => new LibraryContextFlow(this, null, prop))
      ._value as LibraryContextFlow;
    this._contextRoot._library = this._library;
    if (Library.rootOf(this)._storage) this._contextRoot._runtimeDisabled = true;
    this._contextRoot._disabledChanged(false);
  }

  createContextProperty(name: string): BlockProperty {
    return this.getContextProperty(name);
  }

  getContextProperty(name: string): BlockProperty {
    return this._contextRoot.getContextProperty(name);
  }
  _createConfig(field: string): BlockProperty {
    if (field in FlowLibraryConfigGenerators) {
      return new FlowLibraryConfigGenerators[field](this, field);
    } else {
      return new BlockConfig(this, field);
    }
  }
}

export class Root extends FlowFolder {
  private static _instance: Root = (function () {
    const root = new Root();
    globalFunctions.flow = root;
    return root;
  })();
  static get instance() {
    return this._instance;
  }

  static run() {
    this._instance._run();
  }

  static callLater(callback: () => void) {
    Resolver.callLater(callback);
    Root.instance._resolver.schedule();
  }

  /**
   * resolve recursively
   */

  static runAll(maxRound = 10) {
    this._instance.runAll(maxRound);
  }

  _resolver: Resolver;
  _storage: FlowStorage;
  readonly _libraryDescListeners = new Set<DescListener>();
  readonly _libraries: Record<string, Library> = Object.create(null);
  readonly _lifecycle = new FlowRuntime(this);

  start(options?: StartOptions) {
    return this._lifecycle.start(options);
  }
  stop(options?: UnloadOptions) {
    return this._lifecycle.stop(options);
  }
  enableLibrary(name: string, options?: {flows?: string[]}) {
    return this._lifecycle.enableLibrary(name, options);
  }
  getLibraryGraph() {
    return this._lifecycle.getLibraryGraph();
  }
  unloadLibrary(name: string) {
    return this._lifecycle.unloadLibrary(name);
  }
  retainLibraries(names: string[]) {
    return this._lifecycle.retainLibraries(names);
  }
  switchLibrary(name: string) {
    return this._lifecycle.switchLibrary(name);
  }
  setLibraryDependencies(name: string, dependencies: string[]) {
    return this._lifecycle.setLibraryDependencies(name, dependencies);
  }
  getLibraryMetadata(name: string) {
    if (!this._storage?.getLibraryMetadata) throw new Error('Storage does not support library metadata');
    return this._storage.getLibraryMetadata(name);
  }
  disableLibrary(name: string, options?: UnloadOptions & {cascade?: boolean}) {
    return this._lifecycle.disableLibrary(name, options);
  }
  loadFlow(ref: FlowRef) {
    return this._lifecycle.loadFlow(ref);
  }
  unloadFlow(ref: FlowRef, options?: UnloadOptions) {
    return this._lifecycle.unloadFlow(ref, options);
  }
  enableFlow(ref: FlowRef, options?: {persist?: boolean}) {
    return this._lifecycle.setEnabled(ref, true, options);
  }
  disableFlow(ref: FlowRef, options?: {persist?: boolean}) {
    return this._lifecycle.setEnabled(ref, false, options);
  }
  listFlows(library: string) {
    return this._lifecycle.listFlows(library);
  }
  listMainFlows() {
    return this._lifecycle.listMainFlows();
  }
  setAutoLoadModule(library: string, name: string, autoLoad: boolean) {
    return this._lifecycle.setAutoLoadModule(library, name, autoLoad);
  }
  setAutoLoadFlow(library: string, name: string, autoLoad: boolean) {
    return this._lifecycle.setAutoLoadFlow(library, name, autoLoad);
  }
  getFlowState(ref: FlowRef) {
    return this._lifecycle.getFlowState(ref);
  }

  getLoadedFlowRefs(library: string) {
    return this._lifecycle.getLoadedFlowRefs(library);
  }

  queueBlock(block: Runnable) {
    this._resolver.queueBlock(block);
  }

  async setStorage(storage: FlowStorage) {
    this._storage = storage;
    await storage.init(this);
  }

  // REFACTOR(design.md): MUST advance one deterministic serial delivery queue per runtime turn.
  _run = () => {
    this._resolver.run();
    this._resolver._queued = false;
    Event._uid.next();
    Resolver._executeFinalResolved();
    this._resolver._emitOutOfSync();
  };

  runAll(maxRound = 10) {
    for (let i = 0; i < maxRound; ++i) {
      if (this._resolver._queued) {
        this._run();
      } else {
        break;
      }
    }
  }

  _globalRoot: Flow;
  _tempRoot: Flow;

  constructor() {
    super(null);
    this._parent = this;
    this._library = '+#root';
    this._resolver = new Resolver((resolver: Resolver) => {
      resolver._queued = true;
      resolver._queueToRun = true;
      setTimeout(this._run, 0);
    });

    // Create the readonly top-level service flows. #global stores context and
    // #temp stores transient generated flows.
    this._globalRoot = this._createConstBlock('#global', (prop) => new GlobalBlock(this, this, prop))._value;
    // this._globalRoot.load({'#settings': {'#is': '#flow:settings'}});
    this._tempRoot = this._createConstBlock('#temp', (prop) => new ConstBlock(this, this._globalRoot, prop))._value;

    this._props.set('', new BlockConstConfig(this, '', this));
  }

  // REFACTOR(design.md): MUST install host-owned configuration and services before loading the saved graph.
  defineGlobal(name: string, data: DataMap): DefinedBlock {
    if (this._storage || this._globalRoot._loaded) throw new Error('Define global blocks before loading storage');
    if (!name.startsWith('^')) name = `^${name}`;
    if (!validateNodePath(name) || name === '^') throw new Error('Invalid global block name');
    return DefinedBlock.create(this._globalRoot, name, data);
  }

  // REFACTOR(design.md): MUST load saved extensions without replacing host-owned fields or starting their services.
  loadGlobal(data: DataMap, applyChange?: FlowLoader['applyChange']) {
    // preload the global settings before loading anything else
    updateGlobalSettings(new DataWrapper(data));
    // Storage initialization reads settings without starting executable content.
    if (this._storage) this._globalRoot._runtimeDisabled = true;
    this._globalRoot.load(data, null, applyChange);
  }

  createContextProperty(name: string): BlockProperty {
    return this.getContextProperty(name);
  }

  getContextProperty(name: string): BlockProperty {
    return this._globalRoot.getProperty(name);
  }

  addFlowFolder(path: string, loader?: FlowLoader, autoCreateFolder?: boolean): FlowFolder {
    let prop = this.queryProperty(path, true);
    if (!prop && autoCreateFolder) {
      // get the prop again
      const dot = path.lastIndexOf('.');
      if (dot < 0) return null;
      this.addFlowFolder(path.substring(0, dot), loader, true);
      prop = this.queryProperty(path, true);
    }
    if (!prop) {
      // invalid path
      return null;
    }
    if (prop._name.startsWith('+') && prop._block === this) {
      // folder with + under root is library
      if (prop._value instanceof FlowLibrary) {
        return prop._value;
      }
      const newLibrary = new FlowLibrary(prop._block, null, prop);

      prop.setValue(newLibrary);
      return newLibrary;
    }
    if (prop._value instanceof Block) {
      // invalid path
      return null;
    }
    if (!(prop._block instanceof FlowFolder)) {
      // can't create flow under a block or regular flow
      return null;
    }

    const explicitLoader = Boolean(loader);
    if (!loader && this._storage?.getFolderLoader) {
      loader = this._storage.getFolderLoader(path, prop);
    }

    let newGroup: FlowFolder;
    if (loader?.createFolder) {
      newGroup = loader.createFolder(path, prop);
    } else {
      newGroup = new FlowFolder(prop._block, null, prop);
    }
    newGroup._library = prop._block._flow._library;
    if (!explicitLoader && this._storage?.inited && this._storage.createFolder) {
      const created = this._storage.createFolder(path);
      if (created instanceof Promise) {
        newGroup.pendingCreate = created.catch((error) => {
          if (prop._value === newGroup) prop.setValue(undefined);
          throw error;
        });
        newGroup.pendingCreate.catch(voidFunction);
      }
    }
    prop.setValue(newGroup);
    return newGroup;
  }

  // REFACTOR(design.md): MUST migrate stored flow data before creating fixed-type block instances.
  addFlow(path?: string, data?: DataMap, loader?: FlowLoader, autoCreateFolder?: boolean, fromStorage = false): Flow {
    if (!path) {
      path = Block.nextUid();
    }
    let prop = this.queryProperty(path, true);
    if (!prop && autoCreateFolder) {
      // get the prop again
      const parentPath = path.substring(0, path.lastIndexOf('.'));
      this.addFlowFolder(
        parentPath,
        fromStorage ? (this._storage?.getFolderLoader?.(parentPath, null) ?? {}) : loader,
        autoCreateFolder
      );
      prop = this.queryProperty(path, true);
    }
    if (!prop || prop._value instanceof Block) {
      // invalid path
      return null;
    }
    if (!(prop._block instanceof FlowFolder)) {
      // can't create flow under a block or regular flow
      return null;
    }

    if (!loader && this._storage) {
      loader = this._storage.getFlowLoader(path, prop);
    }
    let newFlow: Flow;
    let funcModule: FunctionModule;
    const flowModulePath = parseFlowModulePath(path);
    if (loader?.createFlow) {
      newFlow = loader.createFlow(path, prop);
    } else if (flowModulePath) {
      newFlow = new FlowModule(prop._block, null, prop);
      funcModule = Library.getLibrary(flowModulePath[0], this).getModule(flowModulePath[1], false);
      funcModule.flow = newFlow;
    } else {
      newFlow = new Flow(prop._block, null, prop);
    }

    // const propValue = prop._value;
    // if (Array.isArray(propValue) && propValue.length === 3 && propValue.every((val) => typeof val === 'number')) {
    //   // overwrite @b-xyw value from parent flow
    //   data = {...data, '@b-xyw': propValue};
    // }
    if (loader) {
      if (!data) {
        data = {};
      }
      newFlow.load(data, null, loader.applyChange, loader.onStateChange, undefined, funcModule);
      if (!fromStorage && this._storage?.inited && Object.keys(data).length) {
        const saved = newFlow.applyChange();
        if (saved instanceof Promise) {
          newFlow.pendingCreate = saved.then(
            () => {},
            (error) => {
              if (prop._value === newFlow) prop.setValue(undefined);
              throw error;
            }
          );
          newFlow.pendingCreate.catch(voidFunction);
        }
      }
    } else {
      newFlow.load(data, null, undefined, undefined, undefined, funcModule);
    }
    prop.setValue(newFlow);
    if (flowModulePath) {
      const libraryScope = Library.getLibrary(flowModulePath[0], this);
      libraryScope._modules[flowModulePath[1]] = funcModule as LibraryFunctionModule;
      (funcModule as LibraryFunctionModule).setAvailable(libraryScope._enabled && !newFlow._disabled);
      if (this._storage && !fromStorage) {
        this._lifecycle.trackFlow(
          {library: flowModulePath[0].slice(1), kind: 'module', name: flowModulePath[1]},
          newFlow
        );
      }
    }
    if (this._storage && !fromStorage && !flowModulePath) {
      const parts = path.split('.');
      const library = path.startsWith('+') ? parts.shift().slice(1) : '#root';
      this._lifecycle.trackFlow({library, kind: 'flow', name: parts.join('.')}, newFlow);
    }
    return newFlow;
  }

  destroy() {
    void this.stop({discardChanges: true});
    super.destroy();
  }

  addFlowModule(libraryId: string, moduleName: string): FlowModule {
    const path = libraryId === '+#root' ? `:${moduleName}` : `${libraryId}.:${moduleName}`;
    const prop = this.queryProperty(path, true);
    if (!prop || prop._value instanceof Block) {
      return prop?._value instanceof FlowModule ? prop._value : null;
    }

    const flow = new FlowModule(prop._block, null, prop);
    prop.setValue(flow);
    return flow;
  }

  deleteFlow(path: string) {
    const prop = this.queryProperty(path, false);
    if (prop?._value instanceof Flow) {
      const flow = prop._value;
      const deleted =
        flow instanceof FlowFolder && this._storage?.deleteFolder
          ? this._storage.deleteFolder(path)
          : this._storage?.delete(path);
      if (deleted instanceof Promise) {
        return deleted.then(() => {
          if (!this._destroyed && !flow._destroyed && prop._value === flow) prop.setValue(undefined);
        });
      }
      if (!this._destroyed && !flow._destroyed && prop._value === flow) prop.setValue(undefined);
    }
  }

  save(): DataMap {
    // not allowed
    return null;
  }

  load(map: DataMap, funcId?: string, applyChange?: FlowLoader['applyChange']) {
    // not allowed
    return false;
  }

  liveUpdate(map: DataMap) {
    // not allowed
  }
}
