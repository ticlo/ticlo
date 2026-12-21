import React, {act} from 'react';
import {vi} from 'vitest';
import {StarFilled} from '@ant-design/icons';
import {DateTime} from 'luxon';
import {encode, Flow, getOutputDesc, globalFunctions, MemoryFlowStorage, Root, type DataMap} from '@ticlo/core';
import {ComponentContext, ElementMap, metaKey, revealChild, TicloComp} from '@ticlo/react';
import '../../react/style/index.css';
import {creatReactRoot, type ReactRoot} from '../../react/functions/__spec__/render.ts';
import {getUiIconNames, registerUiIcons, UiEvent, unregisterUiIcons} from '../index.ts';

const basicUiIds = [
  'ui:textarea',
  'ui:input-password',
  'ui:input-search',
  'ui:checkbox',
  'ui:checkbox-group',
  'ui:radio-group',
  'ui:segmented',
  'ui:input-number',
  'ui:slider',
  'ui:rate',
  'ui:text',
  'ui:title',
  'ui:paragraph',
  'ui:link',
  'ui:card',
  'ui:card-meta',
  'ui:avatar',
  'ui:alert',
  'ui:spin',
  'ui:progress',
  'ui:empty',
  'ui:result',
  'ui:statistic',
  'ui:icon',
  'ui:skeleton',
  'ui:skeleton-avatar',
  'ui:skeleton-button',
  'ui:skeleton-input',
  'ui:skeleton-image',
  'ui:skeleton-node',
  'ui:qrcode',
  'ui:pagination',
  'ui:input-otp',
  'ui:checkable-tag',
  'ui:avatar-group',
  'ui:statistic-timer',
];

const pickerAndTreeIds = [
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

function makeCtx(elementMap: ElementMap) {
  return {designMode: false, elementMap, select: () => false, addSelection: () => false};
}

function setNativeInputValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, value);
  el.dispatchEvent(new Event('input', {bubbles: true}));
}

