import React, {StrictMode, useContext, useState} from 'react';
import {vi} from 'vitest';
import {userEvent} from 'vitest/browser';
import {DockLayout} from 'rc-dock';
import '../style/index.css';
import {Block, Flow, Root, globalFunctions, type DataMap} from '@ticlo/core';
import {MemoryFlowStorage} from '@ticlo/core/block/MemoryFlowStorage.ts';
import {ComponentContext, type ComponentContextValue} from '@ticlo/react';
import {makeLocalConnection, destroyLastLocalConnection} from '@ticlo/core/connect/LocalConnection.ts';
import {shouldHappen} from '@ticlo/core/util/test-util.ts';
import {loadPolicyTemplate, loadTemplate, removeLastTemplate, querySingle} from '@ticlo/editor/util/test-util.ts';
import {BlockStage, initEditor} from '@ticlo/editor';
import {BlockStagePane} from '@ticlo/editor/dock/block/BlockStagePane.tsx';
import {BlockStageTabButton, createStageTab} from '@ticlo/editor/dock/block/BlockStageTabButton.tsx';
import {StagePanelFocus} from '@ticlo/editor/dock/StagePanelFocus.tsx';
import {DesignerStage} from '../DesignerStage.tsx';
import {
  DesignerLayoutContextType,
  useActiveDesignerStage,
  type DesignerStageContextValue,
} from '../DesignerContext.tsx';
import {DesignerApp} from '../DesignerApp.tsx';
import {DesignerNodeTree} from '../DesignerNodeTree.tsx';
import {BindingTargetsMenu} from '@ticlo/editor/popup/BindingTargetsMenu.tsx';
import modalExample from '../../../examples/browser/ui/modal.ticlo?raw';
import {NodeTree} from '@ticlo/editor/node-tree/NodeTree.tsx';
import {FunctionTree} from '@ticlo/editor/function-selector/FunctionTree.tsx';
import {EditPolicyProvider} from '@ticlo/editor/component/EditPolicyContext.tsx';
import {
  TicloCurrentFlowContext,
  TicloLayoutContextType,
  type TicloCurrentFlow,
} from '@ticlo/editor/component/LayoutContext.ts';

