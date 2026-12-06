import React, {useContext, useState} from 'react';
import {vi} from 'vitest';
import {simulate} from 'simulate-event';
import {DockLayout} from 'rc-dock';
import {Block, PropDispatcher, Root, type Flow} from '@ticlo/core';
import {MemoryFlowStorage} from '@ticlo/core/block/MemoryFlowStorage.ts';
import {destroyLastLocalConnection, makeLocalConnection} from '@ticlo/core/connect/LocalConnection.ts';
import {shouldHappen} from '@ticlo/core/util/test-util.ts';
import {WorkerFunctionGen} from '@ticlo/core/worker/WorkerFunctionGen.ts';
import {initEditor} from '../../../index.ts';
import {loadTemplate, removeLastTemplate} from '../../../util/test-util.ts';
import {BlockStagePane} from '../BlockStagePane.tsx';
import {BlockStageTabButton} from '../BlockStageTabButton.tsx';
import {TicloApp} from '../../../component/TicloApp.tsx';
import {TicloCurrentFlowContext, type TicloCurrentFlow} from '../../../component/LayoutContext.ts';
import {StagePanelFocus} from '../../StagePanelFocus.tsx';
import {PropertyListPane} from '../../property/PropertyListPane.tsx';

describe('BlockStagePane', () => {
  const flowPath = 'BlockStagePaneReload';

  beforeEach(async () => {
    await initEditor();
  });

  afterEach(() => {
    removeLastTemplate();
    destroyLastLocalConnection();
    Root.instance.deleteValue(flowPath);
  });

  it('offers stage display options only in the stage property list for the same block', async () => {
    Root.instance.addFlow(flowPath, {block: {'#is': '', '#custom': [{name: 'value', type: 'number'}]}});
    const [, conn] = makeLocalConnection(Root.instance);
    const paths = [`${flowPath}.block`];
    const selectedPaths = new PropDispatcher<string[]>();
    selectedPaths.updateValue(paths);
    let stagePaths: string[];
    const [, div] = loadTemplate(
      <TicloApp value={{getSelectedPaths: () => selectedPaths}}>
        <BlockStagePane conn={conn} basePath={flowPath} onSelect={(keys) => (stagePaths = keys)} />
        <PropertyListPane conn={conn} />
      </TicloApp>,
      'editor'
    );
    const block = await shouldHappen(() => div.querySelector('.ticl-e-block-head-label'));
    simulate(block, 'mousedown', {button: 0, buttons: 1});
    simulate(block, 'mouseup', {button: 0, buttons: 0});
    await shouldHappen(() => stagePaths?.includes(paths[0]));
    const lists = div.querySelectorAll('.ticl-e-property-list');
    expect(lists).toHaveLength(2);
    const visibleMenu = () =>
      document.querySelector('.ticl-e-dropdown:not(.ticl-e-dropdown-hidden) .ant-dropdown-menu');
    for (const list of lists) {
      const name = await shouldHappen(() =>
        [...list.querySelectorAll('.ticl-e-property-name.drag-initiator')].find(
          (label) => label.textContent === 'value'
        )
      );
      simulate(name, 'contextmenu', {button: 2});
      const menu = await shouldHappen(visibleMenu);
      const fromStage = !!list.closest('.ticl-e-stage-tab-content');
      expect(menu.textContent.includes('Pinned')).toBe(fromStage);
      expect(menu.textContent.includes('Inline')).toBe(fromStage);
      if (!fromStage) {
        selectedPaths.updateValue(stagePaths);
        await shouldHappen(() => menu.textContent.includes('Pinned') && menu.textContent.includes('Inline'));
      }
      simulate(document.body, 'keydown', {key: 'Escape'});
      await shouldHappen(() => !visibleMenu());
    }
  });

  it('updates open tab paths when the default Library changes', async () => {
    const [, conn] = makeLocalConnection(Root.instance);
    const title = BlockStagePane.createDockTab('+main.jobs.daily', conn).title;
    let setLibrary: (library: string) => void;
    function App() {
      const [library, updateLibrary] = useState('main');
      setLibrary = updateLibrary;
      return (
        <TicloApp value={{}} defaultLibrary={library}>
          {title}
        </TicloApp>
      );
    }
    const [, div] = loadTemplate(<App />, 'editor');
    const tabTitle = () => div.querySelector<HTMLElement>('.ticl-e-stage-panel-tab-title');
    await shouldHappen(() => tabTitle()?.title === 'jobs.daily');
    setLibrary('other');
    await shouldHappen(() => tabTitle()?.title === '+main.jobs.daily');
  });

  it('activates individual dock tabs, including cached tabs and tabs without save callbacks', async () => {
    Root.instance.addFlow(flowPath, {add: {'#is': 'add'}, second: {'#is': ''}, third: {'#is': ''}});
    const [, conn] = makeLocalConnection(Root.instance);
    const saveSecond = vi.fn();
    const saveThird = vi.fn();
    const first = BlockStagePane.createDockTab(flowPath, conn);
    const second = BlockStagePane.createDockTab(`${flowPath}.second`, conn, undefined, saveSecond);
    const third = BlockStagePane.createDockTab(`${flowPath}.third`, conn, undefined, saveThird);
    let context: TicloCurrentFlow;
    let layout: DockLayout;
    function Panel(): null {
      context = useContext(TicloCurrentFlowContext);
      return null;
    }
    const [, div] = loadTemplate(
      <TicloApp value={{}}>
        <DockLayout
          ref={(value) => {
            layout = value;
          }}
          groups={{main: {panelExtra: (panel) => <StagePanelFocus panel={panel} />}}}
          defaultLayout={{
            dockbox: {mode: 'horizontal', children: [{tabs: [first]}, {tabs: [second, third], activeId: second.id}]},
          }}
          style={{width: 1000, height: 500}}
        />
        <Panel />
      </TicloApp>,
      'editor'
    );
    await shouldHappen(() => div.querySelectorAll('.ticl-e-stage').length === 3);
    expect(context.activeStage?.id).toBe(second.id);
    // Clicking a tab in a different panel must activate it even though panel.activeId does not change.
    div.querySelector<HTMLElement>('.ticl-e-stage-panel-tab').click();
    await shouldHappen(() => context.activeStage.id === first.id);
    expect(context.runStageCommand('save')).toBe(false);
    layout.updateTab(third.id, null, true);
    await shouldHappen(() => context.activeStage.id === third.id);
    context.runStageCommand('save');
    expect(saveThird).toHaveBeenCalledTimes(1);
    const stageCount = div.querySelectorAll('.ticl-e-stage').length;
    const firstPane = div.querySelector<HTMLElement>('.ticl-e-stage-tab-content');
    firstPane.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true}));
    firstPane.focus();
    expect(context.activeStage.id).toBe(third.id);
    context.runStageCommand('save');
    expect(saveThird).toHaveBeenCalledTimes(2);
    firstPane.dispatchEvent(new PointerEvent('pointerup', {bubbles: true}));
    await shouldHappen(() => context.activeStage.id === first.id);
    layout.updateTab(second.id, null, true);
    await shouldHappen(() => context.activeStage.id === second.id);
    expect(div.querySelectorAll('.ticl-e-stage').length).toBe(stageCount);
    expect(div.querySelectorAll('.ticl-e-selected-stage').length).toBe(1);
    context.runStageCommand('save');
    expect(saveSecond).toHaveBeenCalledTimes(1);
    expect(context.currentPath).toBe(`${flowPath}.second`);

    const close = div.querySelector<HTMLElement>(`[data-node-key="${second.id}"] .dock-tab-close-btn`);
    close.click();
    await shouldHappen(() => layout.find(second.id) === undefined);
    expect(layout.find(first.id)).toBeDefined();
    expect(layout.find(third.id)).toBeDefined();
  });

  it('closes designer and dataflow tabs when their subscribed targets disappear', async () => {
    const root = new Root();
    const storage = new MemoryFlowStorage();
    const path = '+main.jobs.entry';
    const data = {child: {'#is': '', 'nested': {'#is': ''}}, removed: {'#is': ''}};
    await storage.saveLibraryMetadata('main', {});
    await storage.saveFlow(null, data, path);
    await storage.saveFlow(null, {'#is': ''}, `${path}Other`);
    await root.setStorage(storage);
    await root.start({main: {flows: ['jobs.entry', 'jobs.entryOther']}});
    const [, conn] = makeLocalConnection(root);
    const [, otherConn] = makeLocalConnection(root, false);
    const designer = {
      id: `designer:${path}`,
      title: <BlockStageTabButton conn={conn} id={`designer:${path}`} path={path} />,
      content: <div />,
      group: 'main',
    };
    const flow = BlockStagePane.createDockTab(path, conn);
    const child = BlockStagePane.createDockTab(`${path}.child`, conn);
    const nested = BlockStagePane.createDockTab(`${path}.child.nested`, conn);
    const removed = BlockStagePane.createDockTab(`${path}.removed`, conn);
    const unrelated = BlockStagePane.createDockTab(`${path}Other`, conn);
    let layout: DockLayout;
    try {
      loadTemplate(
        <DockLayout
          ref={(value) => {
            layout = value;
          }}
          defaultLayout={{
            dockbox: {mode: 'horizontal', children: [{tabs: [designer, flow, child, nested, removed, unrelated]}]},
          }}
        />,
        'editor'
      );
      await shouldHappen(
        () =>
          [path, `${path}.child`, `${path}.child.nested`, `${path}.removed`].every(
            (target) => conn.subscribes.get(target)?._hasUpdate
          ),
        2000
      );
      expect(layout.find(child.id)).toBeDefined();
      expect(layout.find(nested.id)).toBeDefined();

      const oldSubscription = conn.subscribes.get(`${path}.child.nested`);
      await otherConn.addBlock(`${path}.child`, data.child);
      await shouldHappen(() => {
        const subscription = conn.subscribes.get(`${path}.child.nested`);
        return subscription !== oldSubscription && subscription?._hasUpdate;
      });
      expect(layout.find(nested.id)).toBeDefined();

      await otherConn.deleteBlock(`${path}.removed`);
      await shouldHappen(() => !layout.find(removed.id));
      expect(layout.find(child.id)).toBeDefined();
      expect(layout.find(designer.id)).toBeDefined();

      await otherConn.unloadFlow(path, {discardChanges: true});
      await shouldHappen(() => [designer, flow, child, nested].every((tab) => !layout.find(tab.id)), 2000);
      expect(layout.find(unrelated.id)).toBeDefined();
      expect(await storage.loadFlow(path)).toEqual(data);
    } finally {
      removeLastTemplate();
      conn.destroy();
      destroyLastLocalConnection();
      await root.stop({discardChanges: true});
      root.destroy();
    }
  });

  it.each([true, false])('reloads a runtime worker after consecutive saves (serialize=%s)', async (serialize) => {
    const flow = Root.instance.addFlow(flowPath);
    const child = {'#is': 'add', '0': 1, '1': 2, '@b-p': ['0', '1', '#output']};
    WorkerFunctionGen.registerType({'#is': '', 'add': child}, {id: ':fn', name: 'fn'}, undefined, flow.getFuncModule());
    flow.createBlock('fn').setValue('#is', ':fn');
    Root.run();
    const workerPath = `${flowPath}.fn.#worker`;
    const [, conn] = makeLocalConnection(Root.instance, true, undefined, serialize);
    let pane: BlockStagePane;
    const [, div] = loadTemplate(
      <BlockStagePane
        ref={(value) => {
          pane = value;
        }}
        conn={conn}
        basePath={workerPath}
      />,
      'editor'
    );
    const findBlock = (name: string) =>
      [...div.querySelectorAll('.ticl-e-block')].find(
        (block) => block.querySelector('.ticl-e-block-head-label')?.textContent.trim() === name
      );
    await shouldHappen(() => findBlock('add'));

    for (const [index, name] of ['first', 'second'].entries()) {
      const worker = Root.instance.queryValue(workerPath) as Flow;
      const stage = div.querySelector('.ticl-e-stage');
      await conn.addBlock(`${workerPath}.${name}`, child);
      await shouldHappen(() => findBlock(name));
      pane.onSelect([`${workerPath}.${name}`]);
      await shouldHappen(() => pane.state.selectedKeys.length === 1);
      await conn.applyFlowChange(workerPath);
      Root.run();

      const reloaded = Root.instance.queryValue(workerPath) as Flow;
      expect(reloaded).not.toBe(worker);
      expect(reloaded.getValue(name)).toBeInstanceOf(Block);
      await shouldHappen(
        () => {
          const nextStage = div.querySelector('.ticl-e-stage');
          return nextStage && nextStage !== stage;
        },
        1000,
        'stage reloads after save'
      );
      await shouldHappen(() => findBlock('add') && findBlock(name));
      expect(pane.state.selectedKeys).toEqual([]);

      await conn.setValue(`${workerPath}.${name}.0`, 10 + index, true);
      await shouldHappen(() =>
        [...(findBlock(name)?.querySelectorAll('.ticl-e-field-value') ?? [])].some(
          (field) => field.textContent === String(12 + index)
        )
      );
    }
  });

  it('shows red close icon by default when dirty and expands save/close on first touch tap', async () => {
    const root = new Root();
    const storage = new MemoryFlowStorage();
    const dirtyPathA = '+main.DirtyA';
    const dirtyPathB = '+main.DirtyB';
    const cleanPath = '+main.Clean';
    await storage.saveLibraryMetadata('main', {});
    await storage.saveFlow(null, {value: 1}, dirtyPathA);
    await storage.saveFlow(null, {value: 1}, dirtyPathB);
    await storage.saveFlow(null, {value: 1}, cleanPath);
    await root.setStorage(storage);
    await root.start({main: {flows: ['DirtyA', 'DirtyB', 'Clean']}});
    const [, conn] = makeLocalConnection(root);
    const saveA = vi.fn();
    const saveB = vi.fn();
    const saveClean = vi.fn();
    const tabA = BlockStagePane.createDockTab(dirtyPathA, conn, undefined, saveA);
    const tabB = BlockStagePane.createDockTab(dirtyPathB, conn, undefined, saveB);
    const cleanTab = BlockStagePane.createDockTab(cleanPath, conn, undefined, saveClean);
    let layout: DockLayout;
    try {
      const [, div] = loadTemplate(
        <TicloApp value={{}}>
          <DockLayout
            ref={(value) => {
              layout = value;
            }}
            defaultLayout={{
              dockbox: {mode: 'horizontal', children: [{tabs: [tabA, tabB, cleanTab]}]},
            }}
            style={{width: 1000, height: 500}}
          />
        </TicloApp>,
        'editor'
      );

      await conn.setValue(`${dirtyPathA}.value`, 2, true);
      await conn.setValue(`${dirtyPathB}.value`, 2, true);
      const saveBoxA = await shouldHappen(() =>
        div.querySelector<HTMLElement>(`[data-node-key="${tabA.id}"] .ticl-e-stage-panel-save`)
      );
      const saveBoxB = await shouldHappen(() =>
        div.querySelector<HTMLElement>(`[data-node-key="${tabB.id}"] .ticl-e-stage-panel-save`)
      );
      const closeBtnA = saveBoxA.querySelector('.anticon-close').closest('button');
      const saveBtnA = saveBoxA.querySelector('.anticon-save').closest('button');

      // Default collapsed state: red close icon is visible, save icon is clipped to the left.
      await shouldHappen(() => {
        const boxRect = saveBoxA.getBoundingClientRect();
        const closeRect = closeBtnA.getBoundingClientRect();
        const saveRect = saveBtnA.getBoundingClientRect();
        return (
          boxRect.width > 0 &&
          closeRect.left >= boxRect.left &&
          closeRect.right <= boxRect.right &&
          saveRect.left < boxRect.left
        );
      });

      const dispatchTouchTap = (target: Element) => {
        target.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, cancelable: true, pointerType: 'touch'}));
        target.dispatchEvent(new PointerEvent('pointerup', {bubbles: true, cancelable: true, pointerType: 'touch'}));
        target.dispatchEvent(new PointerEvent('click', {bubbles: true, cancelable: true, pointerType: 'touch'}));
      };

      // First touch tap expands instead of closing and reveals the save button.
      dispatchTouchTap(closeBtnA);
      await shouldHappen(() => saveBoxA.classList.contains('ticl-e-stage-panel-save-expanded'));
      expect(layout.find(tabA.id)).toBeDefined();
      await shouldHappen(
        () => saveBtnA.getBoundingClientRect().left >= saveBoxA.getBoundingClientRect().left,
        1000,
        'save button becomes visible after expansion'
      );

      // Touching outside collapses the expanded save box.
      div.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, cancelable: true, pointerType: 'touch'}));
      await shouldHappen(() => !saveBoxA.classList.contains('ticl-e-stage-panel-save-expanded'));

      // WebKit-style touchstart + MouseEvent click also expands first; clicking save triggers onSave and collapses.
      const touch = new Touch({identifier: 1, target: closeBtnA, clientX: 0, clientY: 0, screenX: 0, screenY: 0});
      closeBtnA.dispatchEvent(new TouchEvent('touchstart', {bubbles: true, cancelable: true, touches: [touch]}));
      closeBtnA.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true}));
      await shouldHappen(() => saveBoxA.classList.contains('ticl-e-stage-panel-save-expanded'));
      expect(layout.find(tabA.id)).toBeDefined();
      saveBtnA.click();
      expect(saveA).toHaveBeenCalledTimes(1);
      await shouldHappen(() => !saveBoxA.classList.contains('ticl-e-stage-panel-save-expanded'));

      // Expanding via touch tap, then tapping close a second time closes the tab.
      dispatchTouchTap(closeBtnA);
      await shouldHappen(() => saveBoxA.classList.contains('ticl-e-stage-panel-save-expanded'));
      dispatchTouchTap(closeBtnA);
      await shouldHappen(() => !layout.find(tabA.id));

      // Mouse click on a collapsed dirty close button closes immediately.
      const closeBtnB = saveBoxB.querySelector('.anticon-close').closest('button');
      closeBtnB.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, cancelable: true, pointerType: 'mouse'}));
      closeBtnB.dispatchEvent(new PointerEvent('click', {bubbles: true, cancelable: true, pointerType: 'mouse'}));
      await shouldHappen(() => !layout.find(tabB.id));

      // Touch tap on a clean tab's close button closes immediately.
      const cleanClose = await shouldHappen(() =>
        div.querySelector<HTMLElement>(`[data-node-key="${cleanTab.id}"] .dock-tab-close-btn`)
      );
      dispatchTouchTap(cleanClose);
      await shouldHappen(() => !layout.find(cleanTab.id));
    } finally {
      removeLastTemplate();
      conn.destroy();
      destroyLastLocalConnection();
      await root.stop({discardChanges: true});
      root.destroy();
    }
  });
});
