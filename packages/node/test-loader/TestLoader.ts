import Path from 'path';
import Fs from 'fs';
import {BlockProperty, DataMap, decode, Flow, Root} from '@ticlo/core';
import {FlowLoader, FlowState} from '@ticlo/core/block/Flow.ts';
import {FlowTestGroup} from '@ticlo/test';
import {FlowTestCase} from '@ticlo/test';
import {TestFileStorage, FlowIOTask} from './TestFileStorage.ts';

interface TestLoaderOptions {
  timeout?: number;
  onDemandLoad?: boolean;
  ignoreFolders?: string[];
}

export class TestLoader extends TestFileStorage {
  flowToPathMap = new Map<string, string>();
  private readonly onDemandGeneration = new WeakMap<Flow, number>();
  timeout: number;
  onDemandLoad: boolean;
  ignoreFolders: string[];
  constructor(map: ([string, string] | string)[], options?: TestLoaderOptions) {
    super();
    this.timeout = options?.timeout ?? 5000;
    this.onDemandLoad = Boolean(options?.onDemandLoad);
    this.ignoreFolders = options?.ignoreFolders ?? ['i18n'];
    for (const item of map) {
      let path: string;
      let flow: string;
      if (Array.isArray(item)) {
        [path, flow] = item;
      } else {
        path = item;
        flow = path.split('/').pop();
      }
      path = Path.resolve(path);
      this.flowToPathMap.set(flow, path);
    }
  }
  getTask(name: string): FlowIOTask {
    const nameParts = name.split('.');
    if (nameParts[0] !== 'tests' || nameParts.length < 3 || !this.flowToPathMap.has(nameParts[1])) {
      throw new Error('trying to save/load an invalid test path');
    }
    const pkgDir = this.flowToPathMap.get(nameParts[1])!;
    const rest = nameParts.slice(2);
    const flowName = rest.pop()!;

    let splitIndex = 0;
    for (let i = 1; i <= rest.length; ++i) {
      const seg = rest[i - 1];
      if (seg === 'tests' || seg.startsWith('.') || seg.startsWith('__')) {
        break;
      }
      const candidate = Path.join(pkgDir, ...rest.slice(0, i));
      if (Fs.existsSync(candidate) && Fs.statSync(candidate).isDirectory()) {
        splitIndex = i;
      } else {
        break;
      }
    }

    const specDir = Path.join(pkgDir, ...rest.slice(0, splitIndex), 'tests', ...rest.slice(splitIndex));
    const basePath = Path.join(specDir, flowName);

    if (this.tasks[name]) {
      return this.tasks[name];
    } else {
      if (!Fs.existsSync(specDir)) {
        Fs.mkdirSync(specDir, {recursive: true});
      }
      let filePath = `${basePath}.ticlo`;
      if (!Fs.existsSync(filePath) && Fs.existsSync(`${basePath}.node.ticlo`)) {
        filePath = `${basePath}.node.ticlo`;
      } else if (
        flowName.endsWith('_node') &&
        !Fs.existsSync(filePath) &&
        Fs.existsSync(`${basePath.slice(0, -5)}.node.ticlo`)
      ) {
        filePath = `${basePath.slice(0, -5)}.node.ticlo`;
      }
      const task = new FlowIOTask(this, name, filePath);
      this.tasks[name] = task;
      return task;
    }
  }
  saveFlow(flow: Flow | null, data: DataMap | null, key: string) {
    if (flow?._disabled) {
      console.log(`unable to save disabled flow: ${key}`);
      return;
    }
    return super.saveFlow(flow, data, key);
  }

