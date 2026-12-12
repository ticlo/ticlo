import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {Flow, Root} from '@ticlo/core';
import {MemoryFlowStorage} from '@ticlo/core/block/MemoryFlowStorage.ts';
import {
  MAX_STORED_RECENT_FLOWS,
  MAX_VISIBLE_RECENT_FLOWS,
  listVisibleRecentFlows,
  parseRecentFlowRef,
  readRecentFlows,
  recentFlowRef,
  recentHostKey,
  recentStorageKey,
  recordRecentFlow,
} from './recent-flows.ts';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => [...store.keys()][index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
  };
}

describe('recentHostKey', () => {
  it('normalizes host URLs and falls back to static storage key', () => {
    expect(recentHostKey('HTTP://Example.com:8010/ticlo///')).toBe('http://example.com:8010/ticlo');
    expect(recentHostKey('http://127.0.0.1:8010/')).toBe('http://127.0.0.1:8010');
    expect(recentHostKey('http://127.0.0.1:8011/')).not.toBe(recentHostKey('http://127.0.0.1:8010/'));
    expect(recentHostKey('/ticlo', 'http://localhost:5476/dataflow.html')).toBe('http://localhost:5476/ticlo');
    expect(recentHostKey(null, 'http://localhost:5476/dataflow.html')).toBe('http://localhost:5476/storage');
    expect(recentHostKey('', 'http://localhost:5476/designer.html')).toBe('http://localhost:5476/storage');
    expect(recentHostKey(undefined, undefined)).toBe('static');
  });
});

describe('recentFlowRef', () => {
  let root: Root;

  beforeEach(async () => {
    root = new Root();
    const storage = new MemoryFlowStorage();
    await storage.saveLibraryMetadata('#root', {});
    await storage.saveLibraryMetadata('main', {});
    await root.setStorage(storage);
    await root.start({'#root': {}, 'main': {}});
  });

  afterEach(async () => {
    await root.stop({discardChanges: true});
    root.destroy();
  });

  it('accepts file-backed flows, modules, and library context', () => {
    root.addFlow('rootFlow', {'#is': ''});
    root.addFlow('dir.nested', {'#is': ''}, undefined, true);
    root.addFlow('+main.page', {'#is': 'flow:main'});
    root.addFlow('+main.sub.page', {'#is': 'flow:main'}, undefined, true);
    root.addFlow(':rootMod', {'#is': ''});
    root.addFlow('+main.:libMod', {'#is': ''});

    expect(recentFlowRef(root, 'rootFlow')).toEqual({library: '#root', kind: 'flow', name: 'rootFlow'});
    expect(recentFlowRef(root, 'dir.nested')).toEqual({library: '#root', kind: 'flow', name: 'dir.nested'});
    expect(recentFlowRef(root, '+main.page')).toEqual({library: 'main', kind: 'flow', name: 'page'});
    expect(recentFlowRef(root, '+main.sub.page')).toEqual({library: 'main', kind: 'flow', name: 'sub.page'});
    expect(recentFlowRef(root, ':rootMod')).toEqual({library: '#root', kind: 'module', name: 'rootMod'});
    expect(recentFlowRef(root, '+main.:libMod')).toEqual({library: 'main', kind: 'module', name: 'libMod'});
    expect(recentFlowRef(root, '+main.#context')).toEqual({library: 'main', kind: 'flow', name: '#context'});
  });

  it('rejects #global, #temp, folders, libraries, blocks, and nested subflows', () => {
    const flow = root.addFlow('+main.page', {'#is': ''}, undefined, true);
    root.addFlow('+main.dir.child', {'#is': ''}, undefined, true);

    const block = flow.createBlock('block1');
    const block2 = flow.createBlock('block2');

    const sub = new Flow(flow, null, flow.getProperty('subFlow'));
    flow.getProperty('subFlow').setValue(sub);

    const worker = new Flow(block2, null, block2.getProperty('#edit-use'));
    block2.getProperty('#edit-use').setValue(worker);

    root._tempRoot.createBlock('#edit-fn');

    expect(recentFlowRef(root, '#global')).toBeNull();
    expect(recentFlowRef(root, '#temp')).toBeNull();
    expect(recentFlowRef(root, '#temp.#edit-fn')).toBeNull();
    expect(recentFlowRef(root, '+main')).toBeNull();
    expect(recentFlowRef(root, '+main.dir')).toBeNull();
    expect(recentFlowRef(root, '+main.page.block1')).toBeNull();
    expect(recentFlowRef(root, '+main.page.subFlow')).toBeNull();
    expect(recentFlowRef(root, '+main.page.block2.#edit-use')).toBeNull();
    expect(parseRecentFlowRef('')).toBeNull();
    expect(parseRecentFlowRef('#global')).toBeNull();
  });
});

