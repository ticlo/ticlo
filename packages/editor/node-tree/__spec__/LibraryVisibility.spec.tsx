import React from 'react';
import {simulate} from 'simulate-event';
import {afterEach, expect, it} from 'vitest';
import {Root} from '@ticlo/core';
import {MemoryFlowStorage} from '@ticlo/core/block/MemoryFlowStorage.ts';
import {makeLocalConnection} from '@ticlo/core/connect/LocalConnection.ts';
import type {ClientConnection} from '@ticlo/core/connect/ClientConnection.ts';
import {shouldHappen} from '@ticlo/core/util/test-util.ts';
import {loadTemplate, removeLastTemplate} from '../../util/test-util.ts';
import {initEditor} from '../../index.ts';
import {NodeTree} from '../NodeTree.tsx';
import {NodeTreeItem} from '../NodeRenderer.tsx';

let root: Root;
let client: ClientConnection;
afterEach(async () => {
  removeLastTemplate();
  client?.destroy();
  await root?.stop({discardChanges: true});
  root?.destroy();
});

it('hides unloaded libraries while retaining shared dependencies', async () => {
  root = new Root();
  const storage = new MemoryFlowStorage();
  await storage.saveLibraryMetadata('main', {dependencies: ['shared']});
  await storage.saveLibraryMetadata('other', {dependencies: ['shared']});
  await storage.saveLibraryMetadata('shared', {});
  await root.setStorage(storage);
  await root.start({main: {}});
  await root.enableLibrary('other');
  [, client] = makeLocalConnection(root);
  const [, element] = loadTemplate(
    <NodeTree conn={client} basePaths={['']} hideRoot style={{width: 500, height: 500}} />,
    'editor'
  );
  await shouldHappen(() => element.textContent.includes('+main') && element.textContent.includes('+other'));

  await root.retainLibraries(['other']);
  client.childrenChangeStream().dispatch({path: ''});
  await shouldHappen(() => !element.textContent.includes('+main') && element.textContent.includes('+shared'));
  expect(element.textContent).toContain('+other');
});

it('keeps nested folders expanded when loading a stored flow and retains its data after unloading', async () => {
  await initEditor();
  root = new Root();
  const storage = new MemoryFlowStorage();
  await storage.saveLibraryMetadata('main', {autoLoadFlows: []});
  const path = '+main.folder.nested.entry';
  const flow = {library: 'main', kind: 'flow', name: 'folder.nested.entry'} as const;
  storage.saveFlow(null, {value: 1}, path);
  await root.setStorage(storage);
  await root.start({main: {}});
  [, client] = makeLocalConnection(root);
  let tree: NodeTree;
  const [, element] = loadTemplate(
    <NodeTree
      ref={(value) => {
        tree = value;
      }}
      conn={client}
      basePaths={['']}
      hideRoot
      showStoredFlows
      expandPaths={['+main']}
      style={{width: 500, height: 500}}
    />,
    'editor'
  );

  const storedRow = (name: string) =>
    [...element.querySelectorAll<HTMLElement>('.ticl-e-stored-flow')].find((row) => row.textContent === name);
  expect(root.getFlowState(flow)).toBe('unloaded');
  for (const name of ['folder', 'nested']) {
    const row = await shouldHappen(() => storedRow(name));
    row.dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
  }
  const entry = await shouldHappen(() => storedRow('entry'));
  let entryDisappeared = false;
  const observer = new MutationObserver(() => {
    if (![...element.querySelectorAll('.ticl-e-tree-node-text')].some((node) => node.textContent === 'entry')) {
      entryDisappeared = true;
    }
  });
  observer.observe(element, {childList: true, subtree: true, characterData: true});
  try {
    entry.dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
    await shouldHappen(() => root.getFlowState(flow) === 'enabled');
    await shouldHappen(() =>
      tree.rows.some((item) => item instanceof NodeTreeItem && item.key === path && item.functionId === 'flow:main')
    );
    expect(entryDisappeared).toBe(false);
  } finally {
    observer.disconnect();
  }
  expect(tree.rows.filter((item) => item.key === path)).toHaveLength(1);

  const row = await shouldHappen(() =>
    [...element.querySelectorAll<HTMLElement>('.ticl-e-tree-node-content')].find(
      (node) => node.textContent === 'entry' && !node.classList.contains('ticl-e-stored-flow')
    )
  );
  simulate(row, 'contextmenu', {button: 2, clientX: 50, clientY: 15});
  const unload = await shouldHappen(() =>
    [
      ...document.querySelectorAll<HTMLElement>(
        '.ticl-e-dropdown:not(.ticl-e-dropdown-hidden) .ticl-e-dropdown-menu-item'
      ),
    ].find((item) => item.textContent === 'Unload')
  );
  simulate(unload, 'click');
  const unloadedRow = await shouldHappen(() => storedRow('entry'));
  expect(root.getFlowState(flow)).toBe('unloaded');
  expect(root.queryValue(path)).toBeUndefined();
  expect(await storage.loadFlow(path)).toEqual({value: 1});
  unloadedRow.dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
  await shouldHappen(() => root.queryValue(`${path}.value`) === 1);
});

it('offers Auto Load on a loaded normal flow without the stored-flow catalog', async () => {
  root = new Root();
  const storage = new MemoryFlowStorage();
  await storage.saveLibraryMetadata('main', {autoLoadFlows: []});
  storage.saveFlow(null, {value: 1}, '+main.entry');
  await root.setStorage(storage);
  await root.start({main: {flows: ['entry']}});
  [, client] = makeLocalConnection(root);
  let tree: NodeTree;
  const [, element] = loadTemplate(
    <NodeTree
      ref={(value) => {
        tree = value;
      }}
      conn={client}
      basePaths={['']}
      hideRoot
      style={{width: 500, height: 500}}
    />,
    'editor'
  );
  const library = await shouldHappen(() => tree?.rootList[0]?.children?.find((item) => item.key === '+main'));
  library.open();
  await shouldHappen(() =>
    tree.rows.some(
      (item) => item instanceof NodeTreeItem && item.key === '+main.entry' && item.functionId === 'flow:main'
    )
  );
  expect(await client.getAutoLoadFlow('+main.entry')).toMatchObject({autoLoad: false, canAutoLoad: true});
  const flow = await shouldHappen(() =>
    [...element.querySelectorAll<HTMLElement>('.ticl-e-tree-node-content')].find((node) =>
      node.textContent.includes('entry')
    )
  );
  simulate(flow, 'contextmenu', {button: 2, clientX: 50, clientY: 15});
  const menu = (await shouldHappen(() =>
    document.querySelector('.ticl-e-dropdown:not(.ticl-e-dropdown-hidden)')
  )) as HTMLElement;
  const autoLoad = await shouldHappen(() =>
    menu.querySelector<HTMLElement>('.anticon-check')?.closest('.ticl-e-dropdown-menu-item')
  );
  simulate(autoLoad, 'click');
  await shouldHappen(() => storage.libraries.get('main')?.autoLoadFlows?.includes('entry'));
});