  getFlowLoader(key: string, prop: BlockProperty): FlowLoader {
    if (prop == null || prop._block instanceof FlowTestGroup) {
      return {
        createFlow: (path: string, p: BlockProperty) => {
          const testCase = new FlowTestCase(p._block, p, this.timeout, p._block as FlowTestGroup);
          if (!this.inited) {
            // test cases created during initialization should not start all at same time
            testCase.updateValue('#disabled', true);
          }
          return testCase;
        },
        applyChange: (flow: Flow) => {
          const data = flow.save();
          this.saveFlow(null, data, key);
          return data;
        },
        onStateChange: (flow: Flow, state: FlowState) => this.flowStateChanged(flow, key, state),
      };
    }
    return {};
  }
  async flowStateChanged(flow: Flow, key: string, state: FlowState) {
    if (this.onDemandLoad) {
      const generation = (this.onDemandGeneration.get(flow) ?? 0) + 1;
      this.onDemandGeneration.set(flow, generation);
      switch (state) {
        case FlowState.enabled: {
          const runtimeDisabled = flow.getValue('#disabled');
          const task = this.getTask(key);
          try {
            const str = await task.read();
            if (
              this.onDemandGeneration.get(flow) !== generation ||
              flow._disabled ||
              flow.isDestroyed() ||
              flow._prop?._value !== flow
            ) {
              break;
            }
            const data = decode(str);
            const onStateChange = flow._onStateChange;
            flow._onStateChange = undefined;
            try {
              flow._loaded = false;
              flow.loadData(data);
              flow.updateValue('#disabled', runtimeDisabled);
            } finally {
              flow._onStateChange = onStateChange;
            }
          } catch (err) {
            console.log(`failed to load test:${task.path} ${err.toString()}`);
          }
          break;
        }
        case FlowState.disabled: {
          // Unload the test body while preserving the local disabled setting.
          // Clearing #disabled here would immediately re-enable and reload it.
          flow.liveUpdate({'#disabled': flow.getValue('#disabled')});
          break;
        }
      }
    }
  }
  init(root: Root): void {
    const testGroupLoader = {
      createFolder: (path: string, p: BlockProperty) =>
        new FlowTestGroup(p._block, p, this.timeout, p._block instanceof FlowTestGroup ? p._block : null),
    };

    const flowFiles: string[] = [];
    // let functionFiles: string[] = [];

    const loadSpecDir = (curDir: string, curBlockPath: string) => {
      for (const entry of Fs.readdirSync(curDir, {withFileTypes: true})) {
        if (entry.name.startsWith('.') || entry.name.startsWith('#') || entry.name.startsWith('__')) {
          continue;
        }
        const entryPath = Path.join(curDir, entry.name);
        if (entry.isDirectory()) {
          const subBlockPath = `${curBlockPath}.${entry.name}`;
          root.addFlowFolder(subBlockPath, testGroupLoader);
          loadSpecDir(entryPath, subBlockPath);
        } else if (entry.isFile() && entry.name.endsWith('.ticlo') && !entry.name.endsWith('.browser.ticlo')) {
          try {
            let data = {};
            if (!this.onDemandLoad) {
              data = decode(Fs.readFileSync(entryPath, 'utf8'));
            }
            let name: string;
            if (entry.name.endsWith('.node.ticlo')) {
              const base = entry.name.slice(0, -'.node.ticlo'.length);
              name = Fs.existsSync(Path.join(curDir, `${base}.ticlo`)) ? `${base}_node` : base;
            } else {
              name = entry.name.slice(0, -'.ticlo'.length);
            }
            const blockPath = `${curBlockPath}.${name}`;
            root.addFlow(blockPath, data, this.getFlowLoader(blockPath, null));
          } catch (e) {
            console.log(`failed to load test:${entry.name} ${e.toString()}`);
          }
        }
      }
    };
    const loadSpec = (dir: string, parentBlockPath: string) => {
      const specDir = Path.join(dir, 'tests');
      if (Fs.existsSync(specDir)) {
        const stat = Fs.statSync(specDir);
        if (stat.isDirectory()) {
          loadSpecDir(specDir, parentBlockPath);
        }
      }
    };
    const iterateDir = (dir: string, blockPath: string) => {
      root.addFlowFolder(blockPath, testGroupLoader);
      for (const file of Fs.readdirSync(dir)) {
        if (file.includes('.')) {
          continue;
        }
        const path = Path.join(dir, file);
        const stat = Fs.statSync(path);
        if (stat.isDirectory()) {
          if (file !== 'tests' && !file.startsWith('__') && !this.ignoreFolders.includes(file)) {
            iterateDir(path, `${blockPath}.${file}`);
          }
        }
      }
      loadSpec(dir, blockPath);
    };
    root.addFlowFolder('tests', testGroupLoader);
    for (const [flow, path] of this.flowToPathMap) {
      iterateDir(path, `tests.${flow}`);
    }
    this.inited = true;
  }
}
