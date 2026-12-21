import {expect, vi} from 'vitest';
import {simulate} from 'simulate-event';
import React from 'react';
import {NodeTree, initEditor} from '../../index.ts';
import type {Block} from '@ticlo/core';
import {BlockOrder, Flow, FlowFolder, Root, globalFunctions} from '@ticlo/core';
import {ConstTypeConfig} from '@ticlo/core/block/BlockConfigs.ts';
import {destroyLastLocalConnection, makeLocalConnection} from '@ticlo/core/connect/LocalConnection.ts';
import {shouldHappen} from '@ticlo/core/util/test-util.ts';
import {removeLastTemplate, loadTemplate, querySingle} from '../../util/test-util.ts';
import {TicloApp} from '../../component/TicloApp.tsx';

describe('editor NodeTree', function () {
  let server: any;
  let client: any;

  afterEach(async function () {
    // Clean up React component first to stop any active watches
    removeLastTemplate();

    // Give React time to fully unmount and clean up
    await new Promise((resolve) => setTimeout(resolve, 100));

    // Clean up the flow after component is unmounted
    if (Root.instance.getValue('NodeTree')) {
      Root.instance.deleteValue('NodeTree');
      await shouldHappen(() => !Root.instance.getValue('NodeTree'), 100);
    }

    // Then destroy the connection
    destroyLastLocalConnection();

    server = null;
    client = null;
  });

  function addTestChildren(block: Block, parentname: string, level: number) {
    for (let i = 0; i < 10; ++i) {
      const name = `${parentname}${i}`;
      const child = block.createBlock(name);
      child.setValue('#is', 'add');
      if (level > 0) {
        addTestChildren(child, name, level - 1);
      }
    }
  }

  function getVisibleNodeNames(div: HTMLElement) {
    return Array.from(div.querySelectorAll('.ticl-e-tree-node-text')).map((node) => node.textContent);
  }

  it('basic', async function () {
    const flow = Root.instance.addFlow('NodeTree');
    addTestChildren(flow, '', 1);

    [server, client] = makeLocalConnection(Root.instance);

    const [component, div] = loadTemplate(
      <NodeTree conn={client} basePaths={['NodeTree']} style={{width: '600px', height: '600px'}} />,
      'editor'
    );
    await shouldHappen(() => div.querySelector('.ticl-e-node-tree'));
    await shouldHappen(() => div.querySelector('.ticl-e-v-scroll-content'));
    const contentDiv = div.querySelector('.ticl-e-v-scroll-content');
    await shouldHappen(() => contentDiv.childNodes.length >= 1);

    // expand child

    simulate(querySingle("//div.ticl-e-tree-node-text[text()='NodeTree']/../../div.ticl-e-tree-arr", div), 'click');
    await shouldHappen(() => contentDiv.childNodes.length >= 11);

    // expand more children
    simulate(querySingle("//div.ticl-e-tree-node-text[text()='9']/../../div.ticl-e-tree-arr", div), 'click');
    // max children is 20, since 30px per row and total 600px height
    await shouldHappen(() => contentDiv.childNodes.length === 20);

    // expand even more children
    simulate(querySingle("//div.ticl-e-tree-node-text[text()='8']/../../div.ticl-e-tree-arr", div), 'click');
    // max children is 20
    await shouldHappen(() => contentDiv.childNodes.length === 20);

    // increase height, allows more children
    (document.querySelector('div.ticl-e-node-tree') as HTMLDivElement).style.height = '650px';
    await shouldHappen(() => contentDiv.childNodes.length === 22);

    // close some children
    simulate(querySingle("//div.ticl-e-tree-node-text[text()='8']/../../div.ticl-e-tree-arr", div), 'click');
    await shouldHappen(() => contentDiv.childNodes.length === 21);

    // decrease height, allows less children
    (document.querySelector('div.ticl-e-node-tree') as HTMLDivElement).style.height = '420px';
    await shouldHappen(() => contentDiv.childNodes.length === 14);

    // scroll
    contentDiv.parentElement.scrollTop = 60;
    // root element should disappear
    await shouldHappen(() => querySingle("//div.ticl-e-tree-node-text[text()='NodeTree']", div) == null);

    // scroll back
    contentDiv.parentElement.scrollTop = 0;
    // root element is back
    await shouldHappen(() => querySingle("//div.ticl-e-tree-node-text[text()='NodeTree']", div));

    // remove one child block
    flow.setValue('5', undefined);

    // close children
    simulate(querySingle("//div.ticl-e-tree-node-text[text()='NodeTree']/../../div.ticl-e-tree-arr", div), 'click');
    await shouldHappen(() => contentDiv.childNodes.length === 1);

    // reopen it, should still show cached nodes
    simulate(querySingle("//div.ticl-e-tree-node-text[text()='NodeTree']/../../div.ticl-e-tree-arr", div), 'click');
    await shouldHappen(() => contentDiv.childNodes.length === 14);
    // node is removed
    expect(querySingle("//div.ticl-e-tree-node-text[text()='5']")).toBeNull();

    // Test is complete, no additional cleanup needed here
    // The flow will be cleaned up in afterEach
  });

  it('uses #order config for child order', async function () {
    const flow = Root.instance.addFlow('NodeTree');
    addTestChildren(flow, '', 1);

    [server, client] = makeLocalConnection(Root.instance);

    const [, div] = loadTemplate(
      <NodeTree conn={client} basePaths={['NodeTree']} style={{width: '600px', height: '900px'}} />,
      'editor'
    );
    await shouldHappen(() => div.querySelector('.ticl-e-node-tree'));
    await shouldHappen(() => div.querySelector('.ticl-e-v-scroll-content'));
    const contentDiv = div.querySelector('.ticl-e-v-scroll-content');
    await shouldHappen(() => contentDiv.childNodes.length >= 1);

    simulate(querySingle("//div.ticl-e-tree-node-text[text()='NodeTree']/../../div.ticl-e-tree-arr", div), 'click');
    await shouldHappen(() => contentDiv.childNodes.length >= 11);
    expect(getVisibleNodeNames(div).slice(0, 5)).toEqual(['NodeTree', '0', '1', '2', '3']);

    simulate(querySingle("//div.ticl-e-tree-node-text[text()='2']/../../div.ticl-e-tree-arr", div), 'click');
    await shouldHappen(() => getVisibleNodeNames(div).slice(0, 8).join(',') === 'NodeTree,0,1,2,20,21,22,23');

    (flow.getValue('2') as Block).setValue('#order', ['29', '21']);
    await shouldHappen(() => getVisibleNodeNames(div).slice(0, 8).join(',') === 'NodeTree,0,1,2,29,21,20,22');
    expect(querySingle("//div.ticl-e-tree-node-text[text()='29']/../..", div).classList).toContain(
      'ticl-e-tree-node-ordered'
    );
  });

  it.each([true, false])('ignores forwarded orders and non-string arrays with serialize=%s', async (serialize) => {
    const flow = Root.instance.addFlow('NodeTree', {
      '#order': ['b', 'a'],
      'a': {'#is': 'add'},
      'b': {'#is': 'add'},
    });
    [server, client] = makeLocalConnection(Root.instance, true, undefined, serialize);
    const [, div] = loadTemplate(
      <NodeTree conn={client} basePaths={['NodeTree']} style={{width: 600, height: 300}} />,
      'editor'
    );
    const expand = await shouldHappen(() => div.querySelector('.ticl-e-tree-arr'));
    simulate(expand, 'click');
    await shouldHappen(() => getVisibleNodeNames(div).join() === 'NodeTree,b,a');
    for (const value of [['b', 42, 'a'], new BlockOrder(flow, ['b', 'a'])]) {
      flow.updateValue('#order', value);
      await shouldHappen(() => getVisibleNodeNames(div).join() === 'NodeTree,a,b');
      expect(div.querySelector('.ticl-e-tree-node-ordered')).toBeNull();
    }
    flow.setValue('#order', ['b', 'a']);
    await shouldHappen(() => getVisibleNodeNames(div).join() === 'NodeTree,b,a');
  });

  it('removes an ordered child through the node context menu', async () => {
    await initEditor();
    const flow = Root.instance.addFlow('NodeTree', {
      '#order': ['a', 'b', 'missing'],
      'a': {'#is': 'add'},
      'b': {'#is': 'add'},
    });
    [server, client] = makeLocalConnection(Root.instance);
    const [, div] = loadTemplate(
      <NodeTree conn={client} basePaths={['NodeTree']} hideRoot style={{width: 600, height: 600}} />,
      'editor'
    );
    const node = await shouldHappen(() => querySingle("//div.ticl-e-tree-node-text[text()='a']/..", div));
    await shouldHappen(() => node.querySelector('.tico-txt')?.textContent === '🞥');
    simulate(node, 'contextmenu', {button: 2, clientX: 50, clientY: 15});
    const menu = (await shouldHappen(() =>
      document.querySelector('.ticl-e-dropdown:not(.ticl-e-dropdown-hidden)')
    )) as HTMLElement;
    const remove = Array.from(menu.querySelectorAll('.ticl-e-dropdown-menu-item')).find(
      (item) => item.textContent === 'Delete'
    );
    expect(remove).toBeDefined();
    simulate(remove, 'click');
    await shouldHappen(() => flow.getValue('a') === undefined);
    expect(flow.getValue('#order')).toEqual(['b', 'missing']);
    await shouldHappen(() => !querySingle("//div.ticl-e-tree-node-text[text()='a']", div));
    await shouldHappen(() => querySingle("//div.ticl-e-tree-node-text[text()='b']", div));
  });

  it('opens a flow with its save callback', async () => {
    await initEditor();
    const save = vi.fn();
    Root.instance.addFlow('NodeTree', {}, {applyChange: save});
    [server, client] = makeLocalConnection(Root.instance);
    const editFlow = vi.fn();
    let tree: NodeTree;
    const [, div] = loadTemplate(
      <TicloApp value={{editFlow}}>
        <NodeTree
          ref={(value) => {
            tree = value;
          }}
          conn={client}
          basePaths={['']}
          hideRoot
          style={{width: 600, height: 300}}
        />
      </TicloApp>,
      'editor'
    );
    const row = await shouldHappen(() => querySingle("//div.ticl-e-tree-node-text[text()='NodeTree']/..", div));
    await shouldHappen(() => tree.list.find((item) => item.key === 'NodeTree')?.functionId);
    row.dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
    expect(editFlow).toHaveBeenCalledTimes(1);
    expect(editFlow.mock.calls[0][0]).toBe('NodeTree');
    editFlow.mock.calls[0][1]();
    await shouldHappen(() => save.mock.calls.length === 1);
  });

  it('keeps an untagged visible root with tags + expandPaths while still filtering hidden-root children', async function () {
    await initEditor();
    const taggedId = 'node-tree-tagged-test';
    globalFunctions.addFactory(null, {id: taggedId, name: taggedId, tags: ['view'], properties: []});
    try {
      Root.instance.addFlow('NodeTree', {
        '#main': {
          '#is': taggedId,
          'child': {'#is': taggedId},
        },
        'sibling': {'#is': taggedId},
        'hidden': {'#is': 'add'},
      });
      [server, client] = makeLocalConnection(Root.instance);

      const [, div] = loadTemplate(
        <NodeTree
          conn={client}
          basePaths={['NodeTree']}
          tags={['view']}
          expandPaths={['NodeTree', 'NodeTree.#main']}
          style={{width: 600, height: 300}}
        />,
        'editor'
      );
      await shouldHappen(() => getVisibleNodeNames(div).join(',') === 'NodeTree,#main,child,sibling');
      expect(querySingle("//div.ticl-e-tree-node-text[text()='hidden']", div)).toBeNull();

      removeLastTemplate();
      const [, hiddenRootDiv] = loadTemplate(
        <NodeTree
          conn={client}
          basePaths={['NodeTree']}
          hideRoot
          tags={['view']}
          expandPaths={['NodeTree.#main']}
          style={{width: 600, height: 300}}
        />,
        'editor'
      );
      await shouldHappen(() => getVisibleNodeNames(hiddenRootDiv).join(',') === '#main,child,sibling');
      expect(querySingle("//div.ticl-e-tree-node-text[text()='hidden']", hiddenRootDiv)).toBeNull();
    } finally {
      globalFunctions.delete(taggedId);
    }
  });

  it('distinguishes test-group and assertion status badges in the tree', async function () {
    await initEditor();
    class MockTestGroup extends FlowFolder {
      _createConfig(field: string) {
        if (field === '#is') return new (ConstTypeConfig('flow:test-group'))(this, field);
        return super._createConfig(field);
      }
    }
    class MockTestCase extends Flow {
      _createConfig(field: string) {
        if (field === '#is') return new (ConstTypeConfig('flow:test-case'))(this, field);
        return super._createConfig(field);
      }
    }
    const testGroup = Root.instance.addFlowFolder('NodeTree', {
      createFolder: (_p, prop) => new MockTestGroup(prop._block, null, prop),
    });
    const testCase = Root.instance.addFlow(
      'NodeTree.case1',
      {
        '#is': '',
        'group': {
          '#is': '',
          'assert1': {'#is': 'test:assert'},
        },
      },
      {createFlow: (_p, prop) => new MockTestCase(prop._block, null, prop)}
    );
    const groupBlock = testCase.getValue('group') as Block;
    const assertBlock = groupBlock.getValue('assert1') as Block;

    testGroup.getProperty('@b-test').updateValue({state: 'passed', passed: 2, total: 2});
    testCase.getProperty('@b-test').updateValue({state: 'failed', passed: 1, total: 2});
    groupBlock.getProperty('@b-test').updateValue({state: 'running', passed: 0, total: 1});
    assertBlock.getProperty('@b-test').updateValue({state: 'passed'});

    [server, client] = makeLocalConnection(Root.instance);

    const [, div] = loadTemplate(
      <NodeTree
        conn={client}
        basePaths={['NodeTree']}
        expandPaths={['NodeTree', 'NodeTree.case1', 'NodeTree.case1.group']}
        style={{width: 600, height: 300}}
      />,
      'editor'
    );

    await shouldHappen(() => getVisibleNodeNames(div).join(',') === 'NodeTree,case1,group,assert1');

    const groupRow = querySingle("//div.ticl-e-tree-node-text[text()='NodeTree']/..", div);
    const caseRow = querySingle("//div.ticl-e-tree-node-text[text()='case1']/..", div);
    const innerGroupRow = querySingle("//div.ticl-e-tree-node-text[text()='group']/..", div);
    const assertRow = querySingle("//div.ticl-e-tree-node-text[text()='assert1']/..", div);

    const groupBadge = await shouldHappen(() =>
      groupRow.querySelector('.ticl-e-tree-test-status.ticl-e-test-group.ticl-e-test-passed')
    );
    expect(groupBadge.querySelector('.ticl-e-test-count')?.textContent).toBe('2/2');
    expect(groupBadge.getAttribute('title')).toBe('2/2 tests passed');

    const caseBadge = await shouldHappen(() =>
      caseRow.querySelector('.ticl-e-tree-test-status.ticl-e-test-asserts.ticl-e-test-failed')
    );
    expect(caseBadge.querySelector('.ticl-e-test-count')?.textContent).toBe('1/2');
    expect(caseBadge.getAttribute('title')).toBe('1/2 assertions passed');

    const innerGroupBadge = await shouldHappen(() =>
      innerGroupRow.querySelector('.ticl-e-tree-test-status.ticl-e-test-asserts.ticl-e-test-running')
    );
    expect(innerGroupBadge.querySelector('.ticl-e-test-count')?.textContent).toBe('0/1');
    expect(innerGroupBadge.getAttribute('title')).toBe('0/1 assertions passed');

    expect(assertRow.querySelector('.ticl-e-tree-test-status')).toBeNull();
  });
});
