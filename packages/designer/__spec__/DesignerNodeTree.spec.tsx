import React, {useContext, useState} from 'react';
import {userEvent} from 'vitest/browser';
import {Flow, Root, type ClientConn, type EditPolicy} from '@ticlo/core';
import {FlowEditor} from '@ticlo/core/worker/FlowEditor.ts';
import {i18next} from '@ticlo/core/editor.ts';
import enCore from '../../../i18n/core/en.json' with {type: 'json'};
import zhCore from '../../../i18n/core/zh.json' with {type: 'json'};
import zhEditor from '../../../i18n/editor/zh.json' with {type: 'json'};
import {WorkerFunctionGen} from '@ticlo/core/worker/WorkerFunctionGen.ts';
import {makeLocalConnection, destroyLastLocalConnection} from '@ticlo/core/connect/LocalConnection.ts';
import {shouldHappen} from '@ticlo/core/util/test-util.ts';
import {initEditor} from '@ticlo/editor';
import {loadPolicyTemplate, loadTemplate, removeLastTemplate} from '@ticlo/editor/util/test-util.ts';
import '@ticlo/ui';
import '@ticlo/chart';
import '../style/index.css';
import {DesignerApp} from '../DesignerApp.tsx';
import {DesignerNodeTree} from '../DesignerNodeTree.tsx';
import {DesignerStage} from '../DesignerStage.tsx';
import {
  DesignerLayoutContextType,
  useActiveDesignerStage,
  type DesignerStageContextValue,
} from '../DesignerContext.tsx';
import {BlockStagePane} from '@ticlo/editor/dock/block/BlockStagePane.tsx';
import {TicloCurrentFlowContext, type TicloCurrentFlow} from '@ticlo/editor/component/LayoutContext.ts';

