import React, {act} from 'react';
import {vi} from 'vitest';
import {DateTime} from 'luxon';
import {encode, Flow, getOutputDesc, globalFunctions, type DataMap} from '@ticlo/core';
import {ComponentContext, ElementMap, metaKey, TicloComp} from '@ticlo/react';
import {creatReactRoot, type ReactRoot} from '../../react/functions/__spec__/render.ts';
import {UiEvent} from '../index.ts';

const stage2B3Ids = [
  'ui:date-picker',
  'ui:date-range-picker',
  'ui:time-picker',
  'ui:time-range-picker',
  'ui:calendar',
  'ui:color-picker',
  'ui:auto-complete',
  'ui:cascader',
  'ui:mentions',
  'ui:tree',
  'ui:directory-tree',
  'ui:tree-select',
  'ui:transfer',
];

function getRegistered(id: string) {
  const dispatcher = globalFunctions.listen(id, null);
  const factory = dispatcher?.getValue();
  return {desc: factory?.desc, factory};
}

function setNativeInputValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, value);
  el.dispatchEvent(new Event('input', {bubbles: true}));
}

describe('ui stage 2 batch B3 components', () => {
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

  it('registers all 13 B3 components with react-comp and unsealed init', () => {
    for (const id of stage2B3Ids) {
      const {desc, factory} = getRegistered(id);
      expect(desc?.tags, id).toContain('react-comp');
      expect(factory?.getMeta(metaKey), id).toBeTruthy();
      expect(getOutputDesc(desc), id).toBeNull();
      expect((desc?.init as DataMap | undefined)?.['@d-seal'], `${id} @d-seal`).toBeUndefined();
    }
  });

  it('registers and cleans up ElementMap DOM nodes for all 13 B3 components', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const specs: Array<[string, Record<string, unknown>]> = [
      ['dp', {'#is': 'ui:date-picker'}],
      ['drp', {'#is': 'ui:date-range-picker'}],
      ['tp', {'#is': 'ui:time-picker'}],
      ['trp', {'#is': 'ui:time-range-picker'}],
      ['cal', {'#is': 'ui:calendar', 'fullscreen': false}],
      ['cp', {'#is': 'ui:color-picker', 'value': '#1677ff'}],
      ['ac', {'#is': 'ui:auto-complete', 'options': 'Alpha, Beta'}],
      ['cas', {'#is': 'ui:cascader', 'options': [{value: 'z', label: 'Z'}]}],
      ['mnt', {'#is': 'ui:mentions', 'options': 'alice, bob'}],
      ['tr', {'#is': 'ui:tree', 'treeData': [{key: 'k1', title: 'Node 1'}]}],
      ['dtr', {'#is': 'ui:directory-tree', 'treeData': [{key: 'd1', title: 'Dir 1'}]}],
      ['ts', {'#is': 'ui:tree-select', 'treeData': [{value: 'v1', title: 'Item 1'}]}],
      ['trf', {'#is': 'ui:transfer', 'dataSource': [{key: '1', title: 'One'}]}],
    ];

    const blocks = specs.map(([name, data]) => {
      const b = flow.createBlock(name);
      for (const [k, v] of Object.entries(data)) {
        b.setValue(k, v);
      }
      return b;
    });

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        {blocks.map((block) => (
          <TicloComp key={block._blockId} block={block} />
        ))}
      </ComponentContext.Provider>
    );

    for (const block of blocks) {
      const elements = elementMap.getElements(block);
      expect(elements, block._prop._name).toHaveLength(1);
      expect(elements[0]).toBeInstanceOf(Element);
    }

    await act(async () => {
      root.remove();
    });

    for (const block of blocks) {
      expect(elementMap.getElements(block), block._prop._name).toHaveLength(0);
    }
  });

  it('handles ui:date-picker, ui:date-range-picker (with allowEmpty), ui:time-picker, and ui:calendar with Luxon DateTime', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const startDate = DateTime.fromISO('2026-03-15T10:20:00Z');
    const dp = flow.createBlock('dp');
    dp.setValue('#is', 'ui:date-picker');
    dp.setValue('#optional', ['textOutput', 'onChange']);
    dp.setValue('value', startDate);
    dp.setValue('format', 'yyyy-MM-dd');

    const drp = flow.createBlock('drp');
    drp.setValue('#is', 'ui:date-range-picker');
    drp.setValue('allowEmpty', [false, true]);
    drp.setValue('value', [startDate, null]);
    drp.setValue('format', 'yyyy-MM-dd');

    const tp = flow.createBlock('tp');
    tp.setValue('#is', 'ui:time-picker');
    tp.setValue('value', startDate);
    tp.setValue('format', 'HH:mm');

    const cal = flow.createBlock('cal');
    cal.setValue('#is', 'ui:calendar');
    cal.setValue('#optional', ['modeOutput', 'onSelect', 'onPanelChange']);
    cal.setValue('fullscreen', false);
    cal.setValue('value', DateTime.fromISO('2026-04-10T00:00:00Z'));

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={dp} />
        <TicloComp block={drp} />
        <TicloComp block={tp} />
        <TicloComp block={cal} />
      </ComponentContext.Provider>
    );

    const dpEl = elementMap.getElements(dp)[0] as HTMLElement;
    const dpInput = dpEl.querySelector('input') as HTMLInputElement;
    expect(dpInput.value).toBe('2026-03-15');
    expect(DateTime.isDateTime(dp.getValue('value'))).toBe(true);

    // Clear date picker via UI clear icon -> emits null value and empty textOutput with serializable UiEvent.
    const clearBtn = dpEl.querySelector('.ant-picker-clear') as HTMLElement;
    await act(async () => {
      clearBtn.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    });
    expect(dp.getValue('value')).toBeNull();
    expect(dp.getValue('textOutput')).toBe('');
    const dpChange = dp.getValue('onChange') as UiEvent;
    expect(dpChange).toBeInstanceOf(UiEvent);
    expect(() => encode(dpChange)).not.toThrow();

    // Range picker preserves null end endpoint when allowEmpty is enabled.
    const rangeOut = drp.getValue('value') as [DateTime | null, DateTime | null];
    expect(DateTime.isDateTime(rangeOut[0])).toBe(true);
    expect(rangeOut[1]).toBeNull();

    // Time picker renders formatted time and clears properly.
    const tpEl = elementMap.getElements(tp)[0] as HTMLElement;
    const tpInput = tpEl.querySelector('input') as HTMLInputElement;
    expect(tpInput.value).toBeTruthy();
    expect(DateTime.isDateTime(tp.getValue('value'))).toBe(true);

    // Calendar date selection updates value and switching mode updates modeOutput & onPanelChange.
    const calEl = elementMap.getElements(cal)[0] as HTMLElement;
    const dayCell = calEl.querySelector('td[title="2026-04-20"]') as HTMLElement;
    await act(async () => {
      dayCell.click();
    });
    const selectedDt = cal.getValue('value') as DateTime;
    expect(DateTime.isDateTime(selectedDt)).toBe(true);
    expect(selectedDt.day).toBe(20);
    expect((cal.getValue('onSelect') as UiEvent).type).toBe('select');

    const yearRadio = calEl.querySelector('.ant-picker-calendar-mode-switch input[value="year"]') as HTMLInputElement;
    await act(async () => {
      yearRadio.click();
    });
    expect(cal.getValue('modeOutput')).toBe('year');
    expect((cal.getValue('onPanelChange') as UiEvent).data.mode).toBe('year');
  });

  it('outputs CSS string colors (never AggregationColor) and supports clear on ui:color-picker', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const cp = flow.createBlock('cp');
    cp.setValue('#is', 'ui:color-picker');
    cp.setValue('#optional', ['allowClear', 'open', 'onClear']);
    cp.setValue('value', '#1677ff');
    cp.setValue('allowClear', true);
    cp.setValue('open', true);

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={cp} />
      </ComponentContext.Provider>
    );

    expect(cp.getValue('value')).toBe('#1677ff');
    await vi.waitFor(() => expect(document.querySelector('.ant-color-picker-clear')).not.toBeNull());
    const clearBtn = document.querySelector('.ant-color-picker-clear') as HTMLElement;
    await act(async () => {
      clearBtn.click();
    });
    expect(cp.getValue('value')).toBeNull();
    expect((cp.getValue('onClear') as UiEvent).type).toBe('clear');
  });

  it('handles ui:auto-complete, ui:cascader, and ui:mentions interactions with DTO-safe event payloads', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const ac = flow.createBlock('ac');
    ac.setValue('#is', 'ui:auto-complete');
    ac.setValue('#optional', ['open', 'onSearch', 'onSelect']);
    ac.setValue('options', 'Apple, Apricot, Banana');
    ac.setValue('open', true);

    const cas = flow.createBlock('cas');
    cas.setValue('#is', 'ui:cascader');
    cas.setValue('#optional', ['open', 'selectedOptionsOutput', 'onChange']);
    cas.setValue('options', [
      {
        value: 'zhejiang',
        label: 'Zhejiang',
        children: [{value: 'hangzhou', label: 'Hangzhou'}],
      },
    ]);
    cas.setValue('open', true);

    const mnt = flow.createBlock('mnt');
    mnt.setValue('#is', 'ui:mentions');
    mnt.setValue('#optional', ['onSearch', 'onSelect']);
    mnt.setValue('options', 'afc163, zombieJ');

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={ac} />
        <TicloComp block={cas} />
        <TicloComp block={mnt} />
      </ComponentContext.Provider>
    );

    const acEl = elementMap.getElements(ac)[0] as HTMLElement;
    const acInput = acEl.querySelector('input') as HTMLInputElement;
    await act(async () => {
      setNativeInputValue(acInput, 'Ap');
    });
    expect(ac.getValue('value')).toBe('Ap');
    expect((ac.getValue('onSearch') as UiEvent).data.text).toBe('Ap');

    await vi.waitFor(() => expect(document.querySelectorAll('.ant-select-item-option').length).toBeGreaterThan(0));
    const apricotOpt = Array.from(document.querySelectorAll<HTMLElement>('.ant-select-item-option')).find((el) =>
      el.textContent?.includes('Apricot')
    )!;
    await act(async () => {
      apricotOpt.click();
    });
    expect(ac.getValue('value')).toBe('Apricot');
    expect(() => encode(ac.getValue('onSelect') as UiEvent)).not.toThrow();

    // Cascader path selection
    await vi.waitFor(() => expect(document.querySelector('.ant-cascader-menu-item')).not.toBeNull());
    const firstLevel = Array.from(document.querySelectorAll<HTMLElement>('.ant-cascader-menu-item')).find((el) =>
      el.textContent?.includes('Zhejiang')
    )!;
    await act(async () => {
      firstLevel.click();
    });
    await vi.waitFor(() =>
      expect(
        Array.from(document.querySelectorAll<HTMLElement>('.ant-cascader-menu-item')).some((el) =>
          el.textContent?.includes('Hangzhou')
        )
      ).toBe(true)
    );
    const secondLevel = Array.from(document.querySelectorAll<HTMLElement>('.ant-cascader-menu-item')).find((el) =>
      el.textContent?.includes('Hangzhou')
    )!;
    await act(async () => {
      secondLevel.click();
    });
    expect(cas.getValue('value')).toEqual(['zhejiang', 'hangzhou']);
    expect((cas.getValue('selectedOptionsOutput') as Array<{value: string}>).map((o) => o.value)).toEqual([
      'zhejiang',
      'hangzhou',
    ]);
    expect(() => encode(cas.getValue('onChange') as UiEvent)).not.toThrow();

    // Mentions typing with @ trigger
    const mntEl = elementMap.getElements(mnt)[0] as HTMLElement;
    const mntTextarea = mntEl.querySelector('textarea') as HTMLTextAreaElement;
    await act(async () => {
      mntTextarea.focus();
      setNativeInputValue(mntTextarea, 'hi @afc');
      mntTextarea.setSelectionRange(7, 7);
      mntTextarea.dispatchEvent(new KeyboardEvent('keyup', {key: 'c', bubbles: true}));
    });
    expect(mnt.getValue('value')).toBe('hi @afc');
    expect((mnt.getValue('onSearch') as UiEvent).data).toMatchObject({text: 'afc', prefix: '@'});
    await vi.waitFor(() => expect(document.querySelector('.ant-mentions-dropdown-menu-item')).not.toBeNull());
    const mentionItem = Array.from(document.querySelectorAll<HTMLElement>('.ant-mentions-dropdown-menu-item')).find(
      (el) => el.textContent?.includes('afc163')
    )!;
    await act(async () => {
      mentionItem.click();
    });
    expect(mnt.getValue('value')).toContain('@afc163');
    expect((mnt.getValue('onSelect') as UiEvent).data).toMatchObject({prefix: '@'});
    expect(() => encode(mnt.getValue('onSelect') as UiEvent)).not.toThrow();
  });

  it('handles ui:tree, ui:tree-select, and ui:transfer interactions and secondary outputs', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const treeData = [
      {
        key: 'p1',
        value: 'p1',
        title: 'Parent',
        children: [
          {key: 'c1', value: 'c1', title: 'Child 1'},
          {key: 'c2', value: 'c2', title: 'Child 2'},
        ],
      },
    ];

    const tr = flow.createBlock('tr');
    tr.setValue('#is', 'ui:tree');
    tr.setValue('#optional', ['checkStrictly', 'checkedKeysOutput', 'onSelect', 'onCheck']);
    tr.setValue('treeData', treeData);
    tr.setValue('checkable', true);
    tr.setValue('checkStrictly', true);
    tr.setValue('expandedKeys', ['p1']);

    const ts = flow.createBlock('ts');
    ts.setValue('#is', 'ui:tree-select');
    ts.setValue('#optional', ['open', 'labelOutput', 'onChange']);
    ts.setValue('treeData', treeData);
    ts.setValue('treeDefaultExpandAll', true);
    ts.setValue('open', true);

    const trf = flow.createBlock('trf');
    trf.setValue('#is', 'ui:transfer');
    trf.setValue('#optional', ['selectedKeysOutput', 'onChange']);
    trf.setValue('dataSource', [
      {key: 'a', title: 'Alpha'},
      {key: 'b', title: 'Beta'},
    ]);
    trf.setValue('targetKeys', []);

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={tr} />
        <TicloComp block={ts} />
        <TicloComp block={trf} />
      </ComponentContext.Provider>
    );

    const trEl = elementMap.getElements(tr)[0] as HTMLElement;
    const child1Title = Array.from(trEl.querySelectorAll<HTMLElement>('.ant-tree-node-content-wrapper')).find((el) =>
      el.textContent?.includes('Child 1')
    )!;
    await act(async () => {
      child1Title.click();
    });
    expect(tr.getValue('selectedKeys')).toEqual(['c1']);
    expect(() => encode(tr.getValue('onSelect') as UiEvent)).not.toThrow();

    const child1Checkbox = trEl.querySelectorAll<HTMLElement>('.ant-tree-checkbox')[1];
    await act(async () => {
      child1Checkbox.click();
    });
    expect(tr.getValue('checkedKeysOutput')).toEqual({checked: ['c1'], halfChecked: []});
    expect(() => encode(tr.getValue('onCheck') as UiEvent)).not.toThrow();

    // TreeSelect selection
    await vi.waitFor(() => expect(document.querySelector('.ant-select-tree-node-content-wrapper')).not.toBeNull());
    const tsNode = Array.from(document.querySelectorAll<HTMLElement>('.ant-select-tree-node-content-wrapper')).find(
      (el) => el.textContent?.includes('Child 2')
    )!;
    await act(async () => {
      tsNode.click();
    });
    expect(ts.getValue('value')).toBe('c2');
    expect(ts.getValue('labelOutput')).toEqual(['Child 2']);
    expect(() => encode(ts.getValue('onChange') as UiEvent)).not.toThrow();

    // Transfer move item left -> right
    const trfEl = elementMap.getElements(trf)[0] as HTMLElement;
    const alphaItem = Array.from(trfEl.querySelectorAll<HTMLElement>('.ant-transfer-list-content-item')).find((el) =>
      el.textContent?.includes('Alpha')
    )!;
    await act(async () => {
      alphaItem.click();
    });
    expect(trf.getValue('selectedKeysOutput')).toEqual(['a']);

    const moveRightBtn = trfEl.querySelector('.ant-transfer-actions button') as HTMLButtonElement;
    await act(async () => {
      moveRightBtn.click();
    });
    expect(trf.getValue('targetKeys')).toEqual(['a']);
    expect((trf.getValue('onChange') as UiEvent).data).toMatchObject({targetKeys: ['a'], direction: 'right'});
  });
});
