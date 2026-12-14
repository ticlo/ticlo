import React, {act} from 'react';
import {vi} from 'vitest';
import {BaseFunction, Block, encode, Flow, getDefaultFuncData, getOutputDesc, globalFunctions, Root} from '@ticlo/core';
import {WorkerFunctionGen} from '@ticlo/core/worker/WorkerFunctionGen.ts';
import {ComponentContext, ElementMap, metaKey, TicloComp} from '@ticlo/react';
import '../../react/style/index.css';
import {creatReactRoot, type ReactRoot} from '../../react/functions/__spec__/render.ts';
import {registerUiCallback, UiEvent, unregisterUiCallback} from '../index.ts';

function getRegistered(id: string) {
  const dispatcher = globalFunctions.listen(id, null);
  const factory = dispatcher?.getValue();
  return {desc: factory?.desc, factory};
}

function getListItems(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>('.ant-listy-item')];
}

function getGroupHeaders(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>('.ant-listy-group-header')];
}

describe('ui:listy', () => {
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

  it('registers ui:listy metadata, ElementMap hit-testing, and #addon wrapping', async () => {
    const listyReg = getRegistered('ui:listy');
    expect(listyReg.desc?.tags).toContain('react-comp');
    expect(listyReg.desc?.configs).not.toContain('#order');
    expect(listyReg.factory?.getMeta(metaKey)).toBeTruthy();
    expect(getOutputDesc(listyReg.desc)).toBeNull();

    const flow = new Flow();
    const elementMap = new ElementMap();
    flow.load({
      lst: {
        ...getDefaultFuncData(listyReg.desc),
        '#addon': ['#-tip'],
        '#-tip': {'#is': 'ui:tooltip', 'title': 'List Tip'},
      },
    });
    const lst = flow.getValue('lst') as Block;

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={lst} />
      </ComponentContext.Provider>
    );

    const outer = elementMap.getElements(lst)?.[0] as HTMLElement;
    expect(outer).toBeInstanceOf(HTMLElement);
    expect(document.contains(outer)).toBe(true);
    const listyRoot = outer.querySelector('.ant-listy') as HTMLElement;
    expect(listyRoot).toBeInstanceOf(HTMLElement);

    const items = getListItems(outer);
    expect(items).toHaveLength(3);
    expect(items.map((el) => el.textContent)).toEqual(['List Item 1', 'List Item 2', 'List Item 3']);
    expect(elementMap.findElementFromParent(items[0], root.div)).toBe(outer);
    expect(elementMap.getBlock(outer)).toBe(lst);
    flow.destroy();
  });

  it('supports labelField, descriptionField, primitive items, rowHoverable, semantic styles/classNames, and style/class merging', async () => {
    const flow = new Flow();
    const nativePropsObj = {
      style: {border: '1px solid red', padding: 4},
      className: 'native-list-box',
    };
    flow.load({
      lst: {
        '#is': 'ui:listy',
        '#optional': ['labelField', 'descriptionField', 'classNames', 'styles', 'props'],
        'rowKey': 'id',
        'labelField': 'name',
        'descriptionField': 'role',
        'rowHoverable': false,
        'style': {padding: 12},
        'class': 'block-list-box',
        'classNames': {item: 'custom-item-cls'},
        'styles': {item: {letterSpacing: '1px'}},
        'props': nativePropsObj,
        'items': [
          {id: 'u1', name: 'Alice', role: 'Admin'},
          {id: 'u2', name: 'Bob', role: 'Editor'},
        ],
      },
    });
    const lst = flow.getValue('lst') as Block;

    await root.waitRender(<TicloComp block={lst} />);

    const wrapper = root.div.firstElementChild as HTMLElement;
    expect(wrapper.classList.contains('native-list-box')).toBe(true);
    expect(wrapper.classList.contains('block-list-box')).toBe(true);
    expect(wrapper.style.border).toBe('1px solid red');
    expect(wrapper.style.padding).toBe('12px');
    expect(nativePropsObj).toEqual({style: {border: '1px solid red', padding: 4}, className: 'native-list-box'});

    const listyRoot = wrapper.querySelector('.ant-listy') as HTMLElement;
    expect(listyRoot.classList.contains('ant-listy-hoverable')).toBe(false);

    const items = getListItems(wrapper);
    expect(items).toHaveLength(2);
    expect(items[0].classList.contains('custom-item-cls')).toBe(true);
    expect(items[0].style.letterSpacing).toBe('1px');
    expect(items[0].textContent).toContain('Alice');
    expect(items[0].textContent).toContain('Admin');
    expect(items[1].textContent).toContain('Bob');
    expect(items[1].textContent).toContain('Editor');

    // Primitive array fallback
    await act(async () => {
      lst.setValue('items', ['Alpha', 42, true]);
    });
    await root.waitRender();
    expect(getListItems(wrapper).map((el) => el.textContent)).toEqual(['Alpha', '42', 'true']);

    flow.destroy();
  });

  it('supports grouping across non-contiguous items, sticky headers, and malformed props.group guards', async () => {
    const flow = new Flow();
    flow.load({
      lst: {
        '#is': 'ui:listy',
        '#optional': ['props'],
        'groupBy': 'dept',
        'sticky': true,
        'height': 200,
        'props': {group: {title: 'not-a-function'}},
        'items': [
          {key: '1', title: 'Alice', dept: 'Eng'},
          {key: '2', title: 'Carol', dept: 'Design'},
          {key: '3', title: 'Bob', dept: 'Eng'},
        ],
      },
    });
    const lst = flow.getValue('lst') as Block;

    await root.waitRender(<TicloComp block={lst} />);

    const headers = getGroupHeaders(root.div);
    expect(headers).toHaveLength(2);
    expect(headers.map((h) => h.textContent)).toEqual(['Eng', 'Design']);
    expect(headers[0].classList.contains('ant-listy-group-header-sticky')).toBe(true);

    const items = getListItems(root.div);
    expect(items.map((el) => el.textContent)).toEqual(['Alice', 'Bob', 'Carol']);

    // If groupBy is cleared and props.group is malformed (no key function), it is safely omitted.
    await act(async () => {
      lst.setValue('groupBy', undefined);
    });
    await root.waitRender();
    expect(getGroupHeaders(root.div)).toHaveLength(0);
    expect(getListItems(root.div)).toHaveLength(3);

    flow.destroy();
  });

  it('supports synchronous callbackRefs (/itemRender, /rowKey, /group/key, /group/title), unregister fallback, and missing IDs', async () => {
    const itemRenderId = 'test:listy-item-render';
    const rowKeyId = 'test:listy-row-key';
    const groupKeyId = 'test:listy-group-key';
    const groupTitleId = 'test:listy-group-title';
    const nativePropsObj = {
      group: {extra: true},
    };

    registerUiCallback(itemRenderId, (item: {title?: string}, index: number) => `${index}:${item.title}`);
    registerUiCallback(rowKeyId, (item: {code?: string}) => `rk-${item.code}`);
    registerUiCallback(groupKeyId, (item: {tier?: string}) => item.tier ?? 'none');
    registerUiCallback(
      groupTitleId,
      (groupKey: React.Key, groupItems: unknown[]) => `G(${groupKey}:${groupItems.length})`
    );

    const flow = new Flow();
    try {
      flow.load({
        lst: {
          '#is': 'ui:listy',
          '#optional': ['props', 'callbackRefs'],
          'props': nativePropsObj,
          'callbackRefs': {
            '/itemRender': itemRenderId,
            '/rowKey': rowKeyId,
            '/group/key': groupKeyId,
            '/group/title': groupTitleId,
            '/missingPath': 'missing:cb',
          },
          'items': [
            {code: 'A', title: 'First', tier: 'Gold'},
            {code: 'B', title: 'Second', tier: 'Gold'},
          ],
        },
      });
      const lst = flow.getValue('lst') as Block;

      await root.waitRender(<TicloComp block={lst} />);

      expect(getGroupHeaders(root.div).map((el) => el.textContent)).toEqual(['G(Gold:2)']);
      const listItems = getListItems(root.div);
      expect(listItems.map((el) => el.textContent)).toEqual(['0:First', '1:Second']);
      expect(listItems[0].getAttribute('data-key')).toContain('rk-A');
      expect(nativePropsObj).toEqual({group: {extra: true}});

      // Unregister itemRender & group/title callbacks -> falls back cleanly without throwing.
      unregisterUiCallback(itemRenderId);
      unregisterUiCallback(groupTitleId);
      await act(async () => {
        lst.setValue('rowHoverable', false);
      });
      await root.waitRender();
      expect(getListItems(root.div).map((el) => el.textContent)).toEqual(['First', 'Second']);
      expect(getGroupHeaders(root.div).map((el) => el.textContent)).toEqual(['Gold']);
    } finally {
      unregisterUiCallback(itemRenderId);
      unregisterUiCallback(rowKeyId);
      unregisterUiCallback(groupKeyId);
      unregisterUiCallback(groupTitleId);
      flow.destroy();
    }
  });

  it('supports named itemWorker and groupHeaderWorker with per-item isolation, non-serialized pools, and unmount cleanup', async () => {
    let itemRenderCount = 0;
    const probeType = 'test:listy-item-probe';
    class ItemProbeFunction extends BaseFunction {
      run() {
        itemRenderCount++;
        const item = this._data.getValue('item') as Record<string, unknown> | undefined;
        const index = this._data.getValue('index');
        const key = this._data.getValue('key');
        this._data.output(`W(${String(key)}:${String(index)}):${String(item?.name)}`);
      }
    }
    globalFunctions.addFactory(ItemProbeFunction, {
      id: probeType,
      name: 'listy-item-probe',
      properties: [
        {name: 'item', type: 'any'},
        {name: 'index', type: 'number'},
        {name: 'key', type: 'any'},
        {name: '#output', type: 'string', readonly: true},
      ],
    });

    const flow = new Flow();
    try {
      WorkerFunctionGen.registerType(
        {
          '#is': '',
          '#inputs': {
            '#is': '',
            '#custom': [
              {name: 'item', type: 'any'},
              {name: 'index', type: 'number'},
              {name: 'key', type: 'any'},
            ],
          },
          'probe': {
            '#is': probeType,
            '~item': '##.#inputs.item',
            '~index': '##.#inputs.index',
            '~key': '##.#inputs.key',
          },
          '#main': {'#is': 'react:span', '~content': '##.probe.#output'},
          '#outputs': {'#is': '', '~#return': '##.#main'},
        },
        {id: ':listy-item-tpl', name: 'listy-item-tpl'},
        undefined,
        flow.getFuncModule()
      );

      WorkerFunctionGen.registerType(
        {
          '#is': '',
          '#inputs': {
            '#is': '',
            '#custom': [
              {name: 'groupKey', type: 'any'},
              {name: 'items', type: 'array'},
              {name: 'count', type: 'number'},
            ],
          },
          'label': {
            '#is': 'string:join',
            'separator': ':',
            '~0': '##.#inputs.groupKey',
            '~1': '##.#inputs.count',
          },
          '#main': {'#is': 'react:span', '~content': '##.label.#output'},
          '#outputs': {'#is': '', '~#return': '##.#main'},
        },
        {id: ':listy-group-tpl', name: 'listy-group-tpl'},
        undefined,
        flow.getFuncModule()
      );

      const item2 = {key: 'k2', name: 'Beta', group: 'G1'};
      const item3 = {key: 'k3', name: 'Gamma', group: 'G2'};

      flow.load({
        lst: {
          '#is': 'ui:listy',
          '#optional': ['groupHeaderWorker'],
          'groupBy': 'group',
          'itemWorker': ':listy-item-tpl',
          'groupHeaderWorker': ':listy-group-tpl',
          'items': [{key: 'k1', name: 'Alpha', group: 'G1'}, item2, item3],
        },
      });
      const lst = flow.getValue('lst') as Block;

      await root.waitRender(<TicloComp block={lst} />);
      Root.run();
      await root.waitRender();

      await vi.waitFor(() => {
        expect(getGroupHeaders(root.div).map((h) => h.textContent)).toEqual(['G1:2', 'G2:1']);
        expect(getListItems(root.div).map((el) => el.textContent)).toEqual([
          'W(k1:0):Alpha',
          'W(k2:1):Beta',
          'W(k3:2):Gamma',
        ]);
      });

      // Hidden worker pools must not appear in flow.save()
      const saved = flow.save().lst as Record<string, unknown>;
      expect(Object.keys(saved).filter((k) => k.startsWith('#listy'))).toEqual([]);

      // Per-item isolation: changing only item 1 while preserving item2/item3 object references runs probe once (+1).
      const countBefore = itemRenderCount;
      await act(async () => {
        lst.setValue('items', [{key: 'k1', name: 'Alpha-2', group: 'G1'}, item2, item3]);
        Root.run();
      });
      await root.waitRender();
      await vi.waitFor(() => {
        expect(getListItems(root.div)[0].textContent).toBe('W(k1:0):Alpha-2');
      });
      expect(itemRenderCount - countBefore).toBe(1);

      // Unmount cleans up all hidden worker runtime fields.
      await root.waitRender(<div />);
      const leftover = [...lst._props.keys()].filter(
        (k) => (k.startsWith('#listyWorkers_') || k.startsWith('#listyGroupWorkers_')) && lst.getValue(k) !== undefined
      );
      expect(leftover).toHaveLength(0);
    } finally {
      globalFunctions.delete(probeType);
      flow.destroy();
    }
  });

  it('supports virtual scrolling, mounted window isolation, scrollTo, and unmount cleanup', async () => {
    const flow = new Flow();
    WorkerFunctionGen.registerType(
      {
        '#is': '',
        '#inputs': {
          '#is': '',
          '#custom': [
            {name: 'item', type: 'object'},
            {name: 'index', type: 'number'},
          ],
        },
        '#main': {'#is': 'react:span', '~content': '##.#inputs.item.title'},
        '#outputs': {'#is': '', '~#return': '##.#main'},
      },
      {id: ':virt-item', name: 'virt-item'},
      undefined,
      flow.getFuncModule()
    );

    const manyItems = Array.from({length: 60}, (_, i) => ({
      key: `row-${i}`,
      title: `Virtual Row ${i}`,
    }));

    flow.load({
      lst: {
        '#is': 'ui:listy',
        '#optional': ['scrollTo'],
        'virtual': true,
        'height': 120,
        'itemWorker': ':virt-item',
        'items': manyItems,
      },
    });
    const lst = flow.getValue('lst') as Block;

    await root.waitRender(<TicloComp block={lst} />);
    Root.run();
    await root.waitRender();

    await vi.waitFor(() => {
      const items = getListItems(root.div);
      expect(items.length).toBeGreaterThan(0);
      expect(items.length).toBeLessThan(60);
      expect(items[0].textContent).toBe('Virtual Row 0');
    });

    const poolKeys = [...lst._props.keys()].filter(
      (k) => k.startsWith('#listyWorkers_') && lst.getValue(k) !== undefined
    );
    expect(poolKeys).toHaveLength(1);
    const workersBlock = (lst.getValue(poolKeys[0]) as Block).queryValue('worker.#workers') as Block;
    const activeWorkers = [...workersBlock._props.keys()].filter(
      (k) => !k.startsWith('#') && workersBlock.getValue(k) !== undefined
    );
    expect(activeWorkers.length).toBeGreaterThan(0);
    expect(activeWorkers.length).toBeLessThan(60);

    // scrollTo by key
    await act(async () => {
      lst.setValue('scrollTo', {key: 'row-45', align: 'top'});
      Root.run();
    });
    await root.waitRender();
    await vi.waitFor(() => {
      const texts = getListItems(root.div).map((el) => el.textContent);
      expect(texts).toContain('Virtual Row 45');
    });

    await root.waitRender(<div />);
    const leftover = [...lst._props.keys()].filter(
      (k) => k.startsWith('#listyWorkers_') && lst.getValue(k) !== undefined
    );
    expect(leftover).toHaveLength(0);
    flow.destroy();
  });

  it('strictly gates onItemClick and onScroll on #optional, emits serializable UiEvent payloads, and composes native onScroll', async () => {
    const nativeOnScroll = vi.fn();
    const flow = new Flow();
    flow.load({
      lst: {
        '#is': 'ui:listy',
        '#optional': ['props'],
        'height': 100,
        'props': {onScroll: nativeOnScroll},
        'items': [
          {key: 'a', title: 'Alpha', extra: {nested: true}},
          {key: 'b', title: 'Beta'},
        ],
      },
    });
    const lst = flow.getValue('lst') as Block;

    await root.waitRender(<TicloComp block={lst} />);

    // Without onItemClick / onScroll in #optional, clicking or scrolling does not emit block outputs.
    const firstItem = getListItems(root.div)[0];
    await act(async () => {
      firstItem.click();
    });
    expect(lst.getValue('onItemClick')).toBeUndefined();

    const scrollHolder = root.div.querySelector('.ant-listy') as HTMLElement;
    await act(async () => {
      scrollHolder.scrollTop = 40;
      scrollHolder.dispatchEvent(new Event('scroll'));
    });
    expect(nativeOnScroll).toHaveBeenCalledTimes(1);
    expect(lst.getValue('onScroll')).toBeUndefined();

    // Enable onItemClick and onScroll in #optional.
    await act(async () => {
      lst.setValue('#optional', ['props', 'onItemClick', 'onScroll']);
    });
    await root.waitRender();

    const clickableChild = getListItems(root.div)[0].firstElementChild as HTMLElement;
    await act(async () => {
      clickableChild.click();
    });
    const clickEvt = lst.getValue('onItemClick') as UiEvent;
    expect(clickEvt).toBeInstanceOf(UiEvent);
    expect(clickEvt.type).toBe('itemClick');
    expect(clickEvt.data.key).toBe('a');
    expect(clickEvt.data.index).toBe(0);
    expect(clickEvt.data.item).toEqual({key: 'a', title: 'Alpha', extra: {nested: true}});
    expect(() => encode(clickEvt)).not.toThrow();

    await act(async () => {
      scrollHolder.scrollTop = 60;
      scrollHolder.dispatchEvent(new Event('scroll'));
    });
    expect(nativeOnScroll).toHaveBeenCalledTimes(2);
    const scrollEvt = lst.getValue('onScroll') as UiEvent;
    expect(scrollEvt).toBeInstanceOf(UiEvent);
    expect(scrollEvt.type).toBe('scroll');
    expect(typeof scrollEvt.data.scrollTop).toBe('number');
    expect(() => encode(scrollEvt)).not.toThrow();

    flow.destroy();
  });
});