describe('DesignerStage', () => {
  const path = 'DesignerStageTest';

  afterEach(() => {
    removeLastTemplate();
    destroyLastLocalConnection();
    Root.instance.deleteValue(path);
    Root.instance.deleteValue(`${path}Second`);
  });

  it('renders #main and reflects edits', async () => {
    Root.instance.addFlow(path, {
      '#main': {
        '#is': 'react:div',
        '#order': ['title'],
        'title': {'#is': 'react:span', 'content': 'Original'},
      },
    });
    const [, conn] = makeLocalConnection(Root.instance);
    const [, div] = loadTemplate(<DesignerStage root={Root.instance} conn={conn} basePath={path} />);
    await shouldHappen(() => div.querySelector('.ticl-d-page span')?.textContent === 'Original');

    await conn.setValue(`${path}.#main.title.content`, 'Updated', true);
    await shouldHappen(() => div.querySelector('.ticl-d-page span')?.textContent === 'Updated');

    const flow = Root.instance.getValue(path) as Block;
    flow.deleteValue('#main');
    await shouldHappen(() => div.querySelector('.ticl-d-page-setup'));
    const replacement = flow.createBlock('#main');
    replacement.setValue('#is', 'react:p');
    replacement.setValue('content', 'Replacement');
    await shouldHappen(() => div.querySelector('.ticl-d-page p')?.textContent === 'Replacement');
  });

  it('can open Dataflow from the layout chooser without creating a page', async () => {
    await initEditor();
    const flow = Root.instance.addFlow(path);
    const [, conn] = makeLocalConnection(Root.instance);
    const open = vi.fn();
    const [, div] = loadTemplate(
      <DesignerStage root={Root.instance} conn={conn} basePath={path} onOpenDataflow={open} />
    );
    const button = await shouldHappen(() =>
      Array.from(div.querySelectorAll('button')).find((item) => item.textContent === 'Open with Dataflow Editor')
    );
    button.click();
    expect(open).toHaveBeenCalledOnce();
    expect(flow.getValue('#main')).toBeUndefined();
  });

  it('closes a child dataflow opened from the outline when its flow is unloaded', async () => {
    await initEditor();
    const root = new Root();
    const storage = new MemoryFlowStorage();
    const data = {
      '#main': {'#is': 'react:div', '#order': ['a'], 'a': {'#is': 'react:p', 'content': 'Child'}},
    };
    storage.saveFlow(null, data, path);
    await root.setStorage(storage);
    await root.start({['#root']: {flows: [path]}});
    const [, conn] = makeLocalConnection(
      root,
      true,
      {
        maxMessageSize: Infinity,
        maxValueSize: Infinity,
      },
      false
    );
    const designerId = `designer:${path}`;
    const childPath = `${path}.#main.a`;
    const childId = `blockEditor:${childPath}`;
    const designer = {
      id: designerId,
      group: 'main',
      title: <BlockStageTabButton conn={conn} id={designerId} path={path} />,
      content: <DesignerStage root={root} conn={conn} basePath={path} stageId={designerId} />,
    };
    let layout: DockLayout;
    const send = conn.doSend.bind(conn);
    const unload = vi.fn(() => root.unloadFlow({library: '#root', kind: 'flow', name: path}));
    const sendSpy = vi.spyOn(conn, 'doSend').mockImplementation((requests) => {
      send(requests);
      if (!unload.mock.calls.length && requests.some((req) => req.cmd === 'subscribe' && req.path === childPath)) {
        void unload();
      }
    });
    try {
      const [, div] = loadTemplate(
        <DesignerApp
          value={{
            editFlow: (target, save) => {
              layout.dockMove(BlockStagePane.createDockTab(target, conn, undefined, save), 'main', 'middle');
            },
          }}
        >
          <DockLayout
            ref={(value) => {
              layout = value;
            }}
            groups={{main: {panelExtra: (panel) => <StagePanelFocus panel={panel} />}}}
            defaultLayout={{dockbox: {mode: 'horizontal', children: [{id: 'main', tabs: [designer]}]}}}
            style={{width: 800, height: 500}}
          />
          <div style={{height: 240}}>
            <DesignerNodeTree />
          </div>
        </DesignerApp>,
        'editor'
      );
      const child = await shouldHappen(
        () => querySingle("//div.ticl-e-tree-node-text[text()='a']", div) as HTMLElement
      );
      child.dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
      await shouldHappen(() => unload.mock.calls.length);
      await unload.mock.results[0].value;
      await shouldHappen(() => !layout.find(designerId), 1500, 'Designer tab closes');
      await shouldHappen(() => !layout.find(childId), 1500, 'Outline child tab closes');
      expect(await storage.loadFlow(path)).toEqual(data);
    } finally {
      sendSpy.mockRestore();
      removeLastTemplate();
      destroyLastLocalConnection();
      await root.stop({discardChanges: true});
      root.destroy();
    }
  });

  it('initializes a page without replacing flow data and supports undo', async () => {
    const layout = 'absolute';
    let saved: DataMap;
    const flow = Root.instance.addFlow(
      path,
      {value: 42, calculation: {'#is': 'add', '0': 1, '1': 2}},
      {applyChange: (flow) => (saved = flow.save())}
    );
    const calculation = flow.getValue('calculation');
    const [, conn] = makeLocalConnection(Root.instance);
    let stage: DesignerStageContextValue;
    function Panel(): null {
      stage = useActiveDesignerStage();
      return null;
    }
    const [, div] = loadTemplate(
      <EditPolicyProvider conn={conn}>
        <DesignerApp value={{}}>
          <DesignerStage root={Root.instance} conn={conn} basePath={path} />
          <Panel />
        </DesignerApp>
      </EditPolicyProvider>
    );
    await shouldHappen(() => stage?.flow === flow && div.querySelector('.ticl-d-layout-options button'));
    const button = Array.from(div.querySelectorAll('button')).find(
      (button) => button.textContent.toLowerCase() === layout
    );
    await shouldHappen(() => !button.disabled);
    button.click();

    await shouldHappen(() => stage.main?.getValue('#is') === `react:${layout}`);
    const main = flow.getValue('#main') as Block;
    await shouldHappen(() => stage.elementMap.getElements(main)?.length === 1);
    expect(main.getValue('#order')).toEqual([]);
    expect(div.querySelector('.ticl-d-page-setup')).toBeNull();
    expect(flow.getValue('value')).toBe(42);
    expect(flow.getValue('calculation')).toBe(calculation);

    expect(stage.undo()).toBe(true);
    await shouldHappen(() => !flow.getValue('#main') && div.querySelector('.ticl-d-layout-options button'));
    expect(flow.getValue('calculation')).toBe(calculation);
    expect(stage.redo()).toBe(true);
    await shouldHappen(() => stage.main?.getValue('#is') === `react:${layout}`);
    expect(stage.save()).toBe(true);
    await shouldHappen(() => saved?.['#main']);
    expect(saved['#main']).toMatchObject({'#is': `react:${layout}`});
  });

  it('respects the connection policy when initializing a page', async () => {
    const flow = Root.instance.addFlow(path, {});
    const [, base] = makeLocalConnection(Root.instance);
    const [replacePolicy, div] = loadPolicyTemplate(base.withPolicy({readonly: true}), (conn) => (
      <EditPolicyProvider conn={conn}>
        <DesignerStage root={Root.instance} conn={conn} basePath={path} />
      </EditPolicyProvider>
    ));
    await shouldHappen(() => div.querySelector('.ticl-d-layout-options button'));
    const buttons = Array.from(div.querySelectorAll('button'));
    expect(buttons.every((button) => button.disabled)).toBe(true);
    buttons[0].click();
    expect(flow.getValue('#main')).toBeUndefined();

    replacePolicy({allowBlockTypes: ['react:horizontal']});
    const horizontal = buttons.find((button) => button.textContent === 'Horizontal');
    await shouldHappen(() => !horizontal.disabled);
    expect(buttons.find((button) => button.textContent === 'Absolute').disabled).toBe(true);
    expect(buttons.find((button) => button.textContent === 'Vertical').disabled).toBe(true);
    horizontal.click();
    await shouldHappen(() => (flow.getValue('#main') as Block)?.getValue('#is') === 'react:horizontal');
  });

  it('selects the closed modal in the outline from the example button’s binding target', async () => {
    await import('../../ui/index.ts');
    await initEditor();
    const flow = Root.instance.addFlow(path, JSON.parse(modalExample));
    const [, conn] = makeLocalConnection(Root.instance);
    const editFlow = vi.fn();
    const [, div] = loadTemplate(
      <DesignerApp value={{editFlow}}>
        <DesignerStage root={Root.instance} conn={conn} basePath={path} />
        <DesignerNodeTree />
        <BindingTargetsMenu
          conn={conn}
          path={`${path}.#main.page.demoCard.row.openBasicButton.onClick`}
          close={() => {}}
        />
      </DesignerApp>,
      'editor'
    );
    const target = await shouldHappen(() =>
      div.querySelector<HTMLButtonElement>(`[title="${path}.#main.basicModal.show"] button`)
    );
    target.click();
    expect(editFlow).not.toHaveBeenCalled();
    await shouldHappen(
      () => div.querySelector('.ticl-e-tree-node-selected .ticl-e-tree-node-text')?.textContent === 'basicModal'
    );
    expect(flow.queryValue('#main.basicModal.open')).toBe(false);
  });

  it('opens a second design page for a target and falls back to its dataflow layer for an unrendered sibling', async () => {
    const other = `${path}Second`;
    const layer = `${other}.#main`;
    Root.instance.addFlow(path, {'#main': {'#is': 'react:span'}});
    Root.instance.addFlow(other, {
      '#main': {
        '#is': 'react:div',
        '#order': ['deck'],
        'deck': {
          '#is': 'react:view-deck',
          '#order': ['first', 'target'],
          'first': {'#is': 'react:span', 'content': 'First'},
          'target': {'#is': 'react:span', 'content': 'Target'},
        },
        'calculation': {'#is': 'add'},
      },
    });
    const [, conn] = makeLocalConnection(Root.instance);
    let context: React.ContextType<typeof TicloLayoutContextType>;
    function Panel(): null {
      context = useContext(TicloLayoutContextType);
      return null;
    }
    const design = vi.fn();
    function Host() {
      const [page, setPage] = useState(path);
      const [dataflow, setDataflow] = useState('');
      return (
        <DesignerApp
          value={{
            editFlow: setDataflow,
            getBlockView: () => ({
              kind: 'designer',
              basePath: other,
              open: () => {
                design();
                setPage(other);
              },
            }),
          }}
        >
          {dataflow ? (
            <BlockStage key={dataflow} conn={conn} basePath={dataflow} />
          ) : (
            <DesignerStage key={page} root={Root.instance} conn={conn} basePath={page} />
          )}
          <Panel />
        </DesignerApp>
      );
    }
    loadTemplate(<Host />);
    await shouldHappen(() => context?.activeStage?.basePath === path);
    context.revealBlock(`${layer}.deck.target`, conn);
    await shouldHappen(() => context.activeStage?.selection.paths[0] === `${layer}.deck.target`);
    expect(context.activeStage.kind).toBe('designer');
    context.revealBlock(layer, conn);
    await shouldHappen(() => context.activeStage?.selection.paths[0] === layer);
    context.revealBlock(`${layer}.calculation`, conn);
    await shouldHappen(() => context.activeStage?.selection.paths[0] === `${layer}.calculation`);
    expect(context.activeStage.kind).toBe('dataflow');
    expect(context.activeStage.basePath).toBe(layer);
    expect(design).toHaveBeenCalledOnce();
  });

  it('reveals selected descendants in nested View Decks without saving selection or changing bindings', async () => {
    const flow = Root.instance.addFlow(path, {
      'index': 0,
      '#main': {
        '#is': 'react:view-deck',
        'animation': 'slide',
        '~selectedIndex': '##.index',
        '#order': ['first', 'second'],
        'first': {'#is': 'react:span', 'content': 'First'},
        'second': {
          '#is': 'react:view-deck',
          'animation': 'fade',
          'selectedIndex': 0,
          '#order': ['innerFirst', 'innerSecond'],
          'innerFirst': {'#is': 'react:span', 'content': 'Inner first'},
          'innerSecond': {'#is': 'react:span', 'content': 'Inner second'},
        },
      },
    });
    const main = flow.getValue('#main') as Block;
    const first = main.getValue('first') as Block;
    const inner = main.getValue('second') as Block;
    const target = inner.getValue('innerSecond') as Block;
    const saved = flow.save();
    let stage: DesignerStageContextValue;
    function Panel(): null {
      stage = useActiveDesignerStage();
      return null;
    }
    const [, conn] = makeLocalConnection(Root.instance);
    const [, div] = loadTemplate(
      <DesignerApp value={{}}>
        <DesignerStage root={Root.instance} conn={conn} basePath={path} />
        <DesignerNodeTree />
        <Panel />
      </DesignerApp>
    );
    const page = () => div.querySelector('.ticl-d-page');
    await shouldHappen(() => stage && page()?.textContent === 'First');
    expect(stage.elementMap.getElements(target)).toBeUndefined();

    stage.select([target]);
    await shouldHappen(
      () => page().textContent === 'Inner second' && stage.elementMap.getElements(target)?.length === 1
    );
    expect(main.getValue('selectedIndex')).toBe(1);
    expect(inner.getValue('selectedIndex')).toBe(1);
    expect(main.getProperty('selectedIndex')._bindingPath).toBe('##.index');
    expect(page().getAnimations({subtree: true})).toHaveLength(0);
    expect(flow.save()).toEqual(saved);
    const node = (name: string) => querySingle(`//div.ticl-e-tree-node-text[text()='${name}']`, div);
    await shouldHappen(() => node('innerSecond'));
    expect(node('first')).toBeTruthy();
    expect(node('innerFirst')).toBeTruthy();

    stage.setDesignMode(false);
    await shouldHappen(() => !stage.designMode);
    stage.select([first]);
    await shouldHappen(() => stage.selection.blocks[0] === first);
    expect(page().textContent).toBe('Inner second');

    stage.setDesignMode(true);
    await shouldHappen(() => page().textContent === 'First');
    expect(main.getValue('selectedIndex')).toBe(0);
    expect(flow.save()).toEqual(saved);
    flow.updateValue('index', 1);
    await shouldHappen(() => page().textContent === 'Inner second');
  });

  it('only uses #main directly on a flow as the page entry', async () => {
    const flow = Root.instance.addFlow(path, {
      child: {'#main': {'#is': 'react:p', 'content': 'Nested main'}},
    });
    const [, conn] = makeLocalConnection(Root.instance);
    const [, div] = loadTemplate(
      <>
        <DesignerStage root={Root.instance} conn={conn} basePath={path} />
        <DesignerStage root={Root.instance} conn={conn} basePath={`${path}.child`} />
      </>
    );
    await shouldHappen(() => div.querySelector('.ticl-d-page-setup'));
    expect(div.querySelectorAll('.ticl-d-stage')[1].querySelector('.ticl-d-empty')).not.toBeNull();
    expect(div.textContent).not.toContain('Nested main');

    flow.createBlock('#main').setValue('#is', 'react:p');
    (flow.getValue('#main') as Block).setValue('content', 'Flow main');
    await shouldHappen(() => div.textContent.includes('Flow main'));
    expect(div.textContent).not.toContain('Nested main');
  });

  it('follows replaced flows and can recreate a removed page', async () => {
    Root.instance.addFlow(path, {'#main': {'#is': 'react:p', 'content': 'First'}});
    const [, conn] = makeLocalConnection(Root.instance);
    const [, div] = loadTemplate(<DesignerStage root={Root.instance} conn={conn} basePath={path} />);
    await shouldHappen(() => div.textContent === 'First');

    Root.instance.deleteValue(path);
    await shouldHappen(() => div.querySelector('.ticl-d-stage > .ticl-d-empty'));
    const flow = Root.instance.addFlow(path, {'#main': {'#is': 'react:p', 'content': 'Second'}});
    await shouldHappen(() => div.textContent === 'Second');
    flow.deleteValue('#main');
    await shouldHappen(() => div.querySelector('.ticl-d-layout-options button:not([disabled])'));
    div.querySelector<HTMLButtonElement>('.ticl-d-layout-options button:not([disabled])').click();
    await shouldHappen(() => flow.getValue('#main') instanceof Block);
  });

  it('keeps page components stable across selection and panel updates, and updates mode consumers', async () => {
    const secondPath = `${path}Second`;
    const firstFlow = Root.instance.addFlow(path, {
      '#main': {'#is': 'react:div', 'a': {'#is': 'react:p'}, 'b': {'#is': 'react:p'}},
    });
    const secondFlow = Root.instance.addFlow(secondPath, {'#main': {'#is': 'react:div'}});
    const main = firstFlow.getValue('#main') as Block;
    const a = main.getValue('a') as Block;
    const b = main.getValue('b') as Block;
    const renders = {first: 0, second: 0, plain: 0};
    const components: Record<string, ComponentContextValue<Block | string>> = {};
    let activeStage: DesignerStageContextValue;
    let context: TicloCurrentFlow;
    let language: string;
    let refreshApp: () => void;
    function ComponentProbe({name}: {name: 'first' | 'second'}) {
      const component = useContext(ComponentContext);
      components[name] = component;
      ++renders[name];
      return <span data-testid={name}>{String(component.designMode)}</span>;
    }
    function PlainComponent() {
      ++renders.plain;
      return <span>ordinary component</span>;
    }
    function OutsideComponent() {
      const component = useContext(ComponentContext);
      return <span data-testid="outside">{String(component.designMode)}</span>;
    }
    function Panel() {
      activeStage = useActiveDesignerStage();
      context = useContext(TicloCurrentFlowContext);
      language = useContext(TicloLayoutContextType).language;
      return <span data-testid="selection">{activeStage?.selection.paths.join(',')}</span>;
    }
    main.updateValue(
      'content',
      <>
        <ComponentProbe name="first" />
        <PlainComponent />
      </>
    );
    (secondFlow.getValue('#main') as Block).updateValue('content', <ComponentProbe name="second" />);
    const [, conn] = makeLocalConnection(Root.instance, true, undefined, false);
    function App() {
      const [version, setVersion] = useState(0);
      refreshApp = () => setVersion((value) => value + 1);
      return (
        <DesignerApp value={{language: version ? 'zh' : 'en'}}>
          <DesignerStage root={Root.instance} conn={conn} basePath={path} />
          <DesignerStage root={Root.instance} conn={conn} basePath={secondPath} />
          <OutsideComponent />
          <Panel />
        </DesignerApp>
      );
    }
    const [, div] = loadTemplate(
      <StrictMode>
        <App />
      </StrictMode>
    );
    await shouldHappen(() => components.first && components.second && activeStage?.basePath === secondPath);
    context.onFlowFocus(path);
    await shouldHappen(() => activeStage?.basePath === path);
    const initialRenders = {...renders};
    const componentContext = components.first;
    expect(div.querySelector('[data-testid="outside"]').textContent).toBe('false');

    expect(componentContext.select([a])).toBe(true);
    expect(componentContext.select([a])).toBe(false);
    expect(componentContext.addSelection([b, a, `${path}.outside`])).toBe(true);
    expect(componentContext.addSelection([a, b])).toBe(false);
    expect(componentContext.addSelection([`${path}.outside`, `${path}.missing`])).toBe(false);
    await shouldHappen(() => activeStage.selection.blocks.length === 2);
    expect(activeStage.selection).toEqual({blocks: [a, b], paths: [`${path}.#main.a`, `${path}.#main.b`]});
    expect(div.querySelector('[data-testid="selection"]').textContent).toBe(`${path}.#main.a,${path}.#main.b`);
    expect(components.first).toBe(componentContext);
    expect(renders).toEqual(initialRenders);

    context.onFlowFocus(secondPath);
    await shouldHappen(() => activeStage?.basePath === secondPath);
    refreshApp();
    await shouldHappen(() => language === 'zh');
    context.onFlowFocus(path);
    await shouldHappen(() => activeStage?.basePath === path);
    expect(activeStage.select([`${path}.#main.a`])).toBe(false);
    await shouldHappen(() => activeStage.selection.paths.length === 1);
    expect(renders).toEqual(initialRenders);
    expect(activeStage.select).toBe(componentContext.select);
    expect(activeStage.addSelection).toBe(componentContext.addSelection);

    activeStage.setDesignMode(false);
    await shouldHappen(
      () => div.querySelector('[data-testid="first"]').textContent === 'false' && !activeStage.designMode
    );
    expect(activeStage.designMode).toBe(false);
    expect(renders.first).toBeGreaterThan(initialRenders.first);
    expect(renders.second).toBeGreaterThan(initialRenders.second);
    expect(div.querySelector('[data-testid="second"]').textContent).toBe('false');
    expect(renders.plain).toBe(initialRenders.plain);
    expect(div.querySelector('[data-testid="outside"]').textContent).toBe('false');
    expect(components.first.select).toBe(componentContext.select);
    expect(components.first.addSelection).toBe(componentContext.addSelection);
    activeStage.setDesignMode(true);
    await shouldHappen(
      () => div.querySelector('[data-testid="first"]').textContent === 'true' && activeStage.designMode
    );
  });

  it('limits added selections to siblings after a cross-parent outline selection', async () => {
    const flow = Root.instance.addFlow(path, {
      '#main': {
        '#is': 'react:div',
        '#order': ['a', 'b'],
        'a': {
          '#is': 'react:div',
          '#order': ['c', 'd'],
          'c': {'#is': 'react:p', 'content': 'C'},
          'd': {'#is': 'react:p', 'content': 'D'},
        },
        'b': {'#is': 'react:p', 'content': 'B'},
      },
    });
    const main = flow.getValue('#main') as Block;
    const a = main.getValue('a') as Block;
    const b = main.getValue('b') as Block;
    const c = a.getValue('c') as Block;
    const d = a.getValue('d') as Block;
    const [, conn] = makeLocalConnection(Root.instance, true, undefined, false);
    let stage: DesignerStageContextValue;
    function Panel(): null {
      stage = useActiveDesignerStage();
      return null;
    }
    const [, div] = loadTemplate(
      <DesignerApp value={{}}>
        <DesignerStage root={Root.instance} conn={conn} basePath={path} />
        <Panel />
      </DesignerApp>
    );
    await shouldHappen(() => stage?.main === main && div.querySelectorAll('p').length === 3);

    stage.select([b, c]);
    await shouldHappen(() => stage.selection.blocks.length === 2);
    expect(stage.selection.blocks).toEqual([b, c]);
    expect(stage.addSelection([`${path}.missing`])).toBe(false);
    expect(stage.addSelection([c])).toBe(false);
    await shouldHappen(() => stage.selection.blocks.length === 1);
    expect(stage.selection).toEqual({blocks: [c], paths: [`${path}.#main.a.c`]});

    stage.select([b, c]);
    expect(stage.addSelection([`${path}.missing`])).toBe(false);
    await shouldHappen(() => stage.selection.blocks.length === 2);
    expect(stage.selection.blocks).toEqual([b, c]);

    stage.select([b, c]);
    expect(stage.addSelection([`${path}.#main.a.d`])).toBe(true);
    await shouldHappen(() => stage.selection.blocks[1] === d);
    expect(stage.selection).toEqual({
      blocks: [c, d],
      paths: [`${path}.#main.a.c`, `${path}.#main.a.d`],
    });
    expect(stage.addSelection([d])).toBe(false);

    const parent = div.querySelector('.ticl-d-page > div > div');
    parent.dispatchEvent(new MouseEvent('mousedown', {bubbles: true, ctrlKey: true}));
    parent.dispatchEvent(new MouseEvent('mouseup', {bubbles: true, ctrlKey: true}));
    await shouldHappen(() => stage.selection.blocks.length === 1 && stage.selection.blocks[0] === a);
    expect(stage.selection.paths).toEqual([`${path}.#main.a`]);
    const sibling = div.querySelector('.ticl-d-page > div > p');
    sibling.dispatchEvent(new MouseEvent('mousedown', {bubbles: true, ctrlKey: true}));
    sibling.dispatchEvent(new MouseEvent('mouseup', {bubbles: true, ctrlKey: true}));
    await shouldHappen(() => stage.selection.blocks.length === 2);
    expect(stage.selection.blocks).toEqual([a, b]);

    expect(stage.addSelection([c, b, `${path}.missing`, c])).toBe(true);
    await shouldHappen(() => stage.selection.blocks.length === 1 && stage.selection.blocks[0] === c);
    expect(stage.selection.paths).toEqual([`${path}.#main.a.c`]);
  });

  it('shares global design mode with panels and stages opened later while retaining stage selection', async () => {
    const flow = Root.instance.addFlow(path, {'#main': {'#is': 'react:p', 'content': 'First'}});
    const secondPath = `${path}Second`;
    Root.instance.addFlow(secondPath, {'#main': {'#is': 'react:p', 'content': 'Second'}});
    const main = flow.getValue('#main') as Block;
    const [, conn] = makeLocalConnection(Root.instance, true, undefined, false);
    let stage: DesignerStageContextValue;
    let openSecond: () => void;
    function ToolBox() {
      const {designMode, setDesignMode} = useContext(DesignerLayoutContextType);
      stage = useActiveDesignerStage();
      return <button onClick={() => setDesignMode(!designMode)}>{designMode ? 'Design' : 'Preview'}</button>;
    }
    function App() {
      const [showSecond, setShowSecond] = useState(false);
      openSecond = () => setShowSecond(true);
      return (
        <DesignerApp value={{}}>
          <ToolBox />
          <DesignerStage root={Root.instance} conn={conn} basePath={path} />
          {showSecond && <DesignerStage root={Root.instance} conn={conn} basePath={secondPath} />}
        </DesignerApp>
      );
    }
    const [, div] = loadTemplate(<App />);
    await shouldHappen(() => stage?.main === main);
    stage.select([main]);
    await shouldHappen(() => stage.selection.blocks[0] === main);
    const toggle = div.querySelector('button');
    toggle.click();
    await shouldHappen(() => !stage.designMode);
    expect(div.querySelector('.ticl-d-stage-design')).toBeNull();
    expect(stage.selection.blocks).toEqual([main]);
    openSecond();
    await shouldHappen(() => stage.basePath === secondPath && div.querySelectorAll('.ticl-d-stage').length === 2);
    expect(stage.designMode).toBe(false);
    expect(div.querySelector('.ticl-d-stage-design')).toBeNull();
    toggle.click();
    await shouldHappen(() => div.querySelectorAll('.ticl-d-stage-design').length === 2 && stage.designMode);
    expect(stage.designMode).toBe(true);
    await shouldHappen(() => div.querySelectorAll('.ticl-d-selection-rect').length === 1);
  });

  it('does not update editor contexts when only design mode changes', async () => {
    let layoutRenders = 0;
    let currentFlowRenders = 0;
    function LayoutPanel(): React.ReactNode {
      useContext(TicloLayoutContextType);
      layoutRenders++;
      return null;
    }
    function CurrentFlowPanel(): React.ReactNode {
      useContext(TicloCurrentFlowContext);
      currentFlowRenders++;
      return null;
    }
    function Toggle() {
      const {designMode, setDesignMode} = useContext(DesignerLayoutContextType);
      return <button onClick={() => setDesignMode(!designMode)}>{designMode ? 'Design' : 'Preview'}</button>;
    }
    const [, div] = loadTemplate(
      <DesignerApp value={{}}>
        <LayoutPanel />
        <CurrentFlowPanel />
        <Toggle />
      </DesignerApp>
    );
    await shouldHappen(() => div.querySelector('button')?.textContent === 'Design');
    const initialLayoutRenders = layoutRenders;
    const initialCurrentFlowRenders = currentFlowRenders;
    div.querySelector('button').click();
    await shouldHappen(() => div.querySelector('button')?.textContent === 'Preview');
    expect(layoutRenders).toBe(initialLayoutRenders);
    expect(currentFlowRenders).toBe(initialCurrentFlowRenders);
  });

  it('keeps the outline tree stable when design mode changes without changing its inputs', async () => {
    const flow = Root.instance.addFlow(path, {'#main': {'#is': 'react:p', 'content': 'Page'}});
    const [, conn] = makeLocalConnection(Root.instance, true, undefined, false);
    let stage: DesignerStageContextValue;
    function Toggle() {
      const {designMode, setDesignMode} = useContext(DesignerLayoutContextType);
      stage = useActiveDesignerStage();
      return <button onClick={() => setDesignMode(!designMode)}>Toggle</button>;
    }
    const renderTree = vi.spyOn(NodeTree.prototype, 'renderImpl');
    try {
      const [, div] = loadTemplate(
        <DesignerApp value={{}}>
          <DesignerStage root={Root.instance} conn={conn} basePath={path} />
          <DesignerNodeTree />
          <Toggle />
        </DesignerApp>,
        'editor'
      );
      await shouldHappen(
        () => stage?.main === flow.getValue('#main') && div.querySelector('.ticl-e-tree-arr[style*="rotate(90deg)"]')
      );
      const previousRenders = renderTree.mock.calls.length;
      div.querySelector('button').click();
      await shouldHappen(() => stage && !stage.designMode);
      expect(renderTree).toHaveBeenCalledTimes(previousRenders);
    } finally {
      renderTree.mockRestore();
    }
  });

  it('synchronizes the main node tree with both selection caches and the active stage', async () => {
    const flow = Root.instance.addFlow(path, {
      '#main': {
        '#is': 'react:div',
        '#order': ['a', 'b'],
        'a': {'#is': 'react:p', 'content': 'First'},
        'b': {'#is': 'react:p', 'content': 'Second'},
      },
      'outside': {'#is': 'react:p', 'content': 'Not in page'},
    });
    const secondPath = `${path}Second`;
    Root.instance.addFlow(secondPath, {'#main': {'#is': 'react:p', 'content': 'Other page'}});
    const main = flow.getValue('#main') as Block;
    const a = main.getValue('a') as Block;
    const b = main.getValue('b') as Block;
    const outside = flow.getValue('outside') as Block;
    const [, conn] = makeLocalConnection(Root.instance, true, undefined, false);
    let activeStage: DesignerStageContextValue;
    let context: TicloCurrentFlow;
    function PanelProbe() {
      activeStage = useActiveDesignerStage();
      context = useContext(TicloCurrentFlowContext);
      return <DesignerNodeTree />;
    }
    const [, div] = loadTemplate(
      <StrictMode>
        <DesignerApp value={{}}>
          <DesignerStage root={Root.instance} conn={conn} basePath={path} />
          <DesignerStage root={Root.instance} conn={conn} basePath={secondPath} />
          <div style={{height: 300}}>
            <PanelProbe />
          </div>
        </DesignerApp>
      </StrictMode>,
      'editor'
    );
    const tree = () => div.querySelector('.ticl-d-node-tree') as HTMLElement;
    const selected = () =>
      Array.from(tree().querySelectorAll('.ticl-e-tree-node-selected .ticl-e-tree-node-text')).map(
        (node) => node.textContent
      );
    await shouldHappen(() => activeStage?.basePath === secondPath && tree().querySelector('.ticl-e-tree-node'));
    context.onFlowFocus(path);
    await shouldHappen(
      () =>
        activeStage?.main === main &&
        tree().querySelector('.ticl-e-tree-node-text[title="#main"]') &&
        querySingle("//div.ticl-e-tree-node-text[text()='b']", tree())
    );
    expect(
      Array.from(tree().querySelectorAll('.ticl-e-node-tree .ticl-e-tree-node-text')).find(
        (el) => el.textContent === path
      )
    ).toBeUndefined();
    expect(querySingle("//div.ticl-e-tree-node-text[text()='outside']", tree())).toBeNull();

    const page = div.querySelector('.ticl-d-page');
    const [first, second] = page.querySelectorAll('p');
    first.dispatchEvent(new MouseEvent('mousedown', {bubbles: true}));
    first.dispatchEvent(new MouseEvent('mouseup', {bubbles: true}));
    second.dispatchEvent(new MouseEvent('mousedown', {bubbles: true, ctrlKey: true}));
    second.dispatchEvent(new MouseEvent('mouseup', {bubbles: true, ctrlKey: true}));
    await shouldHappen(() => activeStage.selection.blocks.length === 2 && selected().length === 2);
    expect(activeStage.selection).toEqual({blocks: [a, b], paths: [`${path}.#main.a`, `${path}.#main.b`]});
    second.dispatchEvent(new MouseEvent('mousedown', {bubbles: true, ctrlKey: true}));
    second.dispatchEvent(new MouseEvent('mouseup', {bubbles: true, ctrlKey: true}));
    await shouldHappen(() => activeStage.selection.blocks.length === 1 && selected().length === 1);
    expect(activeStage.selection.blocks).toEqual([a]);
    page.querySelector('div:not(.ticl-d-input-layer)').dispatchEvent(new MouseEvent('mousedown', {bubbles: true}));
    page.querySelector('div:not(.ticl-d-input-layer)').dispatchEvent(new MouseEvent('mouseup', {bubbles: true}));
    await shouldHappen(
      () =>
        activeStage.selection.blocks[0] === main &&
        tree().querySelector('.ticl-e-tree-node-selected .ticl-e-tree-node-text[title="#main"]')
    );

    context.activeStage.select([`${path}.#main.a`]);
    await shouldHappen(() => selected().includes('a'));
    expect(activeStage.selection).toEqual({blocks: [a], paths: [`${path}.#main.a`]});
    querySingle("//div.ticl-e-tree-node-text[text()='b']", tree()).click();
    await shouldHappen(() => activeStage.selection.blocks[0] === b);
    expect(activeStage.selection.paths).toEqual([`${path}.#main.b`]);
    querySingle("//div.ticl-e-tree-node-text[text()='a']", tree()).dispatchEvent(
      new MouseEvent('click', {bubbles: true, ctrlKey: true})
    );
    await shouldHappen(() => activeStage.selection.blocks.length === 2);
    expect(activeStage.selection).toEqual({blocks: [b, a], paths: [`${path}.#main.b`, `${path}.#main.a`]});

    main.deleteValue('b');
    await shouldHappen(() => activeStage.selection.blocks.length === 1 && activeStage.selection.blocks[0] === a);
    expect(activeStage.selection.paths).toEqual([`${path}.#main.a`]);
    await shouldHappen(() => !querySingle("//div.ticl-e-tree-node-text[text()='b']", tree()));
    main.deleteValue('a');
    const replacementChild = main.createBlock('a');
    replacementChild.setValue('#is', 'react:span');
    replacementChild.setValue('#label', 'Replacement A');
    await shouldHappen(() => tree().textContent.includes('Replacement A'));
    expect(activeStage.selection).toEqual({blocks: [], paths: []});
    activeStage.select([`${path}.outside`]);
    await shouldHappen(() => activeStage.selection.blocks[0] === outside);
    expect(activeStage.selection.paths).toEqual([`${path}.outside`]);
    activeStage.select([`${secondPath}.#main`, `${path}.missing`]);
    await shouldHappen(() => activeStage.selection.paths.length === 0);
    activeStage.select([main, main]);
    await shouldHappen(() => activeStage.selection.blocks.length === 1);
    context.onFlowFocus(secondPath);
    await shouldHappen(() => activeStage?.basePath === secondPath && selected().length === 0);
    expect(querySingle("//div.ticl-e-tree-node-text[text()='a']", tree())).toBeNull();
    activeStage.select([`${secondPath}.#main`]);
    await shouldHappen(() => activeStage.selection.paths.length === 1);
    context.onFlowFocus(path);
    await shouldHappen(() => activeStage?.main === main && selected().length === 1);
    expect(activeStage.selection).toEqual({blocks: [main], paths: [`${path}.#main`]});

    flow.deleteValue('#main');
    await shouldHappen(
      () =>
        activeStage.main === null &&
        activeStage.selection.paths.length === 0 &&
        !tree().querySelector('.ticl-e-tree-node-text[title="#main"]')
    );
    expect(tree().querySelector('.ticl-e-tree-node')).toBeNull();
    const replacement = flow.createBlock('#main');
    replacement.setValue('#is', 'react:p');
    await shouldHappen(
      () =>
        activeStage.main === replacement &&
        tree().querySelector('.ticl-e-tree-node-text[title="#main"]') &&
        tree().querySelectorAll('.ticl-e-node-tree .ticl-e-tree-node').length === 1
    );
    expect(activeStage.selection.blocks).toEqual([]);
  });

  it('expands selected ancestors and restores them on stage switches', async () => {
    const flow = Root.instance.addFlow(path, {
      '#main': {
        '#is': 'react:div',
        '#order': ['outer'],
        'outer': {
          '#is': 'react:div',
          '#order': ['inner', 'other'],
          'inner': {
            '#is': 'react:div',
            '#order': ['first', 'second'],
            'first': {'#is': 'react:p', 'content': 'First'},
            'second': {'#is': 'react:p', 'content': 'Second'},
          },
          'other': {'#is': 'react:div', '#order': ['unrelated'], 'unrelated': {'#is': 'react:p'}},
        },
      },
    });
    const secondPath = `${path}Second`;
    Root.instance.addFlow(secondPath, {'#main': {'#is': 'react:p'}});
    const firstPath = `${path}.#main.outer.inner.first`;
    const secondChildPath = `${path}.#main.outer.inner.second`;
    let stage: DesignerStageContextValue;
    let context: TicloCurrentFlow;
    function Panel() {
      stage = useActiveDesignerStage();
      context = useContext(TicloCurrentFlowContext);
      return <DesignerNodeTree />;
    }
    const [, conn] = makeLocalConnection(Root.instance);
    const [, div] = loadTemplate(
      <StrictMode>
        <DesignerApp value={{}}>
          <DesignerStage root={Root.instance} conn={conn} basePath={path} />
          <DesignerStage root={Root.instance} conn={conn} basePath={secondPath} />
          <div style={{height: 300}}>
            <Panel />
          </div>
        </DesignerApp>
      </StrictMode>,
      'editor'
    );
    const tree = () => div.querySelector<HTMLElement>('.ticl-d-node-tree');
    const node = (name: string) => querySingle(`//div.ticl-e-tree-node-text[text()='${name}']`, tree());
    const selected = () =>
      Array.from(tree().querySelectorAll('.ticl-e-tree-node-selected .ticl-e-tree-node-text')).map(
        (node) => node.textContent
      );
    await shouldHappen(() => stage?.basePath === secondPath);
    context.onFlowFocus(path);
    await shouldHappen(() => stage?.basePath === path && node('outer'));
    stage.select([firstPath, secondChildPath]);
    await shouldHappen(() => selected().length === 2);
    expect(selected()).toEqual(['first', 'second']);
    expect(node('unrelated')).toBeNull();

    querySingle("//div.ticl-e-tree-node-text[text()='outer']/../../div.ticl-e-tree-arr", tree()).click();
    await shouldHappen(() => !node('first'));
    expect(stage.selection.paths).toEqual([firstPath, secondChildPath]);
    stage.select([firstPath]);
    await shouldHappen(() => selected().join() === 'first');

    context.onFlowFocus(secondPath);
    await shouldHappen(() => stage?.basePath === secondPath && !node('first'));
    context.onFlowFocus(path);
    await shouldHappen(() => stage?.basePath === path && selected().join() === 'first');

    querySingle("//div.ticl-e-tree-node-text[text()='inner']/../../div.ticl-e-tree-arr", tree()).click();
    await shouldHappen(() => !node('first'));
    stage.select([flow.queryValue('#main.outer.inner') as Block]);
    await shouldHappen(() => selected().join() === 'inner');
    expect(node('first')).toBeNull();
  });

  it('filters both trees independently, follows stage focus, and skips hidden nodes in range selection', async () => {
    const functionId = 'designer-filter:function-extra';
    const nodeId = 'designer-filter:node-extra';
    globalFunctions.addFactory(
      null,
      {name: 'function-extra', properties: [], tags: ['function-extra']},
      'designer-filter'
    );
    globalFunctions.addFactory(null, {name: 'node-extra', properties: [], tags: ['node-extra']}, 'designer-filter');
    try {
      const flow = Root.instance.addFlow(path, {
        '#main': {
          '#is': 'react:div',
          '#order': ['a', 'hidden', 'b', 'extra'],
          'a': {'#is': 'react:p', 'content': 'First'},
          'hidden': {'#is': 'add'},
          'b': {'#is': 'react:span', 'content': 'Second'},
          'extra': {'#is': nodeId},
        },
      });
      const main = flow.getValue('#main') as Block;
      const [, conn] = makeLocalConnection(Root.instance, true, undefined, false);
      let context: TicloCurrentFlow;
      let functions: FunctionTree;
      function Panels() {
        context = useContext(TicloCurrentFlowContext);
        return (
          <>
            <FunctionTree
              ref={(value) => {
                functions = value;
              }}
              conn={conn}
              tags={context.activeStage?.functionTreeTags}
              search="extra"
              style={{height: 300}}
            />
            <div style={{height: 300}}>
              <DesignerNodeTree />
            </div>
          </>
        );
      }
      const [, div] = loadTemplate(
        <DesignerApp value={{}}>
          <DesignerStage
            root={Root.instance}
            conn={conn}
            basePath={path}
            functionTreeTags={['react-comp', 'function-extra']}
            nodeTreeTags={['react-comp', 'node-extra']}
          />
          <Panels />
        </DesignerApp>,
        'editor'
      );
      const functionIds = () =>
        functions?.list.filter((item) => item.desc?.properties).map((item) => item.desc.id) ?? [];
      const tree = () => div.querySelector<HTMLElement>('.ticl-d-node-tree');
      const node = (name: string) => querySingle(`//div.ticl-e-tree-node-text[text()='${name}']`, tree());
      await shouldHappen(() => context?.activeStage?.kind === 'designer' && functionIds().includes(functionId));
      expect(functionIds()).toEqual([functionId]);
      expect(functions.list.some((item) => item.key === 'designer-filter:')).toBe(true);
      await shouldHappen(() => node('a') && node('b') && node('extra'));
      expect(node('hidden')).toBeNull();
      node('a').click();
      node('b').dispatchEvent(new MouseEvent('click', {bubbles: true, shiftKey: true}));
      await shouldHappen(() => context.activeStage.selection.paths.length === 2);
      expect(context.activeStage.selection.paths).toEqual([`${path}.#main.a`, `${path}.#main.b`]);

      (main.getValue('hidden') as Block).setValue('#is', 'react:p');
      await shouldHappen(() => node('hidden'));
      (main.getValue('hidden') as Block).setValue('#is', 'add');
      await shouldHappen(() => !node('hidden'));

      const secondPath = `${path}Second`;
      const dataflow = {
        id: 'dataflow',
        basePath: secondPath,
        kind: 'dataflow',
        selection: {paths: [] as string[]},
        select: () => {},
      };
      context.registerStage(dataflow);
      context.onFlowFocus(secondPath);
      await shouldHappen(() => context.activeStage === dataflow && functionIds().includes(nodeId));
      expect(functionIds()).toEqual([functionId, nodeId]);
      expect(tree().querySelector('.ticl-e-tree-node')).toBeNull();
      context.onFlowFocus(path);
      await shouldHappen(() => context.activeStage?.kind === 'designer' && !functionIds().includes(nodeId));
      expect(functionIds()).toEqual([functionId]);
      context.unregisterStage(dataflow.id);
    } finally {
      globalFunctions.delete(functionId);
      globalFunctions.delete(nodeId);
    }
  });

  it('includes ui-addon in default functionTreeTags and nodeTreeTags', async () => {
    const flow = Root.instance.addFlow(path, {
      '#main': {'#is': 'react:div', '#order': ['child'], 'child': {'#is': 'react:p', 'content': 'Hi'}},
    });
    const uiAddonId = 'designer-default:ui-addon-check';
    globalFunctions.addFactory(null, {name: 'ui-addon-check', properties: [], tags: ['ui-addon']}, 'designer-default');
    try {
      const main = flow.getValue('#main') as Block;
      const child = main.getValue('child') as Block;
      const addon = child.createBlock('#-addon');
      addon.setValue('#is', uiAddonId);
      child.setValue('#addon', ['#-addon']);

      const [, conn] = makeLocalConnection(Root.instance, true, undefined, false);
      let context: TicloCurrentFlow;
      function Capture(): null {
        context = useContext(TicloCurrentFlowContext);
        return null;
      }
      loadTemplate(
        <DesignerApp value={{}}>
          <DesignerStage root={Root.instance} conn={conn} basePath={path} />
          <Capture />
        </DesignerApp>,
        'editor'
      );
      await shouldHappen(() => context?.activeStage?.kind === 'designer');
      expect(context.activeStage.functionTreeTags).toContain('ui-addon');
      expect(context.activeStage.nodeTreeTags).toContain('ui-addon');
      expect(context.activeStage.functionTreeTags).toContain('ui-table-column');
      expect(context.activeStage.nodeTreeTags).toContain('ui-table-column');
    } finally {
      globalFunctions.delete(uiAddonId);
    }
  });

  it('bulk closes only eligible sibling stage tabs and keeps a shared flow loaded', async () => {
    await initEditor();
    const root = new Root();
    const storage = new MemoryFlowStorage();
    const path = '+main.Page';
    const dirtyPath = '+main.Edited';
    await storage.saveLibraryMetadata('main', {});
    await storage.saveFlow(null, {'#main': {'#is': 'react:div'}, 'left': {'#is': ''}, 'right': {'#is': ''}}, path);
    await storage.saveFlow(null, {value: 1}, dirtyPath);
    await root.setStorage(storage);
    await root.start({main: {flows: ['Page', 'Edited']}});
    const [, conn] = makeLocalConnection(root);
    const save = vi.fn();
    const flowTab = BlockStagePane.createDockTab(path, conn, undefined, save);
    const dirty = BlockStagePane.createDockTab(dirtyPath, conn, undefined, save);
    const left = BlockStagePane.createDockTab(`${path}.left`, conn);
    const right = BlockStagePane.createDockTab(`${path}.right`, conn);
    const otherPanel = BlockStagePane.createDockTab(`${path}.#main`, conn);
    let layout: DockLayout;
    const id = `designer:${path}`;
    const designer = createStageTab(
      {id, path, conn, onSave: save},
      <DesignerStage root={root} conn={conn} basePath={path} stageId={id} />
    );
    try {
      const [, div] = loadTemplate(
        <DesignerApp value={{}}>
          <DockLayout
            ref={(value) => {
              layout = value;
            }}
            defaultLayout={{
              dockbox: {
                mode: 'horizontal',
                children: [
                  {id: 'main', tabs: [left, flowTab, designer, dirty, right], activeId: left.id},
                  {tabs: [otherPanel]},
                ],
              },
            }}
            style={{width: 1000, height: 500}}
          />
        </DesignerApp>,
        'editor'
      );
      const menuItem = async (id: string, label: string) => {
        const visibleMenu = '.ant-dropdown:not(.ant-dropdown-hidden)';
        await shouldHappen(() => !document.querySelector(visibleMenu));
        const tab = await shouldHappen(() => div.querySelector(`.dock-tab[data-node-key="${id}"]`));
        await userEvent.click(tab, {button: 'right', position: {x: 3, y: 8}});
        return shouldHappen(() =>
          [...document.querySelectorAll<HTMLElement>(`${visibleMenu} .ant-dropdown-menu-item`)].find(
            (item) => item.textContent === label
          )
        );
      };
      await shouldHappen(
        () =>
          div.querySelector('.ticl-d-page') &&
          dirty.stage.canCloseWithoutSaving() &&
          designer.stage.canCloseWithoutSaving() &&
          flowTab.stage.canCloseWithoutSaving()
      );
      const closeRight = await menuItem(id, 'Close Tabs to the Right');
      await conn.setValue(`${dirtyPath}.value`, 2, true);
      await shouldHappen(() => div.querySelector(`[data-node-key="${dirty.id}"] .ticl-e-stage-panel-save`));
      closeRight.click();
      await shouldHappen(() => !layout.find(right.id));
      expect(layout.find(left.id)).toBeDefined();
      expect(layout.find(flowTab.id)).toBeDefined();
      expect(layout.find(designer.id)).toBeDefined();
      expect(layout.find(dirty.id)).toBeDefined();

      (await menuItem(flowTab.id, 'Close Other Tabs')).click();
      await expect.poll(() => [left.id, id, flowTab.id].filter((tabId) => layout.find(tabId))).toEqual([flowTab.id]);
      await shouldHappen(() => !div.querySelector('.ticl-d-stage'));
      expect(root.getFlowState({library: 'main', kind: 'flow', name: 'Page'})).toBe('enabled');
      for (const tab of [flowTab, dirty, otherPanel]) expect(layout.find(tab.id)).toBeDefined();
      expect(root.queryValue(`${dirtyPath}.value`)).toBe(2);
      expect(save).not.toHaveBeenCalled();
    } finally {
      removeLastTemplate();
      destroyLastLocalConnection();
      await root.stop({discardChanges: true});
      root.destroy();
    }
  });

  it('unloads clean and dirty ordinary flows on DesignerStage close and closes their Dataflow tabs, while keeping modules loaded', async () => {
    await initEditor();
    const root = new Root();
    const storage = new MemoryFlowStorage();
    await storage.saveLibraryMetadata('main', {});
    const cleanData: DataMap = {'#main': {'#is': 'react:div', 'content': 'Clean'}};
    const dirtyData: DataMap = {'#main': {'#is': 'react:div', 'content': 'Dirty'}};
    const moduleData: DataMap = {'#is': '', '#main': {'#is': 'react:div', 'content': 'Module'}};
    storage.saveFlow(null, cleanData, '+main.CleanPage');
    storage.saveFlow(null, dirtyData, '+main.DirtyPage');
    storage.saveModule('+main', 'Mod', moduleData);
    await root.setStorage(storage);
    await root.start({main: {flows: ['CleanPage', 'DirtyPage']}});
    await root.loadFlow({library: 'main', kind: 'module', name: 'Mod'});

    const [, conn] = makeLocalConnection(
      root,
      true,
      {
        maxMessageSize: Infinity,
        maxValueSize: Infinity,
      },
      false
    );
    const cleanPath = '+main.CleanPage';
    const dirtyPath = '+main.DirtyPage';
    const modPath = '+main.:Mod';
    const cleanDesignerId = `designer:${cleanPath}`;
    const cleanDataflowId = `blockEditor:${cleanPath}`;
    const dirtyDesignerId = `designer:${dirtyPath}`;
    const dirtyDataflowId = `blockEditor:${dirtyPath}`;
    const modDesignerId = `designer:${modPath}`;

    let layout: DockLayout;
    const cleanTab = {
      id: cleanDesignerId,
      group: 'main',
      title: <BlockStageTabButton conn={conn} id={cleanDesignerId} path={cleanPath} />,
      content: <DesignerStage root={root} conn={conn} basePath={cleanPath} stageId={cleanDesignerId} />,
    };
    const dirtyTab = createStageTab(
      {id: dirtyDesignerId, path: dirtyPath, conn, onSave: vi.fn()},
      <DesignerStage root={root} conn={conn} basePath={dirtyPath} stageId={dirtyDesignerId} />
    );
    const modTab = {
      id: modDesignerId,
      group: 'main',
      title: <BlockStageTabButton conn={conn} id={modDesignerId} path={modPath} />,
      content: <DesignerStage root={root} conn={conn} basePath={modPath} stageId={modDesignerId} />,
    };
    try {
      const [, div] = loadTemplate(
        <DesignerApp value={{}}>
          <DockLayout
            ref={(value) => {
              layout = value;
            }}
            groups={{main: {panelExtra: (panel) => <StagePanelFocus panel={panel} />}}}
            defaultLayout={{
              dockbox: {
                mode: 'horizontal',
                children: [
                  {id: 'cleanPanel', tabs: [cleanTab, BlockStagePane.createDockTab(cleanPath, conn)]},
                  {
                    id: 'dirtyPanel',
                    tabs: [dirtyTab, BlockStagePane.createDockTab(dirtyPath, conn, undefined, vi.fn())],
                  },
                  {id: 'modPanel', tabs: [modTab]},
                ],
              },
            }}
            style={{width: 800, height: 500}}
          />
        </DesignerApp>,
        'editor'
      );

      await shouldHappen(
        () =>
          Array.from(div.querySelectorAll('.ticl-d-page')).some((el) => el.textContent === 'Module') &&
          div.querySelectorAll('.ticl-d-stage').length === 3 &&
          layout?.find(cleanDataflowId) &&
          layout?.find(cleanDesignerId) &&
          layout?.find(dirtyDataflowId) &&
          layout?.find(dirtyDesignerId)
      );

      // Make DirtyPage dirty before closing its Designer tab via the red close button.
      await conn.setValue(`${dirtyPath}.#main.content`, 'Edited Dirty', true);
      const dirtyFlow = root.queryValue(dirtyPath) as Flow;
      await shouldHappen(() => dirtyFlow.getValue('@has-change') === true);

      // Close CleanPage's Designer tab -> CleanPage unloads and its Dataflow tab auto-closes.
      layout.dockMove(layout.find(cleanDesignerId) as any, null, 'remove');
      await shouldHappen(() => root.getFlowState({library: 'main', kind: 'flow', name: 'CleanPage'}) === 'unloaded');
      await shouldHappen(() => !layout.find(cleanDataflowId), 1500, 'Dataflow tab closes on flow unload');

      // Close DirtyPage's Designer tab via the red close button -> unloads, discards changes, and closes its Dataflow tab.
      const dirtySaveBox = await shouldHappen(() =>
        div.querySelector<HTMLElement>(`[data-node-key="${dirtyDesignerId}"] .ticl-e-stage-panel-save`)
      );
      const dirtyCloseBtn = dirtySaveBox.querySelector('.anticon-close').closest('button');
      dirtyCloseBtn.dispatchEvent(
        new PointerEvent('pointerdown', {bubbles: true, cancelable: true, pointerType: 'mouse'})
      );
      dirtyCloseBtn.dispatchEvent(new PointerEvent('click', {bubbles: true, cancelable: true, pointerType: 'mouse'}));
      await shouldHappen(() => !layout.find(dirtyDesignerId), 1500, 'Dirty Designer tab closes');
      await shouldHappen(() => root.getFlowState({library: 'main', kind: 'flow', name: 'DirtyPage'}) === 'unloaded');
      await shouldHappen(() => !layout.find(dirtyDataflowId), 1500, 'Dirty Dataflow tab closes on flow unload');
      const reloadedDirty = await root.loadFlow({library: 'main', kind: 'flow', name: 'DirtyPage'});
      expect(reloadedDirty.queryValue('#main.content')).toBe('Dirty');
      expect(reloadedDirty.getValue('@has-change')).toBeUndefined();

      // Close Module's Designer tab -> modules never auto-unload.
      layout.dockMove(layout.find(modDesignerId) as any, null, 'remove');
      await shouldHappen(() => div.querySelectorAll('.ticl-d-stage').length === 0);
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(root.getFlowState({library: 'main', kind: 'module', name: 'Mod'})).toBe('enabled');
    } finally {
      removeLastTemplate();
      destroyLastLocalConnection();
      await root.stop({discardChanges: true});
      root.destroy();
    }
  });

  it('keeps an empty flow loaded on Open with Dataflow Editor and resolves DesignerStage + PageInclude last-closer-wins', async () => {
    await initEditor();
    const root = new Root();
    const storage = new MemoryFlowStorage();
    await storage.saveLibraryMetadata('main', {});
    storage.saveFlow(null, {'#is': ''}, '+main.Empty');
    storage.saveFlow(
      null,
      {
        '#is': '',
        '#main': {
          '#is': 'react:div',
          '#order': ['inc'],
          'inc': {'#is': 'react:page-include', 'src': '+/BB.ticlo', '#closeMode': 'disable'},
        },
      },
      '+main.AA'
    );
    storage.saveFlow(null, {'#is': '', '#main': {'#is': 'react:span', 'content': 'BB'}}, '+main.BB');
    await root.setStorage(storage);
    await root.start({main: {flows: ['Empty', 'AA', 'BB']}});
    const [, conn] = makeLocalConnection(
      root,
      true,
      {
        maxMessageSize: Infinity,
        maxValueSize: Infinity,
      },
      false
    );

    type HarnessState = {showEmpty: boolean; showBB: boolean; showAA: boolean};
    let setHarness!: React.Dispatch<React.SetStateAction<HarnessState>>;
    function Harness() {
      const [{showEmpty, showBB, showAA}, setState] = useState<HarnessState>({
        showEmpty: true,
        showBB: true,
        showAA: true,
      });
      const [openedDataflow, setOpenedDataflow] = useState(false);
      setHarness = setState;
      return (
        <DesignerApp value={{}}>
          {showEmpty && !openedDataflow && (
            <DesignerStage
              root={root}
              conn={conn}
              basePath="+main.Empty"
              stageId="empty"
              onOpenDataflow={() => setOpenedDataflow(true)}
            />
          )}
          {showBB && <DesignerStage root={root} conn={conn} basePath="+main.BB" stageId="bb" />}
          {showAA && <DesignerStage root={root} conn={conn} basePath="+main.AA" stageId="aa" />}
        </DesignerApp>
      );
    }

    try {
      const [, div] = loadTemplate(<Harness />, 'editor');
      const dataflowBtn = await shouldHappen(() =>
        Array.from(div.querySelectorAll('button')).find((b) => b.textContent === 'Open with Dataflow Editor')
      );
      await shouldHappen(() => div.querySelector('.ticl-page-include span')?.textContent === 'BB');

      // Clicking "Open with Dataflow Editor" unmounts Empty's DesignerStage without unloading Empty.
      dataflowBtn.click();
      await shouldHappen(
        () => !Array.from(div.querySelectorAll('button')).some((b) => b.textContent === 'Open with Dataflow Editor')
      );
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(root.getFlowState({library: 'main', kind: 'flow', name: 'Empty'})).toBe('enabled');

      // Case 1: Close DesignerStage(BB) first while PageInclude(AA -> BB, disable) stays open -> BB stays enabled;
      // then close AA -> PageInclude is last closer -> BB becomes disabled.
      setHarness({showEmpty: false, showBB: false, showAA: true});
      await shouldHappen(() => div.querySelectorAll('.ticl-d-stage').length === 1);
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(root.getFlowState({library: 'main', kind: 'flow', name: 'BB'})).toBe('enabled');

      setHarness({showEmpty: false, showBB: false, showAA: false});
      await shouldHappen(() => root.getFlowState({library: 'main', kind: 'flow', name: 'BB'}) === 'disabled');
      await shouldHappen(() => root.getFlowState({library: 'main', kind: 'flow', name: 'AA'}) === 'unloaded');

      // Case 2: Reopen both (AA + BB); DesignerStage(BB) wakes BB; close AA first (PageInclude on) -> stays enabled;
      // then close DesignerStage(BB) -> DesignerStage is last closer -> BB unloads.
      await root.loadFlow({library: 'main', kind: 'flow', name: 'AA'});
      setHarness({showEmpty: false, showBB: true, showAA: true});
      await shouldHappen(() => root.getFlowState({library: 'main', kind: 'flow', name: 'BB'}) === 'enabled');
      await shouldHappen(() => div.querySelector('.ticl-page-include span')?.textContent === 'BB');
      const aaInc = root.queryValue('+main.AA.#main.inc') as Block;
      aaInc.setValue('#closeMode', 'on');

      setHarness({showEmpty: false, showBB: true, showAA: false});
      await shouldHappen(() => !div.querySelector('.ticl-page-include'));
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(root.getFlowState({library: 'main', kind: 'flow', name: 'BB'})).toBe('enabled');

      setHarness({showEmpty: false, showBB: false, showAA: false});
      await shouldHappen(() => root.getFlowState({library: 'main', kind: 'flow', name: 'BB'}) === 'unloaded');
    } finally {
      removeLastTemplate();
      destroyLastLocalConnection();
      await root.stop({discardChanges: true});
      root.destroy();
    }
  });

  it('selects the PageInclude host when clicking inside an included flow while keeping slotted AA children selectable', async () => {
    const root = new Root();
    const storage = new MemoryFlowStorage();
    await storage.saveLibraryMetadata('main', {});
    storage.saveFlow(
      null,
      {
        '#is': '',
        '#main': {
          '#is': 'react:div',
          '#order': ['inc'],
          'inc': {
            '#is': 'react:page-include',
            'src': '+/BB.ticlo',
            'style': {width: 200, height: 120},
            '#order': ['slotted'],
            'slotted': {
              '#is': 'react:span',
              '#optional': ['id'],
              'id': 'aa-slot',
              'style': {display: 'inline-block', width: 60, height: 30},
              'content': 'Slot',
            },
          },
        },
      },
      '+main.AA'
    );
    storage.saveFlow(
      null,
      {
        '#is': '',
        '#inputs': {'#is': '', '#custom': [{name: '#order', type: 'array'}]},
        '#main': {
          '#is': 'react:div',
          '#optional': ['id'],
          'id': 'bb-root',
          'style': {width: 200, height: 120},
          '~#order': '##.#inputs.#order',
          'content': 'BB Content',
        },
      },
      '+main.BB'
    );
    await root.setStorage(storage);
    await root.start({main: {flows: ['AA']}});
    const [, conn] = makeLocalConnection(
      root,
      true,
      {
        maxMessageSize: Infinity,
        maxValueSize: Infinity,
      },
      false
    );
    let stage: DesignerStageContextValue;
    function Probe(): null {
      stage = useActiveDesignerStage();
      return null;
    }
    const clickTarget = (target: Element) => {
      const rect = target.getBoundingClientRect();
      for (const type of ['pointerdown', 'pointerup']) {
        target.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            isPrimary: true,
            pointerId: 1,
            button: 0,
            buttons: type === 'pointerup' ? 0 : 1,
            clientX: rect.left + 2,
            clientY: rect.top + 2,
          })
        );
      }
    };
    try {
      const [, div] = loadTemplate(
        <DesignerApp value={{}}>
          <DesignerStage root={root} conn={conn} basePath="+main.AA" />
          <Probe />
        </DesignerApp>,
        'editor'
      );
      const bbRoot = await shouldHappen(() => div.querySelector<HTMLElement>('#bb-root'));
      const slotEl = await shouldHappen(() => div.querySelector<HTMLElement>('#aa-slot'));
      const incBlock = root.queryValue('+main.AA.#main.inc') as Block;
      const slotBlock = incBlock.getValue('slotted') as Block;

      expect(stage.elementMap.getBlock(bbRoot)).toBeUndefined();
      expect(stage.elementMap.getBlock(slotEl)).toBe(slotBlock);

      clickTarget(bbRoot);
      await shouldHappen(() => stage.selection.blocks[0] === incBlock);

      clickTarget(slotEl);
      await shouldHappen(() => stage.selection.blocks[0] === slotBlock);
    } finally {
      removeLastTemplate();
      destroyLastLocalConnection();
      await root.stop({discardChanges: true});
      root.destroy();
    }
  });

  it('contains position: fixed elements within the stage', async () => {
    Root.instance.addFlow(path, {
      '#main': {
        '#is': 'react:absolute',
        '#order': ['overlay'],
        'overlay': {
          '#is': 'react:div',
          '#optional': ['id'],
          'id': 'fixed-overlay',
          'style': {position: 'fixed', insetInlineEnd: 24, bottom: 24, width: 40, height: 40},
        },
      },
    });
    const [, conn] = makeLocalConnection(Root.instance);
    const [, div] = loadTemplate(
      <div style={{position: 'fixed', left: 20, top: 20, width: 320, height: 220}}>
        <DesignerStage root={Root.instance} conn={conn} basePath={path} />
      </div>
    );
    const stageEl = await shouldHappen(() => div.querySelector<HTMLElement>('.ticl-d-stage'));
    const overlayEl = await shouldHappen(() => div.querySelector<HTMLElement>('#fixed-overlay'));
    const stageRect = stageEl.getBoundingClientRect();
    const overlayRect = overlayEl.getBoundingClientRect();
    expect(Math.abs(overlayRect.right - (stageRect.right - 24))).toBeLessThanOrEqual(1);
    expect(Math.abs(overlayRect.bottom - (stageRect.bottom - 24))).toBeLessThanOrEqual(1);
  });
});