describe('designer tree selection', () => {
  const path = 'DesignerTreeOpen';
  let stage: DesignerStageContextValue;
  let context: TicloCurrentFlow;
  let conn: ClientConn;
  let openFlowStage: () => void;
  let div: HTMLElement;

  beforeEach(async () => {
    await initEditor();
    i18next.addResourceBundle('en', 'ticlo-core', enCore);
    i18next.addResourceBundle('zh', 'ticlo-core', zhCore);
    i18next.addResourceBundle('zh', 'ticlo-editor', zhEditor);
    await i18next.changeLanguage('en');
    Root.instance.addFlow(path, {
      'calculation': {'#is': 'add', '0': 1, '1': 2},
      '#main': {
        '#is': 'react:div',
        '#order': ['button'],
        'button': {'#is': 'react:button', 'content': 'Click', 'class': 'nested'},
      },
    });
    [, conn] = makeLocalConnection(Root.instance);
    function Panel(): null {
      stage = useActiveDesignerStage();
      context = useContext(TicloCurrentFlowContext);
      return null;
    }
    function FlowStage() {
      const [open, setOpen] = useState(false);
      openFlowStage = () => setOpen(true);
      return open ? (
        <div className="flow" style={{width: 600, height: 300}}>
          <BlockStagePane conn={conn} basePath={path} />
        </div>
      ) : null;
    }
    [, div] = loadTemplate(
      <DesignerApp value={{}}>
        <DesignerStage root={Root.instance} conn={conn} basePath={path} />
        <FlowStage />
        <div className="outline" style={{width: 300, height: 300}}>
          <DesignerNodeTree />
        </div>
        <Panel />
      </DesignerApp>,
      'editor'
    );
    await shouldHappen(() => stage);
    stage.select([`${path}.#main.button`]);
    await shouldHappen(() => row('button'));
  });

  afterEach(() => {
    removeLastTemplate();
    destroyLastLocalConnection();
    Root.instance.deleteValue(path);
    stage = null;
  });

  function row(name: string) {
    return (
      Array.from(div.querySelectorAll('.outline .ticl-e-tree-node-text')).find((node) => node.textContent === name)
        ?.parentElement ?? null
    );
  }

  it('edits a nested Outline selection and removes only that selection when its block disappears', async () => {
    openFlowStage();
    await shouldHappen(() => context.activeStage?.kind === 'dataflow' && div.querySelector('.flow .ticl-e-block'));
    const main = `${path}.#main`;
    const button = `${main}.button`;
    context.activeStage.select([main]);
    const mainRow = await shouldHappen(() => row('#main'));
    mainRow.closest('.ticl-e-tree-node').querySelector('.ticl-e-tree-arr').click();
    (await shouldHappen(() => row('button'))).click();

    const classEditor = await shouldHappen(() =>
      [...div.querySelectorAll<HTMLTextAreaElement>('.flow .ticl-e-property-list textarea')].find(
        (input) => input.value === 'nested'
      )
    );
    expect(context.activeStage.selection.paths).toEqual([button]);
    expect(div.querySelector('.flow .ticl-e-block-selected')).toBeNull();
    await userEvent.fill(classEditor, 'updated');
    await userEvent.keyboard('{Enter}');
    await shouldHappen(() => Root.instance.queryValue(`${button}.class`) === 'updated');
    expect(Root.instance.queryValue(`${main}.class`)).toBeUndefined();

    row('calculation').dispatchEvent(new MouseEvent('click', {bubbles: true, ctrlKey: true}));
    await shouldHappen(() => context.activeStage.selection.paths.length === 2);
    await conn.deleteBlock(button);
    await shouldHappen(() => context.activeStage.selection.paths.length === 1);
    expect(context.activeStage.selection.paths).toEqual([`${path}.calculation`]);
  });

  it('shares the Outline selection with dataflow stages and restores each stage selection when switching', async () => {
    const designerStage = stage;
    openFlowStage();
    await shouldHappen(() => context.activeStage?.kind === 'dataflow' && div.querySelector('.flow .ticl-e-block'));
    const flowStage = context.activeStage;
    expect(flowStage.conn).toBe(conn);
    const selectedOutline = () =>
      div.querySelector('.outline .ticl-e-tree-node-selected .ticl-e-tree-node-text')?.textContent;
    const selectedBlock = () =>
      div.querySelector('.flow .ticl-e-stage-scroll .ticl-e-block-selected .ticl-e-block-head-label')?.textContent;
    flowStage.select([`${path}.calculation`]);
    await shouldHappen(() => selectedOutline() === 'calculation' && selectedBlock() === 'calculation');
    row('#main').click();
    await shouldHappen(() => selectedBlock() === '#main');
    expect(context.activeStage.selection.paths).toEqual([`${path}.#main`]);

    context.activateStage(designerStage.id);
    await shouldHappen(() => context.activeStage?.kind === 'designer' && selectedOutline() === 'button');
    expect(context.activeStage.selection.paths).toEqual([`${path}.#main.button`]);
    expect(row('calculation')).toBeNull();

    context.activateStage(flowStage.id);
    await shouldHappen(() => context.activeStage?.kind === 'dataflow' && selectedOutline() === '#main');
    expect(context.activeStage.selection.paths).toEqual([`${path}.#main`]);
    expect(row('calculation')).not.toBeNull();
    expect(div.querySelector('.outline .ticl-d-outline-cols')).toBeNull();
  });
});

