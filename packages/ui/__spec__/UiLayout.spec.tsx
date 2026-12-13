import React, {act} from 'react';
import {vi} from 'vitest';
import {BaseFunction, Block, encode, Flow, getDefaultFuncData, globalFunctions, Root, type DataMap} from '@ticlo/core';
import {WorkerFunctionGen} from '@ticlo/core/worker/WorkerFunctionGen.ts';
import {ComponentContext, ElementMap, metaKey, TicloComp} from '@ticlo/react';
import '../../react/style/index.css';
import {creatReactRoot, type ReactRoot} from '../../react/functions/__spec__/render.ts';
import {addonMetaKey, UiEvent} from '../index.ts';

const allLayoutBlockIds = [
  'ui:divider',
  'ui:row',
  'ui:col',
  'ui:layout',
  'ui:layout-header',
  'ui:layout-sider',
  'ui:layout-content',
  'ui:layout-footer',
  'ui:masonry',
  'ui:space',
  'ui:space-compact',
  'ui:space-addon',
  'ui:splitter',
  'ui:splitter-panel',
] as const;

function makeCtx(elementMap: ElementMap) {
  return {
    designMode: false,
    elementMap,
    select: () => false,
    addSelection: () => false,
  };
}

describe('ui layout components', () => {
  let root: ReactRoot;
  let previousActEnv: boolean | undefined;

  beforeEach(() => {
    const env = globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean};
    previousActEnv = env.IS_REACT_ACT_ENVIRONMENT;
    env.IS_REACT_ACT_ENVIRONMENT = true;
    root = creatReactRoot();
    document.body.append(root.div);
  });

  afterEach(() => {
    act(() => root.remove());
    (globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean}).IS_REACT_ACT_ENVIRONMENT = previousActEnv;
  });

  it('registers all 14 layout blocks with non-zero default and emptied bounds + ElementMap ownership', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const flowData: DataMap = {};
    const names: string[] = [];

    for (const id of allLayoutBlockIds) {
      const desc = globalFunctions.getDesc(id);
      const factory = globalFunctions.listen(id, null)?.getValue();
      expect(desc, id).toBeDefined();
      expect(desc?.tags, id).toContain('react-comp');
      expect(desc?.childrenTags, id).toEqual(['react-comp']);
      expect(desc?.configs, id).toContain('#order');
      expect(desc?.attributes, id).toEqual(['@d-lock', '@d-seal', '@d-hide']);
      expect(factory?.getMeta(metaKey), id).toBeTruthy();

      const defName = `def_${id.replace(/[^a-z0-9]/gi, '_')}`;
      names.push(defName);
      flowData[defName] = getDefaultFuncData(desc);

      const emptyName = `empty_${id.replace(/[^a-z0-9]/gi, '_')}`;
      names.push(emptyName);
      flowData[emptyName] = {'#is': id, '#order': []};
    }

    flow.load(flowData);
    const blocks = names.map((name) => flow.getValue(name) as Block);

    await root.waitRender(
      <ComponentContext.Provider value={makeCtx(elementMap)}>
        <div style={{width: 600}}>
          {blocks.map((block) => (
            <TicloComp key={block._blockId} block={block} />
          ))}
        </div>
      </ComponentContext.Provider>
    );

    for (const block of blocks) {
      const el = elementMap.getElements(block)?.[0] as HTMLElement | undefined;
      expect(el, block._prop._name).toBeInstanceOf(Element);
      expect(elementMap.getBlock(el!), `${block._prop._name} owner`).toBe(block);
      const rect = el!.getBoundingClientRect();
      expect(rect.width, `${block._prop._name} width`).toBeGreaterThan(0);
      expect(rect.height, `${block._prop._name} height`).toBeGreaterThan(0);
    }

    flow.destroy();
  });

  it('renders ui:divider horizontal/vertical variants without vertical-children warnings and supports #addon', async () => {
    const warnSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const flow = new Flow();
    const elementMap = new ElementMap();

    const horiz = flow.createBlock('horiz');
    horiz.setValue('#is', 'ui:divider');
    horiz.setValue('content', 'Section');
    horiz.setValue('titlePlacement', 'start');
    horiz.setValue('variant', 'dashed');
    horiz.setValue('plain', true);
    horiz.setValue('size', 'small');
    horiz.setValue('#addon', ['#-tip']);
    const tip = horiz.createBlock('#-tip');
    tip.setValue('#is', 'ui:tooltip');
    tip.setValue('title', 'Divider Tip');

    const vert = flow.createBlock('vert');
    vert.setValue('#is', 'ui:divider');
    vert.setValue('orientation', 'vertical');
    vert.setValue('content', 'Ignored Vertical Text');

    try {
      await root.waitRender(
        <ComponentContext.Provider value={makeCtx(elementMap)}>
          <div>
            <TicloComp block={horiz} />
            <TicloComp block={vert} />
          </div>
        </ComponentContext.Provider>
      );

      const horizEl = elementMap.getElements(horiz)[0] as HTMLElement;
      expect(horizEl.classList.contains('ant-divider')).toBe(true);
      expect(horizEl.classList.contains('ant-divider-dashed')).toBe(true);
      expect(horizEl.classList.contains('ant-divider-plain')).toBe(true);
      expect(horizEl.classList.contains('ant-divider-sm')).toBe(true);
      expect(horizEl.classList.contains('ant-divider-with-text-start')).toBe(true);
      expect(horizEl.textContent).toContain('Section');

      await act(async () => {
        horizEl.dispatchEvent(new MouseEvent('mouseover', {bubbles: true}));
      });
      await vi.waitFor(() => expect(document.body.textContent).toContain('Divider Tip'));

      const vertEl = elementMap.getElements(vert)[0] as HTMLElement;
      expect(vertEl.classList.contains('ant-divider-vertical')).toBe(true);
      expect(vertEl.textContent).toBe('');
      const dividerWarnings = warnSpy.mock.calls.filter((args) =>
        args.some((arg) => typeof arg === 'string' && (arg.includes('Divider') || arg.includes('[antd')))
      );
      expect(dividerWarnings).toEqual([]);
    } finally {
      warnSpy.mockRestore();
      flow.destroy();
    }
  });

  it('renders ui:row and ui:col with gutter, alignment, flex, order, breakpoints, and RowContext across TicloComp', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const row = flow.createBlock('row');
    row.setValue('#is', 'ui:row');
    row.setValue('gutter', [16, 24]);
    row.setValue('align', 'middle');
    row.setValue('justify', 'space-between');
    row.setValue('wrap', false);
    row.setValue('#order', ['colA', 'colB']);

    const colA = row.createBlock('colA');
    colA.setValue('#is', 'ui:col');
    colA.setValue('span', 8);
    colA.setValue('offset', 2);
    colA.setValue('order', 2);
    colA.setValue('#optional', ['md', 'lg']);
    colA.setValue('md', 10);
    colA.setValue('lg', {span: 6, push: 1});
    colA.setValue('content', 'Column A');

    const colB = row.createBlock('colB');
    colB.setValue('#is', 'ui:col');
    colB.setValue('flex', '1 1 120px');
    colB.setValue('order', 1);
    colB.setValue('content', 'Column B');

    await root.waitRender(
      <ComponentContext.Provider value={makeCtx(elementMap)}>
        <TicloComp block={row} />
      </ComponentContext.Provider>
    );

    const rowEl = elementMap.getElements(row)[0] as HTMLElement;
    expect(rowEl.classList.contains('ant-row')).toBe(true);
    expect(rowEl.classList.contains('ant-row-middle')).toBe(true);
    expect(rowEl.classList.contains('ant-row-space-between')).toBe(true);
    expect(rowEl.classList.contains('ant-row-no-wrap')).toBe(true);
    expect(rowEl.style.rowGap).toBe('24px');

    const colAEl = elementMap.getElements(colA)[0] as HTMLElement;
    expect(colAEl.classList.contains('ant-col-8')).toBe(true);
    expect(colAEl.classList.contains('ant-col-offset-2')).toBe(true);
    expect(colAEl.classList.contains('ant-col-order-2')).toBe(true);
    expect(colAEl.classList.contains('ant-col-md-10')).toBe(true);
    expect(colAEl.classList.contains('ant-col-lg-6')).toBe(true);
    expect(colAEl.classList.contains('ant-col-lg-push-1')).toBe(true);
    expect(colAEl.style.paddingInline).toBe('8px');

    const colBEl = elementMap.getElements(colB)[0] as HTMLElement;
    expect(colBEl.style.flex).toContain('120px');
    expect(colBEl.style.paddingInline).toBe('8px');

    flow.destroy();
  });

  it('renders ui:layout with Sider auto-detection, collapse trigger, custom/hidden triggers, and SiderContext to Menu', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const layout = flow.createBlock('layout');
    layout.setValue('#is', 'ui:layout');
    layout.setValue('#order', ['sider', 'body']);

    const sider = layout.createBlock('sider');
    sider.setValue('#is', 'ui:layout-sider');
    sider.setValue('collapsible', true);
    sider.setValue('collapsed', false);
    sider.setValue('width', 220);
    sider.setValue('collapsedWidth', 60);
    sider.setValue('#optional', ['onCollapse']);
    sider.setValue('#order', ['menu']);

    const menu = sider.createBlock('menu');
    menu.setValue('#is', 'ui:menu');
    menu.setValue('mode', 'inline');
    menu.setValue('items', [{key: 'home', label: 'Home'}]);

    const body = layout.createBlock('body');
    body.setValue('#is', 'ui:layout');
    body.setValue('#order', ['header', 'content', 'footer']);
    const header = body.createBlock('header');
    header.setValue('#is', 'ui:layout-header');
    header.setValue('content', 'Header');
    const content = body.createBlock('content');
    content.setValue('#is', 'ui:layout-content');
    content.setValue('content', 'Content');
    const footer = body.createBlock('footer');
    footer.setValue('#is', 'ui:layout-footer');
    footer.setValue('content', 'Footer');

    await root.waitRender(
      <ComponentContext.Provider value={makeCtx(elementMap)}>
        <TicloComp block={layout} />
      </ComponentContext.Provider>
    );

    const layoutEl = elementMap.getElements(layout)[0] as HTMLElement;
    const siderEl = elementMap.getElements(sider)[0] as HTMLElement;
    expect(layoutEl.classList.contains('ant-layout-has-sider')).toBe(true);
    expect(siderEl.style.width).toBe('220px');
    expect(siderEl.querySelector('.ant-menu-inline-collapsed')).toBeNull();

    const triggerEl = siderEl.querySelector('.ant-layout-sider-trigger') as HTMLElement;
    expect(triggerEl).toBeTruthy();

    await act(async () => {
      triggerEl.click();
    });
    expect(sider.getValue('collapsed')).toBe(true);
    expect(siderEl.style.width).toBe('60px');
    expect(siderEl.querySelector('.ant-menu-inline-collapsed')).toBeTruthy();
    const collapseEvent = sider.getValue('onCollapse') as UiEvent;
    expect(collapseEvent).toBeInstanceOf(UiEvent);
    expect(collapseEvent.data).toEqual({collapsed: true, type: 'clickTrigger'});

    // Custom trigger slot
    await act(async () => {
      sider.setValue('#optional', ['onCollapse', 'trigger']);
      sider.setValue('trigger', 'Toggle');
    });
    await root.waitRender();
    expect(siderEl.querySelector('.ant-layout-sider-trigger')?.textContent).toBe('Toggle');

    // False trigger hides default trigger
    await act(async () => {
      sider.setValue('trigger', false);
    });
    await root.waitRender();
    expect(siderEl.querySelector('.ant-layout-sider-trigger')).toBeNull();

    flow.destroy();
  });

  it('supports ui:masonry in container mode and data-driven itemWorker mode with sanitized onLayoutChange', async () => {
    const probeType = 'test:masonry-item-probe';
    class MasonryProbeFunction extends BaseFunction {
      run() {
        const item = this._data.getValue('item') as Record<string, unknown> | undefined;
        const index = this._data.getValue('index');
        this._data.output(`M(${String(index)}):${String(item?.title)}`);
      }
    }
    globalFunctions.addFactory(MasonryProbeFunction, {
      id: probeType,
      name: 'masonry-item-probe',
      properties: [
        {name: 'item', type: 'any'},
        {name: 'index', type: 'number'},
        {name: '#output', type: 'string', readonly: true},
      ],
    });

    const flow = new Flow();
    const elementMap = new ElementMap();

    WorkerFunctionGen.registerType(
      {
        '#is': '',
        '#inputs': {
          '#is': '',
          '#custom': [
            {name: 'item', type: 'any'},
            {name: 'index', type: 'number'},
          ],
        },
        'probe': {
          '#is': probeType,
          '~item': '##.#inputs.item',
          '~index': '##.#inputs.index',
        },
        '#main': {'#is': 'react:span', '~content': '##.probe.#output'},
        '#outputs': {'#is': '', '~#return': '##.#main'},
      },
      {id: ':masonry-item-tpl', name: 'masonry-item-tpl'},
      undefined,
      flow.getFuncModule()
    );

    const masonry = flow.createBlock('masonry');
    masonry.setValue('#is', 'ui:masonry');
    masonry.setValue('columns', 2);
    masonry.setValue('gutter', 12);
    masonry.setValue('#optional', ['onLayoutChange']);
    masonry.setValue('#order', ['card1', 'card2']);

    const card1 = masonry.createBlock('card1');
    card1.setValue('#is', 'react:div');
    card1.setValue('content', 'Block Item 1');
    const card2 = masonry.createBlock('card2');
    card2.setValue('#is', 'react:div');
    card2.setValue('content', 'Block Item 2');

    await root.waitRender(
      <ComponentContext.Provider value={makeCtx(elementMap)}>
        <div style={{width: 500}}>
          <TicloComp block={masonry} />
        </div>
      </ComponentContext.Provider>
    );

    const masonryEl = elementMap.getElements(masonry)[0] as HTMLElement;
    expect(masonryEl.classList.contains('ant-masonry')).toBe(true);
    expect(masonryEl.textContent).toContain('Block Item 1');
    expect(masonryEl.textContent).toContain('Block Item 2');

    await vi.waitFor(() => {
      const evt = masonry.getValue('onLayoutChange');
      expect(evt).toBeInstanceOf(UiEvent);
      const items = (evt as UiEvent).data.items as Array<Record<string, unknown>>;
      expect(Array.isArray(items)).toBe(true);
      expect(items.length).toBe(2);
      expect(Object.keys(items[0]).sort()).toEqual(['column', 'key']);
      expect(() => encode(evt)).not.toThrow();
    });

    // Switch to data-driven items + itemWorker
    await act(async () => {
      masonry.setValue('#optional', ['items', 'itemWorker', 'rowKey', 'onLayoutChange']);
      masonry.setValue('rowKey', 'id');
      masonry.setValue('items', [
        {id: 'a', title: 'Alpha'},
        {id: 'b', title: 'Beta'},
      ]);
      masonry.setValue('itemWorker', ':masonry-item-tpl');
      Root.run();
    });
    await vi.waitFor(() => {
      expect(masonryEl.textContent).toContain('M(0):Alpha');
      expect(masonryEl.textContent).toContain('M(1):Beta');
    });

    flow.destroy();
  });

  it('renders ui:space, ui:space-compact, and ui:space-addon with separators, compact context, and empty fallback boxes', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const space = flow.createBlock('space');
    space.setValue('#is', 'ui:space');
    space.setValue('orientation', 'horizontal');
    space.setValue('size', [12, 8]);
    space.setValue('wrap', true);
    space.setValue('#optional', ['separator']);
    space.setValue('separator', '/');
    space.setValue('#order', ['s1', 's2']);
    const s1 = space.createBlock('s1');
    s1.setValue('#is', 'react:span');
    s1.setValue('content', 'One');
    const s2 = space.createBlock('s2');
    s2.setValue('#is', 'react:span');
    s2.setValue('content', 'Two');

    const compact = flow.createBlock('compact');
    compact.setValue('#is', 'ui:space-compact');
    compact.setValue('size', 'small');
    compact.setValue('#order', ['addon', 'input', 'btn']);
    const addon = compact.createBlock('addon');
    addon.setValue('#is', 'ui:space-addon');
    addon.setValue('content', 'https://');
    const input = compact.createBlock('input');
    input.setValue('#is', 'ui:input');
    input.setValue('placeholder', 'host');
    const btn = compact.createBlock('btn');
    btn.setValue('#is', 'ui:button');
    btn.setValue('content', 'Go');

    await root.waitRender(
      <ComponentContext.Provider value={makeCtx(elementMap)}>
        <div>
          <TicloComp block={space} />
          <TicloComp block={compact} />
        </div>
      </ComponentContext.Provider>
    );

    const spaceEl = elementMap.getElements(space)[0] as HTMLElement;
    expect(spaceEl.classList.contains('ant-space')).toBe(true);
    expect(spaceEl.style.flexWrap).toBe('wrap');
    expect(spaceEl.style.columnGap).toBe('12px');
    expect(spaceEl.textContent).toContain('/');

    const compactEl = elementMap.getElements(compact)[0] as HTMLElement;
    const addonEl = elementMap.getElements(addon)[0] as HTMLElement;
    const inputEl = elementMap.getElements(input)[0] as HTMLElement;
    const btnEl = elementMap.getElements(btn)[0] as HTMLElement;
    expect(compactEl.classList.contains('ant-space-compact')).toBe(true);
    expect(addonEl.classList.contains('ant-space-addon')).toBe(true);
    expect(addonEl.className).toContain('ant-space-addon-compact-first-item');
    expect(inputEl.className).toContain('compact');
    expect(btnEl.className).toContain('compact-last-item');

    flow.destroy();
  });

  it('renders ui:splitter and ui:splitter-panel with isolated body updates, ElementMap, #addon, and collapse events', async () => {
    let splitterRenders = 0;
    globalFunctions.addFactory(
      null,
      {name: 'splitter-render-probe', tags: ['ui-addon'], properties: []},
      'test',
      undefined,
      {
        meta: {
          [addonMetaKey]: function SplitterRenderProbe({children}: {children: React.ReactElement}) {
            splitterRenders++;
            return children;
          },
        },
      }
    );

    const flow = new Flow();
    const elementMap = new ElementMap();

    const splitter = flow.createBlock('splitter');
    splitter.setValue('#is', 'ui:splitter');
    splitter.setValue('style', {width: 500, height: 200});
    splitter.setValue('#optional', ['sizes', 'collapsed', 'onCollapse']);
    splitter.setValue('#addon', ['#-probe']);
    const probeAddon = splitter.createBlock('#-probe');
    probeAddon.setValue('#is', 'test:splitter-render-probe');
    splitter.setValue('#order', ['panel1', 'plainChild']);

    const panel1 = splitter.createBlock('panel1');
    panel1.setValue('#is', 'ui:splitter-panel');
    panel1.setValue('defaultSize', '40%');
    panel1.setValue('min', '20%');
    panel1.setValue('max', '70%');
    panel1.setValue('collapsible', true);
    panel1.setValue('#addon', ['#-tip']);
    const tip = panel1.createBlock('#-tip');
    tip.setValue('#is', 'ui:tooltip');
    tip.setValue('title', 'Panel Tip');
    panel1.setValue('#order', ['innerText']);
    const innerText = panel1.createBlock('innerText');
    innerText.setValue('#is', 'ui:text');
    innerText.setValue('content', 'Initial Inner');

    const plainChild = splitter.createBlock('plainChild');
    plainChild.setValue('#is', 'react:div');
    plainChild.setValue('content', 'Direct Child Panel');

    await root.waitRender(
      <ComponentContext.Provider value={makeCtx(elementMap)}>
        <TicloComp block={splitter} />
      </ComponentContext.Provider>
    );

    const splitterEl = elementMap.getElements(splitter)[0] as HTMLElement;
    const panel1El = elementMap.getElements(panel1)[0] as HTMLElement;
    expect(splitterEl.classList.contains('ant-splitter')).toBe(true);
    expect(splitterEl.querySelectorAll('.ant-splitter-panel')).toHaveLength(2);
    expect(elementMap.getBlock(panel1El)).toBe(panel1);
    expect(panel1El.textContent).toContain('Initial Inner');
    expect(splitterEl.textContent).toContain('Direct Child Panel');

    // Tooltip addon on panel body works
    await act(async () => {
      panel1El.dispatchEvent(new MouseEvent('mouseover', {bubbles: true}));
    });
    await vi.waitFor(() => expect(document.body.textContent).toContain('Panel Tip'));

    // Updating a descendant inside ui:splitter-panel must NOT re-render UiSplitter
    const baselineSplitterRenders = splitterRenders;
    await act(async () => {
      innerText.setValue('content', 'Updated Inner');
    });
    await root.waitRender();
    expect(panel1El.textContent).toContain('Updated Inner');
    expect(splitterRenders).toBe(baselineSplitterRenders);

    // Updating panel-level prop `min` updates UiSplitter panel props
    await act(async () => {
      panel1.setValue('min', '30%');
    });
    await root.waitRender();
    expect(splitterRenders).toBeGreaterThan(baselineSplitterRenders);

    // Clicking collapsible trigger on SplitBar updates collapsed output and emits onCollapse
    const collapseBtn = splitterEl.querySelector('.ant-splitter-bar-collapse-bar') as HTMLElement | null;
    if (collapseBtn) {
      await act(async () => {
        collapseBtn.click();
      });
      expect(Array.isArray(splitter.getValue('collapsed'))).toBe(true);
      const collapseEvt = splitter.getValue('onCollapse') as UiEvent;
      expect(collapseEvt).toBeInstanceOf(UiEvent);
      expect(Array.isArray(collapseEvt.data.collapsed)).toBe(true);
    }

    flow.destroy();
  });
});
