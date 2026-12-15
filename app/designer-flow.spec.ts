import {createElement} from 'react';
import {Flow, FlowFolder, MemoryFlowStorage, Root, globalFunctions, type DataMap} from '@ticlo/core';
import {FlowTestCase} from '@ticlo/test';
import {StorageError, type FileEntry} from '@ticlo/core/storage/FileAccess.ts';
import {FlowEditor} from '@ticlo/core/worker/FlowEditor.ts';
import {WorkerFunctionGen} from '@ticlo/core/worker/WorkerFunctionGen.ts';
import {metaKey} from '@ticlo/react/comp/Component.tsx';
import {BROWSER_LOCAL_LIBRARY} from '@ticlo/remote-storage';
import {pageFlowPath} from './flow-path.ts';
import {STATIC_EXAMPLES_LIBRARY, isReactComponent, startStaticDesigner, usesDesignerStage} from './designer-flow.ts';

class StaticMemoryStorage extends MemoryFlowStorage {
  addLibrary(name: string, flows: Record<string, DataMap> = {}) {
    this.libraries.set(name, {});
    for (const [flowName, data] of Object.entries(flows)) {
      this.saveFlow(null, data, `+${name}.${flowName}`);
    }
  }

  async getFileInfo(path: string): Promise<FileEntry> {
    if (!this.libraries.has(path)) {
      throw new StorageError('File not found', 'not-found');
    }
    return {path, name: path, type: 'folder'};
  }
}

it('routes pages and empty flows to Designer and flows with existing child blocks to Dataflow', () => {
  const root = new Root();
  try {
    const flow = root.addFlow('test', {value: 42});
    expect(usesDesignerStage(flow)).toBe(true);

    flow.createBlock('calculation').setValue('#is', 'add');
    expect(usesDesignerStage(flow)).toBe(false);

    flow.createBlock('#main').setValue('#is', 'react:vertical');
    expect(usesDesignerStage(flow)).toBe(true);

    const emptyTestCase = root.addFlow('emptyTestCase', undefined, {
      createFlow: (_path, prop) => new FlowTestCase(prop._block, prop, 0),
    });
    expect(usesDesignerStage(emptyTestCase)).toBe(true);

    const logicTestCase = root.addFlow(
      'logicTestCase',
      {add: {'#is': 'add', '0': 1, '1': 2}},
      {createFlow: (_path, prop) => new FlowTestCase(prop._block, prop, 0)}
    );
    expect(usesDesignerStage(logicTestCase)).toBe(false);

    const uiTestCase = root.addFlow(
      'uiTestCase',
      {'#main': {'#is': 'react:vertical'}, 'assert': {'#is': 'test:assert'}},
      {createFlow: (_path, prop) => new FlowTestCase(prop._block, prop, 0)}
    );
    expect(usesDesignerStage(uiTestCase)).toBe(true);
  } finally {
    root.destroy();
  }
});

it('ignores a reference to a block owned by another flow when checking for child blocks', () => {
  const root = new Root();
  try {
    const other = root.addFlow('other', {calculation: {'#is': 'add'}});
    const flow = root.addFlow('test');
    flow.setBinding('reference', '##.other.calculation');
    expect(flow.getValue('reference')).toBe(other.getValue('calculation'));
    expect(usesDesignerStage(flow)).toBe(true);
  } finally {
    root.destroy();
  }
});