describe('ui component contracts', () => {
  let root: ReactRoot;
  let previousActEnv: boolean | undefined;

  beforeEach(() => {
    const env = globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean};
    previousActEnv = env.IS_REACT_ACT_ENVIRONMENT;
    env.IS_REACT_ACT_ENVIRONMENT = true;
    root = creatReactRoot();
    document.body.append(root.div);
  });

  afterEach(async () => {
    await act(async () => root.remove());
    (globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean}).IS_REACT_ACT_ENVIRONMENT = previousActEnv;
  });

  it('registers descriptors, tags, metadata, and unsealed init conventions', () => {
    for (const id of [...basicUiIds, 'ui:breadcrumb', 'ui:steps', 'ui:tabs', 'ui:menu', 'ui:collapse', 'ui:timeline']) {
      const {desc, factory} = getRegistered(id);
      expect(desc?.tags, id).toContain('react-comp');
      expect(factory?.getMeta(metaKey), id).toBeTruthy();
    }
    for (const id of pickerAndTreeIds) {
      const {desc, factory} = getRegistered(id);
      expect(desc?.tags, id).toContain('react-comp');
      expect(factory?.getMeta(metaKey), id).toBeTruthy();
      expect(getOutputDesc(desc), id).toBeNull();
      expect((desc?.init as DataMap | undefined)?.['@d-seal'], `${id} @d-seal`).toBeUndefined();
    }
    for (const containerId of ['ui:tabs', 'ui:collapse']) {
      const {desc} = getRegistered(containerId);
      expect(desc?.childrenTags, containerId).toContain('react-comp');
      expect(
        desc?.properties.some((prop) => prop.name === 'items'),
        containerId
      ).toBe(false);
    }
  });

  it('registers and cleans up ElementMap DOM nodes across adapted and wrapped controls', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();
    const specs: Array<[string, DataMap]> = [
      ['ta', {'#is': 'ui:textarea'}],
      ['cb', {'#is': 'ui:checkbox'}],
      ['num', {'#is': 'ui:input-number'}],
      ['al', {'#is': 'ui:alert', 'title': 'Notice'}],
      ['ico', {'#is': 'ui:icon', 'name': 'star'}],
      ['qr', {'#is': 'ui:qrcode', 'value': 'https://ticlo.org'}],
      ['dp', {'#is': 'ui:date-picker'}],
      ['cp', {'#is': 'ui:color-picker', 'value': '#1677ff'}],
      ['tr', {'#is': 'ui:tree', 'treeData': [{key: 'k1', title: 'Node 1'}]}],
      ['trf', {'#is': 'ui:transfer', 'dataSource': [{key: '1', title: 'One'}]}],
    ];
    const blocks = specs.map(([name, data]) => {
      const b = flow.createBlock(name);
      for (const [k, v] of Object.entries(data)) b.setValue(k, v);
      return b;
    });

    await root.waitRender(
      <ComponentContext.Provider value={makeCtx(elementMap)}>
        {blocks.map((block) => (
          <TicloComp key={block._blockId} block={block} />
        ))}
      </ComponentContext.Provider>
    );

    for (const block of blocks) {
      expect(elementMap.getElements(block), block._prop._name).toHaveLength(1);
    }

    await act(async () => {
      root.remove();
    });
    for (const block of blocks) {
      expect(elementMap.getElements(block), block._prop._name).toHaveLength(0);
    }
  });

  it('resolves MemoryFlowStorage file paths for ui:avatar and ui:qrcode and supports registerUiIcons', async () => {
    registerUiIcons({'custom-star-filled': StarFilled});
    expect(getUiIconNames()).toContain('custom-star-filled');

    class ResolvingStorage extends MemoryFlowStorage {
      resolveFilePath(path: string) {
        return `https://cdn.example.test/${path}`;
      }
    }

    const rootNode = new Root();
    await rootNode.setStorage(new ResolvingStorage());
    const flow = rootNode.addFlow('media', undefined, undefined, true);
    const elementMap = new ElementMap();

    const avatar = flow.createBlock('av');
    avatar.setValue('#is', 'ui:avatar');
    avatar.setValue('src', 'assets/user.png');
    const qr = flow.createBlock('qr');
    qr.setValue('#is', 'ui:qrcode');
    qr.setValue('#optional', ['icon']);
    qr.setValue('value', 'https://ticlo.org');
    qr.setValue('type', 'svg');
    qr.setValue('icon', 'assets/logo.png');
    const icon = flow.createBlock('ico');
    icon.setValue('#is', 'ui:icon');
    icon.setValue('name', 'custom-star-filled');
    icon.setValue('size', 22);

    await root.waitRender(
      <ComponentContext.Provider value={makeCtx(elementMap)}>
        <TicloComp block={avatar} />
        <TicloComp block={qr} />
        <TicloComp block={icon} />
      </ComponentContext.Provider>
    );

    const avatarImg = (elementMap.getElements(avatar)[0] as HTMLElement).querySelector('img')!;
    expect(avatarImg.getAttribute('src')).toBe('https://cdn.example.test/assets/user.png');
    expect((elementMap.getElements(qr)[0] as HTMLElement).querySelector('image, img')).not.toBeNull();
    const iconEl = elementMap.getElements(icon)[0] as HTMLElement;
    expect(iconEl.querySelector('svg')).not.toBeNull();
    expect(iconEl.style.fontSize).toBe('22px');

    unregisterUiIcons(['custom-star-filled']);
    expect(getUiIconNames()).not.toContain('custom-star-filled');
    rootNode.destroy();
  });

  it('handles Luxon DateTime values, allowEmpty, and serializable UiEvent on date/time pickers and mentions', async () => {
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

    const mnt = flow.createBlock('mnt');
    mnt.setValue('#is', 'ui:mentions');
    mnt.setValue('#optional', ['onSearch', 'onSelect']);
    mnt.setValue('options', 'afc163, zombieJ');

    const timer = flow.createBlock('tmr');
    timer.setValue('#is', 'ui:statistic-timer');
    timer.setValue('type', 'countdown');
    timer.setValue('title', 'Remaining');
    timer.setValue('value', Date.now() + 120_000);
    timer.setValue('format', 'mm:ss');

    await root.waitRender(
      <ComponentContext.Provider value={makeCtx(elementMap)}>
        <TicloComp block={dp} />
        <TicloComp block={drp} />
        <TicloComp block={tp} />
        <TicloComp block={mnt} />
        <TicloComp block={timer} />
      </ComponentContext.Provider>
    );

    const dpEl = elementMap.getElements(dp)[0] as HTMLElement;
    expect((dpEl.querySelector('input') as HTMLInputElement).value).toBe('2026-03-15');
    expect(DateTime.isDateTime(dp.getValue('value'))).toBe(true);
    const clearBtn = dpEl.querySelector('.ant-picker-clear') as HTMLElement;
    await act(async () => {
      clearBtn.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    });
    expect(dp.getValue('value')).toBeNull();
    expect(dp.getValue('textOutput')).toBe('');
    expect(() => encode(dp.getValue('onChange') as UiEvent)).not.toThrow();

    const rangeOut = drp.getValue('value') as [DateTime | null, DateTime | null];
    expect(DateTime.isDateTime(rangeOut[0])).toBe(true);
    expect(rangeOut[1]).toBeNull();
    expect(DateTime.isDateTime(tp.getValue('value'))).toBe(true);

    const mntTextarea = (elementMap.getElements(mnt)[0] as HTMLElement).querySelector(
      'textarea'
    ) as HTMLTextAreaElement;
    await act(async () => {
      mntTextarea.focus();
      setNativeInputValue(mntTextarea, 'hi @afc');
      mntTextarea.setSelectionRange(7, 7);
      mntTextarea.dispatchEvent(new KeyboardEvent('keyup', {key: 'c', bubbles: true}));
    });
    expect((mnt.getValue('onSearch') as UiEvent).data).toMatchObject({text: 'afc', prefix: '@'});

    const timerEl = elementMap.getElements(timer)[0] as HTMLElement;
    expect(timerEl.querySelector('.ant-statistic-content-value')?.textContent).toMatch(/^\d{2}:\d{2}$/);
  });

  it('preserves Block state on destroyOnHidden and focuses target via revealChild on tabs and collapse', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const tabs = flow.createBlock('tabs');
    tabs.setValue('#is', 'ui:tabs');
    tabs.setValue('#optional', ['activeKey']);
    tabs.setValue('destroyOnHidden', true);
    tabs.setValue('selectedIndex', 0);
    tabs.setValue('#order', ['first', 'extra']);
    const t1 = tabs.createBlock('first');
    t1.setValue('#is', 'react:div');
    t1.setValue('content', 'Tab One');
    const t2 = tabs.createBlock('extra');
    t2.setValue('#is', 'react:div');
    t2.setValue('content', 'Tab Extra');
    t2.setValue('keepMe', 'intact');

    const collapse = flow.createBlock('col');
    collapse.setValue('#is', 'ui:collapse');
    collapse.setValue('#optional', ['activeKey']);
    collapse.setValue('accordion', true);
    collapse.setValue('destroyOnHidden', true);
    collapse.setValue('activeKeys', ['c1']);
    collapse.setValue('#order', ['c1', 'c2']);
    const c1 = collapse.createBlock('c1');
    c1.setValue('#is', 'react:div');
    c1.setValue('content', 'Col One');
    const c2 = collapse.createBlock('c2');
    c2.setValue('#is', 'react:div');
    c2.setValue('content', 'Col Two');

    flow.applyChange();
    await root.waitRender(
      <ComponentContext.Provider value={makeCtx(elementMap)}>
        <TicloComp block={tabs} />
        <TicloComp block={collapse} />
      </ComponentContext.Provider>
    );

    expect(t2._destroyed).toBe(false);
    expect(t2.getValue('keepMe')).toBe('intact');
    expect(root.div.textContent).not.toContain('Tab Extra');
    await act(async () => {
      revealChild(tabs, t2);
      revealChild(collapse, c2);
    });
    flow.applyChange();
    expect(tabs.getValue('activeKey')).toBe('extra');
    expect(collapse.getValue('activeKey')).toBe('c2');
    expect(root.div.textContent).toContain('Tab Extra');
    expect(root.div.textContent).toContain('Col Two');
  });

  it('guards Antd deprecation warnings for ui:menu inlineCollapsed and ui:timeline legacy keys', async () => {
    const warnSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const flow = new Flow();
      const menu = flow.createBlock('menu');
      menu.setValue('#is', 'ui:menu');
      menu.setValue('mode', 'horizontal');
      menu.setValue('inlineCollapsed', true);
      menu.setValue('items', [{key: 'home', label: 'Home'}]);

      const timeline = flow.createBlock('tl');
      timeline.setValue('#is', 'ui:timeline');
      timeline.setValue('items', [{key: '1', label: 'Legacy', children: 'Body', dot: '*', position: 'right'}]);

      await root.waitRender(
        <div>
          <TicloComp block={menu} />
          <TicloComp block={timeline} />
        </div>
      );

      const warnings = warnSpy.mock.calls
        .map((args) => args.map(String).join(' '))
        .filter((msg) => msg.includes('inlineCollapsed') || msg.includes('Timeline') || msg.includes('deprecated'));
      expect(warnings).toHaveLength(0);
    } finally {
      warnSpy.mockRestore();
    }
  });
});