describe('designer outline columns and @d-hide', () => {
  const path = 'DesignerOutlineCols';
  let stage: DesignerStageContextValue;
  let conn: ClientConn;
  let setDesignMode: (mode: boolean) => void;
  let replacePolicy: (policy?: EditPolicy) => void;
  let editFlow: ReturnType<typeof vi.fn<(path: string, onSave: () => void) => void>>;
  let div: HTMLElement;

  function treeRow(name: string): HTMLElement | null {
    return (
      Array.from(div.querySelectorAll('.outline .ticl-e-tree-node-text'))
        .find((node) => node.textContent === name)
        ?.closest<HTMLElement>('.ticl-e-tree-row') ?? null
    );
  }

  function col(name: string, kind: 'lock' | 'seal' | 'hide' | 'flow'): HTMLElement | null {
    return treeRow(name)?.querySelector<HTMLElement>(`.ticl-d-outline-col-${kind}`) ?? null;
  }

  beforeEach(async () => {
    await initEditor();
    i18next.addResourceBundle('en', 'ticlo-core', enCore);
    i18next.addResourceBundle('zh', 'ticlo-core', zhCore);
    i18next.addResourceBundle('zh', 'ticlo-editor', zhEditor);
    await i18next.changeLanguage('en');
    const flow = Root.instance.addFlow(path, {
      '#main': {
        '#is': 'react:absolute',
        '#order': ['box', 'uiBtn', 'chart', 'workerBox', 'table'],
        'box': {
          '#is': 'react:div',
          '#order': ['img'],
          'style': {position: 'absolute', left: 10, top: 10, width: 80, height: 80},
          '~style': {'#is': 'html:create-style', 'width': 100},
          '#-tip': {'#is': 'ui:tooltip', 'title': 'Tip'},
          'img': {'#is': 'react:img', 'style': {width: 40, height: 40, visibility: 'visible'}},
        },
        'uiBtn': {
          '#is': 'ui:button',
          'content': 'UI',
          'style': {position: 'absolute', left: 120, top: 10, width: 80, height: 32, visibility: 'visible'},
        },
        'chart': {
          '#is': 'chart:chart',
          '#order': ['s1'],
          's1': {'#is': 'chart:series'},
        },
        'workerBox': {
          '#is': ':cardWidget',
          'style': {position: 'absolute', left: 220, top: 10, width: 80, height: 40},
        },
        'table': {
          '#is': 'ui:table',
          '#order': ['col1'],
          'col1': {'#is': 'ui:table-column', 'column': 'name'},
        },
      },
    });
    WorkerFunctionGen.registerType(
      {
        '#is': '',
        '#desc': {tags: ['react-comp']},
        '#main': {'#is': 'react:div', 'content': 'Worker'},
        '#outputs': {'#is': '', '~#return': '##.#main'},
      },
      {id: ':cardWidget', name: 'cardWidget'},
      undefined,
      flow.getFuncModule()
    );
    [, conn] = makeLocalConnection(Root.instance);
    editFlow = vi.fn<(path: string, onSave: () => void) => void>();

    function Harness(): null {
      stage = useActiveDesignerStage();
      setDesignMode = React.useContext(DesignerLayoutContextType).setDesignMode;
      return null;
    }

    [replacePolicy, div] = loadPolicyTemplate(
      conn,
      (currentConn) => (
        <DesignerApp value={{editFlow}}>
          <DesignerStage root={Root.instance} conn={currentConn} basePath={path} />
          <div className="outline" style={{width: 360, height: 400}}>
            <DesignerNodeTree />
          </div>
          <Harness />
        </DesignerApp>
      ),
      'editor'
    );
    await shouldHappen(() => stage && treeRow('box') && treeRow('workerBox'));
  });

  afterEach(() => {
    removeLastTemplate();
    destroyLastLocalConnection();
    Root.instance.deleteValue(path);
    stage = null;
  });

  it('aligns all 4 columns across nested levels and renders empty spacers for unsupported descriptors', async () => {
    const boxRow = treeRow('box');
    boxRow.querySelector<HTMLElement>('.ticl-e-tree-arr').click();
    const chartRow = treeRow('chart');
    chartRow.querySelector<HTMLElement>('.ticl-e-tree-arr').click();
    const tableRow = treeRow('table');
    tableRow.querySelector<HTMLElement>('.ticl-e-tree-arr').click();
    await shouldHappen(() => treeRow('img') && treeRow('#-tip') && treeRow('s1') && treeRow('col1'));

    const mainRects = (['lock', 'seal', 'hide', 'flow'] as const).map((k) => col('#main', k).getBoundingClientRect());
    const boxRects = (['lock', 'seal', 'hide', 'flow'] as const).map((k) => col('box', k).getBoundingClientRect());
    const imgRects = (['lock', 'seal', 'hide', 'flow'] as const).map((k) => col('img', k).getBoundingClientRect());
    const tipRects = (['lock', 'seal', 'hide', 'flow'] as const).map((k) => col('#-tip', k).getBoundingClientRect());

    for (let i = 0; i < 4; i++) {
      expect(boxRects[i].left).toBe(mainRects[i].left);
      expect(imgRects[i].left).toBe(mainRects[i].left);
      expect(tipRects[i].left).toBe(mainRects[i].left);
    }

    // First 3 columns are narrower rectangles, 4th column is a wider square
    expect(mainRects[0].width).toBeLessThan(mainRects[0].height);
    expect(mainRects[3].width).toBe(mainRects[3].height);
    expect(mainRects[3].width).toBeGreaterThan(mainRects[0].width);

    // Leaf component omits @d-seal; non-DOM/addon/table-column/series omit all 3 attribute toggles
    expect(col('img', 'lock').classList.contains('ticl-d-outline-col-empty')).toBe(false);
    expect(col('img', 'seal').classList.contains('ticl-d-outline-col-empty')).toBe(true);
    expect(col('img', 'hide').classList.contains('ticl-d-outline-col-empty')).toBe(false);

    for (const nonElement of ['#-tip', 's1', 'col1']) {
      for (const attr of ['lock', 'seal', 'hide'] as const) {
        expect(col(nonElement, attr).classList.contains('ticl-d-outline-col-empty'), `${nonElement}.${attr}`).toBe(
          true
        );
      }
    }

    // Chart supports @d-lock and @d-hide, not @d-seal
    expect(col('chart', 'lock').classList.contains('ticl-d-outline-col-empty')).toBe(false);
    expect(col('chart', 'seal').classList.contains('ticl-d-outline-col-empty')).toBe(true);
    expect(col('chart', 'hide').classList.contains('ticl-d-outline-col-empty')).toBe(false);

    // Worker leaf inherits @d-lock and @d-hide without @d-seal
    expect(col('workerBox', 'lock').classList.contains('ticl-d-outline-col-empty')).toBe(false);
    expect(col('workerBox', 'seal').classList.contains('ticl-d-outline-col-empty')).toBe(true);
    expect(col('workerBox', 'hide').classList.contains('ticl-d-outline-col-empty')).toBe(false);
  });

  it('toggles @d-lock, @d-seal, and @d-hide and enforces readonly EditPolicy', async () => {
    expect(col('box', 'lock').title).toBe('Lock');
    expect(col('box', 'seal').title).toBe('Seal');
    expect(col('box', 'hide').title).toBe('Hide');

    const boxPath = `${path}.#main.box`;
    col('box', 'lock').click();
    await shouldHappen(() => Root.instance.queryValue(`${boxPath}.@d-lock`) === true);
    expect(col('box', 'lock').classList.contains('ticl-d-outline-active')).toBe(true);

    col('box', 'seal').click();
    await shouldHappen(() => Root.instance.queryValue(`${boxPath}.@d-seal`) === true);
    expect(col('box', 'seal').classList.contains('ticl-d-outline-active')).toBe(true);

    col('box', 'hide').click();
    await shouldHappen(() => Root.instance.queryValue(`${boxPath}.@d-hide`) === true);
    expect(col('box', 'hide').classList.contains('ticl-d-outline-active')).toBe(true);

    replacePolicy({readonly: true});
    await shouldHappen(() => col('box', 'lock')?.classList.contains('ticl-d-outline-disabled'));
    col('box', 'lock').click();
    await new Promise((r) => setTimeout(r, 20));
    expect(Root.instance.queryValue(`${boxPath}.@d-lock`)).toBe(true);

    replacePolicy(undefined);
    await shouldHappen(() => col('box', 'lock') && !col('box', 'lock').classList.contains('ticl-d-outline-disabled'));
    col('box', 'lock').click();
    await shouldHappen(() => Root.instance.queryValue(`${boxPath}.@d-lock`) === undefined);
    expect(col('box', 'lock').classList.contains('ticl-d-outline-active')).toBe(false);
  });

  it('forces visibility: hidden in designMode for @d-hide across react, ui, and worker components and skips marquee selection', async () => {
    const boxRow = treeRow('box');
    boxRow.querySelector<HTMLElement>('.ticl-e-tree-arr').click();
    await shouldHappen(() => treeRow('img'));

    const imgEl = () => div.querySelector<HTMLImageElement>('.ticl-d-stage img');
    const uiBtnEl = () => div.querySelector<HTMLButtonElement>('.ticl-d-stage button');
    const workerEl = () =>
      Array.from(div.querySelectorAll<HTMLElement>('.ticl-d-stage div')).find((el) => el.textContent === 'Worker');

    await shouldHappen(() => imgEl() && uiBtnEl() && workerEl());
    expect(getComputedStyle(imgEl()).visibility).toBe('visible');
    expect(getComputedStyle(uiBtnEl()).visibility).toBe('visible');
    expect(getComputedStyle(workerEl()).visibility).toBe('visible');

    // Enable @d-hide via outline toggles
    col('img', 'hide').click();
    col('uiBtn', 'hide').click();
    col('workerBox', 'hide').click();
    await shouldHappen(
      () =>
        getComputedStyle(imgEl()).visibility === 'hidden' &&
        getComputedStyle(uiBtnEl()).visibility === 'hidden' &&
        getComputedStyle(workerEl()).visibility === 'hidden'
    );

    // Switching to Preview restores visibility while keeping columns mounted
    setDesignMode(false);
    await shouldHappen(
      () =>
        !stage.designMode &&
        getComputedStyle(imgEl()).visibility === 'visible' &&
        getComputedStyle(uiBtnEl()).visibility === 'visible' &&
        getComputedStyle(workerEl()).visibility === 'visible'
    );
    expect(col('uiBtn', 'hide')).not.toBeNull();

    // Switching back to Design mode re-applies @d-hide and skips hidden blocks in marquee selection
    setDesignMode(true);
    await shouldHappen(() => stage.designMode && getComputedStyle(uiBtnEl()).visibility === 'hidden');
    const pageEl = div.querySelector<HTMLElement>('.ticl-d-stage .ticl-absolute');
    const pageRect = pageEl.getBoundingClientRect();
    stage.select([]);
    pageEl.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        button: 0,
        isPrimary: true,
        pointerId: 1,
        clientX: pageRect.left + 1,
        clientY: pageRect.top + 1,
      })
    );
    document.dispatchEvent(
      new PointerEvent('pointermove', {
        bubbles: true,
        pointerId: 1,
        clientX: pageRect.right - 1,
        clientY: pageRect.bottom - 1,
      })
    );
    document.dispatchEvent(
      new PointerEvent('pointerup', {
        bubbles: true,
        button: 0,
        pointerId: 1,
        clientX: pageRect.right - 1,
        clientY: pageRect.bottom - 1,
      })
    );
    await shouldHappen(() => stage.selection.paths.includes(`${path}.#main.box`));
    expect(stage.selection.paths).not.toContain(`${path}.#main.uiBtn`);
    expect(stage.selection.paths).not.toContain(`${path}.#main.workerBox`);
  });

  it('tracks non-tree BlockIO children in column 4 while collapsed and opens flow on click', async () => {
    // Initially box only has ~style (BindingBlockSlot) and #-tip (BlockAddon) and img (react-comp) -> column 4 is empty
    expect(col('box', 'flow').classList.contains('ticl-d-outline-col-empty')).toBe(true);
    expect(col('box', 'flow').classList.contains('ticl-d-outline-flow-active')).toBe(false);

    // Add a non-tree calculation block while box is collapsed
    await conn.addBlock(`${path}.#main.box.calc`, {'#is': 'add', '0': 1, '1': 2});
    await shouldHappen(() => col('box', 'flow')?.classList.contains('ticl-d-outline-flow-active'));

    // Changing child #is to a tree-tagged component clears column 4
    await conn.setValue(`${path}.#main.box.calc.#is`, 'react:div', true);
    await shouldHappen(() => col('box', 'flow')?.classList.contains('ticl-d-outline-col-empty'));

    // Changing child #is back to a non-tree block restores column 4
    await conn.setValue(`${path}.#main.box.calc.#is`, 'add', true);
    await shouldHappen(() => col('box', 'flow')?.classList.contains('ticl-d-outline-flow-active'));

    // Deleting the hidden child clears column 4
    await conn.deleteBlock(`${path}.#main.box.calc`);
    await shouldHappen(() => col('box', 'flow')?.classList.contains('ticl-d-outline-col-empty'));

    // Re-adding a non-tree child activates column 4, and clicking it opens that block's flow
    await conn.addBlock(`${path}.#main.box.calc`, {'#is': 'add', '0': 1, '1': 2});
    await shouldHappen(() => col('box', 'flow')?.classList.contains('ticl-d-outline-flow-active'));
    expect(col('box', 'flow').title).toBe('Open Flow');
    expect(col('box', 'flow').querySelector('.anticon-block')).not.toBeNull();

    // Switching language updates all 4 column titles reactively
    await i18next.changeLanguage('zh');
    replacePolicy(undefined);
    await shouldHappen(() => col('box', 'hide')?.title === '隐藏');
    expect(col('box', 'lock').title).toBe('锁定');
    expect(col('box', 'seal').title).toBe('封装');
    expect(col('box', 'flow').title).toBe('打开数据流');
    await i18next.changeLanguage('en');
    replacePolicy(undefined);
    await shouldHappen(() => col('box', 'hide')?.title === 'Hide');

    col('box', 'flow').click();
    expect(editFlow).toHaveBeenCalledTimes(1);
    expect(editFlow.mock.calls[0][0]).toBe(`${path}.#main.box`);
  });

  it('renders unindented flow ancestor rows above a divider in Designer Outline with hidden toggle columns and type-based flow column', async () => {
    const ancestorContainer = () => div.querySelector<HTMLElement>('.outline .ticl-e-node-tree-ancestors');
    const divider = () => div.querySelector<HTMLElement>('.outline .ticl-e-node-tree-divider');
    await shouldHappen(() => ancestorContainer() && divider());

    const ancestorRows = Array.from(ancestorContainer().querySelectorAll<HTMLElement>('.ticl-e-tree-row'));
    expect(ancestorRows.map((r) => r.querySelector('.ticl-e-tree-node-text')?.textContent)).toEqual([path]);
    const flowRow = ancestorRows[0];
    expect(flowRow.querySelector<HTMLElement>('.ticl-e-tree-node').style.marginLeft).toBe('0px');
    expect(flowRow.querySelector('.ticl-e-tree-arr-expand')).toBeNull();

    // Columns 1-3 are hidden spacers aligned with tree below; column 4 is empty while flow only has #main
    for (const attr of ['lock', 'seal', 'hide'] as const) {
      expect(col(path, attr).classList.contains('ticl-d-outline-col-empty')).toBe(true);
    }
    expect(col(path, 'flow').classList.contains('ticl-d-outline-col-empty')).toBe(true);
    expect(col(path, 'lock').getBoundingClientRect().left).toBe(col('#main', 'lock').getBoundingClientRect().left);
    expect(col(path, 'flow').getBoundingClientRect().left).toBe(col('#main', 'flow').getBoundingClientRect().left);

    // Clicking the ancestor row does not select it
    stage.select([`${path}.#main.box`]);
    await shouldHappen(() => stage.selection.paths.includes(`${path}.#main.box`));
    flowRow.querySelector<HTMLElement>('.ticl-e-tree-node-content').click();
    await new Promise((r) => setTimeout(r, 20));
    expect(stage.selection.paths).toEqual([`${path}.#main.box`]);
    expect(flowRow.querySelector('.ticl-e-tree-node-selected')).toBeNull();

    // Adding a tree-tagged sibling to the flow keeps column 4 empty and does not show the sibling in the tree
    await conn.addBlock(`${path}.extraComp`, {'#is': 'react:div'});
    await new Promise((r) => setTimeout(r, 20));
    expect(col(path, 'flow').classList.contains('ticl-d-outline-col-empty')).toBe(true);
    expect(div.querySelector('.outline .ticl-e-node-tree')?.textContent).not.toContain('extraComp');

    // Adding a non-tree BlockIO child activates column 4 on the ancestor row by type without expanding children
    await conn.addBlock(`${path}.calc`, {'#is': 'add', '0': 1, '1': 2});
    await shouldHappen(() => col(path, 'flow')?.classList.contains('ticl-d-outline-flow-active'));
    expect(div.querySelector('.outline .ticl-e-node-tree')?.textContent).not.toContain('calc');

    // Right-click context menu works on the ancestor row
    flowRow
      .querySelector<HTMLElement>('.ticl-e-tree-node-content')
      .dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, button: 2, clientX: 50, clientY: 15}));
    const openFlowItem = await shouldHappen(() =>
      Array.from(
        document.querySelectorAll<HTMLElement>(
          '.ticl-e-dropdown:not(.ticl-e-dropdown-hidden) .ticl-e-dropdown-menu-item'
        )
      ).find((el) => el.textContent?.includes('Open Flow'))
    );
    openFlowItem.click();
    expect(editFlow).toHaveBeenCalledTimes(1);
    expect(editFlow.mock.calls[0][0]).toBe(path);

    // Double-click and column 4 click also open the ancestor's flow
    flowRow
      .querySelector<HTMLElement>('.ticl-e-tree-node-content')
      .dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
    expect(editFlow).toHaveBeenCalledTimes(2);
    expect(editFlow.mock.calls[1][0]).toBe(path);

    col(path, 'flow').click();
    expect(editFlow).toHaveBeenCalledTimes(3);
    expect(editFlow.mock.calls[2][0]).toBe(path);
  });

  it('renders unindented ancestor rows above a divider in Dataflow Outline when viewing a nested block', async () => {
    let setDataflowPath: (nextPath: string) => void;
    const flowEditMock = vi.fn((targetPath: string, _onSave?: () => void) => setDataflowPath(targetPath));

    removeLastTemplate();
    function DataflowHarness() {
      const [stagePath, setStagePath] = useState(path);
      setDataflowPath = setStagePath;
      return (
        <DesignerApp value={{editFlow: flowEditMock}}>
          <div className="flow" style={{width: 500, height: 300}}>
            <BlockStagePane key={stagePath} conn={conn} basePath={stagePath} />
          </div>
          <div className="outline" style={{width: 360, height: 400}}>
            <DesignerNodeTree />
          </div>
        </DesignerApp>
      );
    }

    [, div] = loadTemplate(<DataflowHarness />, 'editor');
    await shouldHappen(() => treeRow(path));
    expect(div.querySelector('.outline .ticl-e-node-tree-ancestors')).toBeNull();
    expect(div.querySelector('.outline .ticl-e-node-tree-divider')).toBeNull();

    // Navigate to a nested block inside the flow
    setDataflowPath(`${path}.#main.box`);
    await shouldHappen(() => div.querySelector('.outline .ticl-e-node-tree-divider') && treeRow('box'));

    const ancestorRows = Array.from(
      div.querySelectorAll<HTMLElement>('.outline .ticl-e-node-tree-ancestors .ticl-e-tree-row')
    );
    expect(ancestorRows.map((r) => r.querySelector('.ticl-e-tree-node-text')?.textContent)).toEqual([path, '#main']);
    for (const r of ancestorRows) {
      expect(r.querySelector<HTMLElement>('.ticl-e-tree-node').style.marginLeft).toBe('0px');
      expect(r.querySelector('.ticl-d-outline-cols')).toBeNull();
    }

    // Clicking an ancestor row in Dataflow Outline does not select it
    const mainAncestorContent = ancestorRows[1].querySelector<HTMLElement>('.ticl-e-tree-node-content');
    mainAncestorContent.click();
    await new Promise((r) => setTimeout(r, 20));
    expect(ancestorRows[1].querySelector('.ticl-e-tree-node-selected')).toBeNull();

    // Double-clicking an ancestor row opens that ancestor's flow
    mainAncestorContent.dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
    expect(flowEditMock).toHaveBeenCalledTimes(1);
    expect(flowEditMock.mock.calls[0][0]).toBe(`${path}.#main`);
    await shouldHappen(
      () =>
        div.querySelectorAll('.outline .ticl-e-node-tree-ancestors .ticl-e-tree-row').length === 1 && treeRow('#main')
    );
    const flowAncestor = div.querySelector<HTMLElement>('.outline .ticl-e-node-tree-ancestors .ticl-e-tree-row');
    expect(flowAncestor.querySelector('.ticl-e-tree-node-text')?.textContent).toBe(path);

    // Right-click menu works on ancestor rows in Dataflow Outline
    flowAncestor
      .querySelector<HTMLElement>('.ticl-e-tree-node-content')
      .dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, button: 2, clientX: 50, clientY: 15}));
    const openFlowItem = await shouldHappen(() =>
      Array.from(
        document.querySelectorAll<HTMLElement>(
          '.ticl-e-dropdown:not(.ticl-e-dropdown-hidden) .ticl-e-dropdown-menu-item'
        )
      ).find((el) => el.textContent?.includes('Open Flow'))
    );
    openFlowItem.click();
    expect(flowEditMock).toHaveBeenCalledTimes(2);
    expect(flowEditMock.mock.calls[1][0]).toBe(path);
    await shouldHappen(() => treeRow(path) && !div.querySelector('.outline .ticl-e-node-tree-divider'));
  });

  it('renders FlowEditor with React #main in DesignerStage and offers Design action for flow:editor in Outline', async () => {
    const editorField = '#edit-card';
    const editorPath = `${path}.${editorField}`;
    const flow = Root.instance.queryValue(path) as Flow;
    const editorFlow = FlowEditor.createFromFunction(flow, editorField, ':cardWidget', undefined, flow.getFuncModule());
    expect(editorFlow).toBeInstanceOf(FlowEditor);

    const designFlow = vi.fn<(targetPath: string, onSave?: () => void) => void>();
    const openFlowMock = vi.fn<(targetPath: string, onSave?: () => void) => void>();

    removeLastTemplate();
    [, div] = loadTemplate(
      <DesignerApp value={{designFlow, editFlow: openFlowMock}}>
        <DesignerStage root={Root.instance} conn={conn} basePath={editorPath} />
        <div className="outline" style={{width: 360, height: 400}}>
          <DesignerNodeTree />
        </div>
      </DesignerApp>,
      'editor'
    );

    const workerRendered = await shouldHappen(() =>
      Array.from(div.querySelectorAll<HTMLElement>('.ticl-d-stage div')).find((el) => el.textContent === 'Worker')
    );
    expect(workerRendered).toBeInstanceOf(HTMLElement);
    expect(Root.instance.queryValue(editorPath)).toBe(editorFlow);

    // Outline ancestor row for the flow:editor exposes both Design and Open Flow actions.
    const editorRow: HTMLElement = await shouldHappen(() =>
      div.querySelector<HTMLElement>('.outline .ticl-e-node-tree-ancestors .ticl-e-tree-row')
    );
    expect(editorRow.querySelector('.ticl-e-tree-node-text')?.textContent).toBe(editorField);
    editorRow
      .querySelector('.ticl-e-tree-node-content')
      .dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, button: 2, clientX: 50, clientY: 15}));

    const designItem = await shouldHappen(() =>
      Array.from(
        document.querySelectorAll<HTMLElement>(
          '.ticl-e-dropdown:not(.ticl-e-dropdown-hidden) .ticl-e-dropdown-menu-item'
        )
      ).find((el) => el.textContent?.includes('Design'))
    );
    const openFlowItem = Array.from(
      document.querySelectorAll<HTMLElement>('.ticl-e-dropdown:not(.ticl-e-dropdown-hidden) .ticl-e-dropdown-menu-item')
    ).find((el) => el.textContent?.includes('Open Flow'));
    expect(openFlowItem).toBeInstanceOf(HTMLElement);

    designItem.click();
    expect(designFlow).toHaveBeenCalledTimes(1);
    expect(designFlow.mock.calls[0][0]).toBe(editorPath);

    // Unmounting DesignerStage releases its FlowEditor watch so it cleans up.
    removeLastTemplate();
    await shouldHappen(() => Root.instance.queryValue(editorPath) === undefined);
  });
});
