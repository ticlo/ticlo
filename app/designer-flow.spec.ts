import {Flow, FlowFolder, MemoryFlowStorage, Root, type DataMap} from '@ticlo/core';
import {StorageError, type FileEntry} from '@ticlo/core/storage/FileAccess.ts';
import {BROWSER_LOCAL_LIBRARY} from '@ticlo/remote-storage';
import {pageFlowPath} from './flow-path.ts';
import {STATIC_EXAMPLES_LIBRARY, startStaticDesigner, usesDesignerStage} from './designer-flow.ts';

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