describe('recent flow persistence and library filtering', () => {
  let root: Root;

  beforeEach(async () => {
    vi.stubGlobal('localStorage', createMemoryStorage());
    root = new Root();
    const storage = new MemoryFlowStorage();
    await storage.saveLibraryMetadata('main', {});
    await storage.saveLibraryMetadata('dep', {});
    await storage.saveLibraryMetadata('app', {dependencies: ['dep']});
    await storage.saveLibraryMetadata('other', {});
    await root.setStorage(storage);
    await root.start({main: {}});
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    await root.stop({discardChanges: true});
    root.destroy();
  });

  it('isolates history per host, keeps MRU order, deduplicates, and enforces cap', () => {
    const hostA = recentHostKey('http://localhost:8010');
    const hostB = recentHostKey('http://localhost:8011');

    for (let i = 0; i < MAX_STORED_RECENT_FLOWS + 5; ++i) {
      const path = `+main.flow${i}`;
      root.addFlow(path, {'#is': ''});
      expect(recordRecentFlow(hostA, root, path)).toBe(true);
    }

    const storedA = readRecentFlows(hostA);
    expect(storedA).toHaveLength(MAX_STORED_RECENT_FLOWS);
    expect(storedA[0]).toBe(`+main.flow${MAX_STORED_RECENT_FLOWS + 4}`);
    expect(storedA).not.toContain('+main.flow0');

    expect(recordRecentFlow(hostA, root, '+main.flow10')).toBe(true);
    expect(readRecentFlows(hostA)[0]).toBe('+main.flow10');
    expect(readRecentFlows(hostA)).toHaveLength(MAX_STORED_RECENT_FLOWS);

    root.addFlow('+main.onlyB', {'#is': ''});
    expect(recordRecentFlow(hostB, root, '+main.onlyB')).toBe(true);
    expect(readRecentFlows(hostB)).toEqual(['+main.onlyB']);
    expect(readRecentFlows(hostA)).not.toContain('+main.onlyB');

    expect(listVisibleRecentFlows(hostA, root)).toHaveLength(MAX_VISIBLE_RECENT_FLOWS);
  });

  it('filters out unloaded libraries without deleting history and includes open dependencies', async () => {
    const host = recentHostKey('http://localhost:8010');
    root.addFlow('+main.m1', {'#is': ''});
    recordRecentFlow(host, root, '+main.m1');

    await root.enableLibrary('other');
    root.addFlow('+other.o1', {'#is': ''});
    recordRecentFlow(host, root, '+other.o1');

    await root.enableLibrary('app');
    root.addFlow('+dep.d1', {'#is': ''});
    recordRecentFlow(host, root, '+dep.d1');

    expect(listVisibleRecentFlows(host, root).map((item) => item.path)).toEqual(['+dep.d1', '+other.o1', '+main.m1']);

    await root.unloadLibrary('other');
    expect(listVisibleRecentFlows(host, root).map((item) => item.path)).toEqual(['+dep.d1', '+main.m1']);
    expect(readRecentFlows(host)).toEqual(['+dep.d1', '+other.o1', '+main.m1']);

    await root.enableLibrary('other');
    expect(listVisibleRecentFlows(host, root).map((item) => item.path)).toEqual(['+dep.d1', '+other.o1', '+main.m1']);
  });

  it('handles corrupted JSON and unavailable localStorage gracefully', () => {
    const host = recentHostKey('http://localhost:8020');
    localStorage.setItem(recentStorageKey(host), '{broken');
    expect(readRecentFlows(host)).toEqual([]);

    localStorage.setItem(recentStorageKey(host), JSON.stringify([null, '#global', '+main.ok', '+main.ok', 123]));
    expect(readRecentFlows(host)).toEqual(['+main.ok']);

    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    });
    const fallbackHost = recentHostKey('http://localhost:8030');
    root.addFlow('+main.mem', {'#is': ''});
    expect(recordRecentFlow(fallbackHost, root, '+main.mem')).toBe(true);
    expect(readRecentFlows(fallbackHost)).toEqual(['+main.mem']);
  });
});
