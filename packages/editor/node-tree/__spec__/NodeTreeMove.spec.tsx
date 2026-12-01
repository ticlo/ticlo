import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {simulate} from 'simulate-event';
import React, {useState} from 'react';
import {NodeTree, initEditor} from '../../index.ts';
import {FunctionTree} from '../../function-selector/FunctionTree.tsx';
import {Block, Root, globalFunctions, type ClientConn} from '@ticlo/core';
import {destroyLastLocalConnection, makeLocalConnection} from '@ticlo/core/connect/LocalConnection.ts';
import {shouldHappen} from '@ticlo/core/util/test-util.ts';
import {removeLastTemplate, loadTemplate, querySingle} from '../../util/test-util.ts';

const parentId = 'test-tree-parent';
const childId = 'test-tree-child';
const wrongId = 'test-tree-wrong';
const uiAddonId = 'test-tree-ui-addon';
const flowPath = 'NodeTreeMove';

describe('node tree ordered drag/drop', () => {
  let client: ClientConn;
  let tree: NodeTree;
  let div: HTMLElement;
  let selected: string[];

  beforeEach(() => {
    globalFunctions.addFactory(null, {
      id: parentId,
      name: parentId,
      tags: ['component'],
      childrenTags: ['component'],
      properties: [],
    });
    globalFunctions.addFactory(null, {id: childId, name: childId, tags: ['component'], properties: []});
    globalFunctions.addFactory(null, {id: wrongId, name: wrongId, tags: ['other'], properties: []});
    Root.instance.addFlow(flowPath, {
      source: {
        '#is': parentId,
        '#order': ['b', 'a', 'c', 'wrong'],
        'a': {'#is': childId},
        'b': {'#is': childId},
        'c': {'#is': childId},
        'extra': {'#is': childId},
        'wrong': {'#is': wrongId},
      },
      target: {'#is': parentId, '#order': ['x', 'y'], 'x': {'#is': childId}, 'y': {'#is': childId}},
    });
    [, client] = makeLocalConnection(Root.instance);
  });

  afterEach(async () => {
    removeLastTemplate();
    await new Promise((resolve) => setTimeout(resolve, 100));
    destroyLastLocalConnection();
    Root.instance.deleteValue(flowPath);
    for (const id of [parentId, childId, wrongId]) globalFunctions.delete(id);
  });

  function row(name: string) {
    return querySingle(`//div.ticl-e-tree-node-text[text()='${name}']/..`, div) as HTMLElement;
  }

  async function open(name: string, child: string) {
    simulate(row(name).parentElement.querySelector('.ticl-e-tree-arr'), 'click');
    await shouldHappen(() => row(child)?.classList.contains('drag-initiator'));
  }

  async function render(keys: string[], basePath = flowPath, hideRoot = false, showFunctions = false) {
    if (showFunctions) await initEditor();
    function ControlledTree() {
      const [selectedKeys, setSelectedKeys] = useState(keys);
      selected = selectedKeys;
      const nodeTree = (
        <NodeTree
          ref={(value) => {
            tree = value;
          }}
          conn={client}
          basePaths={[basePath]}
          hideRoot={hideRoot}
          selectedKeys={selectedKeys}
          onSelect={setSelectedKeys}
          style={{width: 600, height: 600}}
        />
      );
      return showFunctions ? (
        <div style={{display: 'flex'}}>
          {nodeTree}
          <FunctionTree
            conn={client}
            filter={(desc) => desc.id === childId || desc.id === wrongId || desc.id === uiAddonId}
            style={{width: 300, height: 600}}
          />
        </div>
      ) : (
        nodeTree
      );
    }
    [, div] = loadTemplate(<ControlledTree />, 'editor');
    if (!hideRoot) {
      await shouldHappen(() => row(flowPath)?.classList.contains('drag-initiator'));
      await open(flowPath, 'source');
      await open('source', 'a');
      await open('target', 'x');
    } else {
      await shouldHappen(() => row('a')?.classList.contains('drag-initiator'));
    }
    await shouldHappen(() => tree.list.find((item) => item.name === 'a')?.desc.id === childId);
    await shouldHappen(() => tree.rootList[0].desc.id);
    if (showFunctions) {
      const expand = await shouldHappen(() => div.querySelector('.ticl-e-func-tree .ticl-e-tree-arr-expand'));
      simulate(expand, 'click');
      await shouldHappen(() => functionRow(childId)?.classList.contains('drag-initiator'));
    }
  }

  function functionRow(id: string) {
    return querySingle(`//div.ticl-e-func-view/span[text()='${id}']/..`, div) as HTMLElement;
  }

  async function dragFunction(id: string, to: string, offset = 0.5, accepted = true) {
    const source = functionRow(id);
    const target = row(to);
    const a = source.getBoundingClientRect();
    const b = target.getBoundingClientRect();
    const down = {button: 0, buttons: 1, clientX: a.left + a.width / 2, clientY: a.top + a.height / 2};
    const move = {button: 0, buttons: 1, clientX: b.left + b.width / 2, clientY: b.top + b.height * offset};
    simulate(source, 'mousedown', down);
    simulate(document, 'mousemove', {...down, clientX: down.clientX + 3});
    simulate(target, 'mousemove', move);
    if (accepted) {
      await shouldHappen(
        () =>
          target.className.includes('ticl-e-tree-drop-') || target.parentElement.className.includes('ticl-e-tree-drop-')
      );
    } else {
      expect(target.className).not.toContain('ticl-e-tree-drop-');
      expect(target.parentElement.className).not.toContain('ticl-e-tree-drop-');
    }
    simulate(target, 'mouseup', {...move, buttons: 0});
  }

  async function drag(from: string, to: string, offset = 0.5) {
    const source = row(from);
    const target = row(to);
    const a = source.getBoundingClientRect();
    const b = target.getBoundingClientRect();
    const down = {button: 0, buttons: 1, clientX: a.left + a.width / 2, clientY: a.top + a.height / 2};
    const move = {button: 0, buttons: 1, clientX: b.left + b.width / 2, clientY: b.top + b.height * offset};
    simulate(source, 'mousedown', down);
    simulate(document, 'mousemove', {...down, clientX: down.clientX + 3});
    simulate(target, 'mousemove', move);
    await shouldHappen(
      () =>
        target.className.includes('ticl-e-tree-drop-') || target.parentElement.className.includes('ticl-e-tree-drop-')
    );
    simulate(target, 'mouseup', {...move, buttons: 0});
  }

  it('moves all selected siblings into a parent in their source order', async () => {
    await render([`${flowPath}.source.a`, `${flowPath}.source.b`]);
    await drag('a', 'target');
    await shouldHappen(() => Root.instance.queryValue(`${flowPath}.target.a`) instanceof Block);
    expect(Root.instance.queryValue(`${flowPath}.source.#order`)).toEqual(['c', 'wrong']);
    expect(Root.instance.queryValue(`${flowPath}.target.#order`)).toEqual(['x', 'y', 'b', 'a']);
    await shouldHappen(() => selected.join(',') === `${flowPath}.target.b,${flowPath}.target.a`);
    await shouldHappen(() => !tree.list.some((item) => item.key === `${flowPath}.source.a`));
  });

  it.each([
    {keys: []},
    {keys: [`${flowPath}.source.a`, `${flowPath}.source.b`]},
    {keys: [`${flowPath}.source.a`, `${flowPath}.target.x`]},
  ])('moves only the unselected dragged node with selection $keys', async ({keys}) => {
    await render(keys);
    const a = Root.instance.queryValue(`${flowPath}.source.a`);
    const b = Root.instance.queryValue(`${flowPath}.source.b`);
    const x = Root.instance.queryValue(`${flowPath}.target.x`);
    await drag('c', 'target');
    await shouldHappen(() => Root.instance.queryValue(`${flowPath}.target.c`) instanceof Block);
    expect(Root.instance.queryValue(`${flowPath}.source.#order`)).toEqual(['b', 'a', 'wrong']);
    expect(Root.instance.queryValue(`${flowPath}.target.#order`)).toEqual(['x', 'y', 'c']);
    expect(Root.instance.queryValue(`${flowPath}.source.a`)).toBe(a);
    expect(Root.instance.queryValue(`${flowPath}.source.b`)).toBe(b);
    expect(Root.instance.queryValue(`${flowPath}.target.x`)).toBe(x);
    await shouldHappen(() => selected.join(',') === `${flowPath}.target.c`);
  });

  it('inserts before or after rows and supports reordering in one parent', async () => {
    await render([`${flowPath}.source.a`]);
    const original = Root.instance.queryValue(`${flowPath}.source.a`);
    await drag('a', 'b', 0.1);
    await shouldHappen(() => (Root.instance.queryValue(`${flowPath}.source.#order`) as string[])[0] === 'a');
    expect(Root.instance.queryValue(`${flowPath}.source.a`)).toBe(original);
    await shouldHappen(() => row('a')?.getBoundingClientRect().top < row('b')?.getBoundingClientRect().top);
    await shouldHappen(() => tree.list.find((item) => item.name === 'source')?.opened === 'opened');
    await drag('a', 'x', 0.9);
    await shouldHappen(() => Root.instance.queryValue(`${flowPath}.target.a`) instanceof Block);
    expect(Root.instance.queryValue(`${flowPath}.target.#order`)).toEqual(['x', 'a', 'y']);
  });

  it('selects the new names after moving into a parent with name conflicts', async () => {
    (Root.instance.queryValue(`${flowPath}.target`) as Block).createBlock('a').setValue('#is', childId);
    await render([`${flowPath}.source.a`]);
    await drag('a', 'target');
    await shouldHappen(() => Root.instance.queryValue(`${flowPath}.target.a1`) instanceof Block);
    await shouldHappen(() => selected.join(',') === `${flowPath}.target.a1`);
    expect(Root.instance.queryValue(`${flowPath}.target.#order`)).toEqual(['x', 'y', 'a1']);
    await shouldHappen(() => row('a1')?.classList.contains('ticl-e-tree-node-selected'));
  });

  it('rejects mixed parents, unordered children, incompatible tags and denied moves', async () => {
    await render([`${flowPath}.source.a`, `${flowPath}.target.x`]);
    const item = (name: string) => tree.list.find((item) => item.name === name);
    expect(tree.getOrderedDrag(item('a'))).toBeUndefined();
    simulate(row('a'), 'click');
    await shouldHappen(() => selected.length === 1);
    simulate(row('extra'), 'click', {ctrlKey: true});
    await shouldHappen(() => selected.length === 2);
    expect(tree.getOrderedDrag(item('a'))).toBeUndefined();
    simulate(row('a'), 'click');
    await shouldHappen(() => selected.length === 1);
    simulate(row('wrong'), 'click', {ctrlKey: true});
    await shouldHappen(() => selected.includes(`${flowPath}.source.wrong`));
    const items = tree.getOrderedDrag(item('a'));
    expect(items).toHaveLength(2);
    expect(tree.canDropOrdered(items, item('target'))).toBe(false);
    const move = vi.spyOn(client, 'moveOrdered');
    tree.onDropOrdered(items, item('target'));
    expect(move).not.toHaveBeenCalled();
    simulate(row('a'), 'click');
    await shouldHappen(() => selected.length === 1);
    removeLastTemplate();
    client = client.withPolicy({denyCmds: ['moveOrdered']});
    await render([`${flowPath}.source.a`]);
    const restrictedMove = vi.spyOn(client, 'moveOrdered');
    tree.onDropOrdered(tree.getOrderedDrag(item('a')), item('target'));
    expect(restrictedMove).not.toHaveBeenCalled();
    expect(Root.instance.queryValue(`${flowPath}.source.a`)).toBeInstanceOf(Block);
  });

  it('loads hidden root order and tags for drops beside its children', async () => {
    await render([`${flowPath}.source.a`], `${flowPath}.source`, true);
    expect(tree.rootList[0].desc.childrenTags).toEqual(['component']);
    await drag('a', 'b', 0.1);
    await shouldHappen(() => (Root.instance.queryValue(`${flowPath}.source.#order`) as string[])[0] === 'a');
    await shouldHappen(() => Array.from(div.querySelectorAll('.ticl-e-tree-node-text'))[0]?.textContent === 'a');
    expect(
      Array.from(div.querySelectorAll('.ticl-e-tree-node-text'))
        .map((node) => node.textContent)
        .slice(0, 3)
    ).toEqual(['a', 'b', 'c']);
  });

  it('creates a function dragged from the function tree at the end of a component', async () => {
    await render([], flowPath, false, true);
    await dragFunction(childId, 'target');
    const path = `${flowPath}.target.${childId}`;
    await shouldHappen(() => Root.instance.queryValue(path) instanceof Block);
    expect(Root.instance.queryValue(`${flowPath}.target.#order`)).toEqual(['x', 'y', childId]);
    expect(Root.instance.queryValue(`${path}.#is`)).toBe(childId);
    expect((Root.instance.queryValue(path) as Block)._save()).not.toHaveProperty('@b-xyw');
    await shouldHappen(() => selected.join(',') === path);
    await shouldHappen(() => row(childId)?.classList.contains('ticl-e-tree-node-selected'));
  });

  it('inserts dragged functions before and after children, using unique names', async () => {
    await render([], flowPath, false, true);
    await dragFunction(childId, 'x', 0.9);
    await shouldHappen(() => row(childId)?.classList.contains('ticl-e-tree-node-selected'));
    expect(Root.instance.queryValue(`${flowPath}.target.#order`)).toEqual(['x', childId, 'y']);
    await dragFunction(childId, 'x', 0.1);
    const newName = `${childId}1`;
    await shouldHappen(() => Root.instance.queryValue(`${flowPath}.target.${newName}`) instanceof Block);
    expect(Root.instance.queryValue(`${flowPath}.target.#order`)).toEqual([newName, 'x', childId, 'y']);
    await shouldHappen(() => selected.join(',') === `${flowPath}.target.${newName}`);
  });

  it('rejects function drops with incompatible tags, unsupported parents or denied #order edits', async () => {
    await render([], flowPath, false, true);
    const create = vi.spyOn(client, 'addBlock');
    await dragFunction(wrongId, 'target', 0.5, false);
    await dragFunction(childId, 'x', 0.5, false);
    expect(create).not.toHaveBeenCalled();
    removeLastTemplate();
    client = client.withPolicy({denyProps: ['#order']});
    await render([], flowPath, false, true);
    const restrictedCreate = vi.spyOn(client, 'addBlock');
    await dragFunction(childId, 'target', 0.5, false);
    expect(restrictedCreate).not.toHaveBeenCalled();
    expect(Root.instance.queryValue(`${flowPath}.target.#order`)).toEqual(['x', 'y']);
    expect(Root.instance.queryValue(`${flowPath}.target.${childId}`)).toBeUndefined();
  });

  it('drops ui-addon onto react-comp node rows anywhere and rejects incompatible nodes', async () => {
    const reactCompId = 'test-tree-react-comp';
    globalFunctions.addFactory(null, {id: reactCompId, name: reactCompId, tags: ['react-comp'], properties: []});
    globalFunctions.addFactory(null, {id: uiAddonId, name: uiAddonId, tags: ['ui-addon'], properties: []});
    try {
      const target = Root.instance.queryValue(`${flowPath}.target`) as Block;
      const btn = target.createBlock('btn');
      btn.setValue('#is', reactCompId);
      target.setValue('#order', ['x', 'y', 'btn']);

      await render([], flowPath, false, true);
      await shouldHappen(() => row('btn')?.classList.contains('drag-initiator'));
      await shouldHappen(() => tree.list.find((item) => item.name === 'btn')?.desc.id === reactCompId);
      await shouldHappen(() => functionRow(uiAddonId)?.classList.contains('drag-initiator'));

      // Drop ui-addon onto the edge (offset 0.1) of ordered react-comp row -> still attaches as #-test-tree-ui-addon inside btn.
      await dragFunction(uiAddonId, 'btn', 0.1);
      const addonPath = `${flowPath}.target.btn.#-${uiAddonId}`;
      await shouldHappen(() => Root.instance.queryValue(addonPath) instanceof Block);
      const addonBlock = Root.instance.queryValue(addonPath) as Block;
      expect(addonBlock.getValue('#is')).toBe(uiAddonId);
      expect(addonBlock.getValue('#mode')).toBeUndefined();
      expect(addonBlock.getProperty('#call')._bindingPath).toBeUndefined();
      expect(Root.instance.queryValue(`${flowPath}.target.btn.#addon`)).toEqual([`#-${uiAddonId}`]);
      await shouldHappen(() => selected.join(',') === addonPath);

      // Incompatible target node (non-react-comp) rejects ui-addon drop.
      const create = vi.spyOn(client, 'addBlock');
      await dragFunction(uiAddonId, 'x', 0.5, false);
      expect(create).not.toHaveBeenCalled();
    } finally {
      globalFunctions.delete(reactCompId);
      globalFunctions.delete(uiAddonId);
    }
  });
});