describe('usesDesignerStage for flow:editor and flow:worker', () => {
  const reactCompId = 'test:designer-flow-react-comp';
  const reactMetaId = 'test:designer-flow-react-meta';
  const reactSvgId = 'test:designer-flow-react-svg';
  const addonId = 'test:designer-flow-ui-addon';

  beforeEach(() => {
    globalFunctions.addFactory(null, {id: reactCompId, name: 'react-comp', tags: ['react-comp'], properties: []});
    globalFunctions.addFactory(null, {id: reactMetaId, name: 'react-meta', properties: []}, undefined, undefined, {
      meta: {[metaKey]: (): null => null},
    });
    globalFunctions.addFactory(null, {id: reactSvgId, name: 'react-svg', tags: ['react-svg'], properties: []});
    globalFunctions.addFactory(null, {id: addonId, name: 'ui-addon', tags: ['ui-addon'], properties: []});
  });

  afterEach(() => {
    globalFunctions.delete(reactCompId);
    globalFunctions.delete(reactMetaId);
    globalFunctions.delete(reactSvgId);
    globalFunctions.delete(addonId);
  });

  it('routes FlowEditor to Designer only when #main is a React component', () => {
    const root = new Root();
    try {
      const flow = root.addFlow('host');
      WorkerFunctionGen.registerType(
        {
          '#is': '',
          '#desc': {tags: ['react-comp']},
          '#main': {'#is': reactCompId},
          '#outputs': {'#is': '', '~#return': '##.#main'},
        },
        {id: ':customWidget', name: 'customWidget'},
        undefined,
        flow.getFuncModule()
      );

      // Empty or #inputs/#outputs-only FlowEditor -> Dataflow
      const emptyEditor = FlowEditor.create(flow, '#edit-empty', {'#is': ''});
      expect(usesDesignerStage(emptyEditor)).toBe(false);

      const ioOnlyEditor = FlowEditor.create(flow, '#edit-io', {
        '#is': '',
        '#inputs': {'#is': ''},
        '#outputs': {'#is': ''},
      });
      expect(usesDesignerStage(ioOnlyEditor)).toBe(false);

      // Non-React #main -> Dataflow
      const addEditor = FlowEditor.create(flow, '#edit-add', {'#is': '', '#main': {'#is': 'add'}});
      expect(usesDesignerStage(addEditor)).toBe(false);

      const untypedEditor = FlowEditor.create(flow, '#edit-untyped', {'#is': '', '#main': {'#is': ''}});
      expect(usesDesignerStage(untypedEditor)).toBe(false);

      const addonEditor = FlowEditor.create(flow, '#edit-addon', {'#is': '', '#main': {'#is': addonId}});
      expect(usesDesignerStage(addonEditor)).toBe(false);

      const scalarMainEditor = FlowEditor.create(flow, '#edit-scalar', {'#is': ''});
      scalarMainEditor.setValue('#main', 'not a component');
      expect(usesDesignerStage(scalarMainEditor)).toBe(false);

      // React #main variants -> Designer
      const tagCompEditor = FlowEditor.create(flow, '#edit-comp', {'#is': '', '#main': {'#is': reactCompId}});
      expect(usesDesignerStage(tagCompEditor)).toBe(true);

      const metaCompEditor = FlowEditor.create(flow, '#edit-meta', {'#is': '', '#main': {'#is': reactMetaId}});
      expect(usesDesignerStage(metaCompEditor)).toBe(true);

      const svgEditor = FlowEditor.create(flow, '#edit-svg', {'#is': '', '#main': {'#is': reactSvgId}});
      expect(usesDesignerStage(svgEditor)).toBe(true);

      const localWorkerEditor = FlowEditor.create(flow, '#edit-local', {
        '#is': '',
        '#main': {'#is': ':customWidget'},
      });
      expect(usesDesignerStage(localWorkerEditor)).toBe(true);

      const jsxEditor = FlowEditor.create(flow, '#edit-jsx', {'#is': ''});
      jsxEditor.setValue('#main', createElement('div'));
      expect(usesDesignerStage(jsxEditor)).toBe(true);
      expect(isReactComponent(jsxEditor.getValue('#main'))).toBe(true);
    } finally {
      root.destroy();
    }
  });

  it('routes running WorkerFlow (flow:worker) to Designer only when #main is a React component', () => {
    const root = new Root();
    try {
      const flow = root.addFlow('workerHost');
      WorkerFunctionGen.registerType(
        {'#is': '', '#main': {'#is': reactCompId}, '#outputs': {'#is': '', '~#return': '##.#main'}},
        {id: ':reactWorker', name: 'reactWorker'},
        undefined,
        flow.getFuncModule()
      );
      WorkerFunctionGen.registerType(
        {'#is': '', 'calc': {'#is': 'add', '0': 1, '1': 2}},
        {id: ':logicWorker', name: 'logicWorker'},
        undefined,
        flow.getFuncModule()
      );
      WorkerFunctionGen.registerType(
        {'#is': '', '#main': {'#is': 'add'}},
        {id: ':nonReactMainWorker', name: 'nonReactMainWorker'},
        undefined,
        flow.getFuncModule()
      );

      const reactBlk = flow.createBlock('rw');
      reactBlk.setValue('#is', ':reactWorker');
      const logicBlk = flow.createBlock('lw');
      logicBlk.setValue('#is', ':logicWorker');
      const nonReactMainBlk = flow.createBlock('nrw');
      nonReactMainBlk.setValue('#is', ':nonReactMainWorker');
      root.runAll();

      expect(usesDesignerStage(reactBlk.getValue('#worker'))).toBe(true);
      expect(usesDesignerStage(logicBlk.getValue('#worker'))).toBe(false);
      expect(usesDesignerStage(nonReactMainBlk.getValue('#worker'))).toBe(false);
    } finally {
      root.destroy();
    }
  });
});

describe('startStaticDesigner', () => {
  it('opens BrowserLocal and static examples with BrowserLocal as default when project is unspecified', async () => {
    const storage = new StaticMemoryStorage();
    storage.addLibrary(BROWSER_LOCAL_LIBRARY);
    storage.addLibrary(STATIC_EXAMPLES_LIBRARY, {'ui.table': {'#is': '', '#main': {'#is': 'react:absolute'}}});
    const root = new Root();
    try {
      const params = new URLSearchParams();
      const result = await startStaticDesigner(root, storage, params, pageFlowPath(params));
      expect(result).toEqual({
        project: BROWSER_LOCAL_LIBRARY,
        initialFlow: `+${BROWSER_LOCAL_LIBRARY}.designer-example`,
      });
      expect(root.getLibraryGraph().roots).toEqual([BROWSER_LOCAL_LIBRARY, STATIC_EXAMPLES_LIBRARY]);
      expect(root.queryValue(`+${BROWSER_LOCAL_LIBRARY}`)).toBeInstanceOf(FlowFolder);
      expect(root.queryValue(`+${STATIC_EXAMPLES_LIBRARY}`)).toBeInstanceOf(FlowFolder);
      expect(root.queryValue(`+${BROWSER_LOCAL_LIBRARY}.designer-example`)).toBeInstanceOf(Flow);
      expect(root.queryValue(`+${STATIC_EXAMPLES_LIBRARY}.ui.table`)).toBeUndefined();
    } finally {
      await root.stop({discardChanges: true});
      root.destroy();
    }
  });

  it('keeps both BrowserLocal and examples open when project or path is specified', async () => {
    const storage = new StaticMemoryStorage();
    storage.addLibrary(BROWSER_LOCAL_LIBRARY);
    storage.addLibrary(STATIC_EXAMPLES_LIBRARY, {'ui.table': {'#is': '', '#main': {'#is': 'react:absolute'}}});
    storage.addLibrary('custom');

    const root1 = new Root();
    try {
      const params = new URLSearchParams('defaultLib=custom');
      const result = await startStaticDesigner(root1, storage, params, pageFlowPath(params));
      expect(result).toEqual({project: 'custom'});
      expect(root1.getLibraryGraph().roots).toEqual([BROWSER_LOCAL_LIBRARY, STATIC_EXAMPLES_LIBRARY, 'custom']);
    } finally {
      await root1.stop({discardChanges: true});
      root1.destroy();
    }

    const root2 = new Root();
    try {
      const params = new URLSearchParams('path=examples/ui/table');
      const result = await startStaticDesigner(root2, storage, params, pageFlowPath(params));
      expect(result).toEqual({
        project: STATIC_EXAMPLES_LIBRARY,
        initialFlow: `+${STATIC_EXAMPLES_LIBRARY}.ui.table`,
      });
      expect(root2.getLibraryGraph().roots).toEqual([BROWSER_LOCAL_LIBRARY, STATIC_EXAMPLES_LIBRARY]);
      expect(root2.queryValue(`+${STATIC_EXAMPLES_LIBRARY}.ui.table`)).toBeInstanceOf(Flow);
    } finally {
      await root2.stop({discardChanges: true});
      root2.destroy();
    }
  });

  it('treats an empty defaultLib parameter as unspecified and starts cleanly when examples is absent', async () => {
    const storage = new StaticMemoryStorage();
    storage.addLibrary(BROWSER_LOCAL_LIBRARY);
    const root = new Root();
    try {
      const params = new URLSearchParams('defaultLib=');
      const result = await startStaticDesigner(root, storage, params, pageFlowPath(params));
      expect(result).toEqual({
        project: BROWSER_LOCAL_LIBRARY,
        initialFlow: `+${BROWSER_LOCAL_LIBRARY}.designer-example`,
      });
      expect(root.getLibraryGraph().roots).toEqual([BROWSER_LOCAL_LIBRARY]);
      expect(root.queryValue(`+${BROWSER_LOCAL_LIBRARY}.designer-example`)).toBeInstanceOf(Flow);
    } finally {
      await root.stop({discardChanges: true});
      root.destroy();
    }
  });
});
