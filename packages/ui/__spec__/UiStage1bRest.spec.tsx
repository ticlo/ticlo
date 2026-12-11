import React, {act} from 'react';
import {StarFilled} from '@ant-design/icons';
import {Flow, globalFunctions, MemoryFlowStorage, Root} from '@ticlo/core';
import {ComponentContext, ElementMap, metaKey, TicloComp} from '@ticlo/react';
import {creatReactRoot, type ReactRoot} from '../../react/functions/__spec__/render.ts';
import {getUiIconNames, registerUiIcons, UiEvent, unregisterUiIcons} from '../index.ts';

const stage1bRestIds = [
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

function getRegistered(id: string) {
  const dispatcher = globalFunctions.listen(id, null);
  const factory = dispatcher?.getValue();
  return {desc: factory?.desc, factory};
}

function setNativeInputValue(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
  input.dispatchEvent(new Event('input', {bubbles: true}));
}

describe('ui stage 1b remaining components', () => {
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

  it('registers all remaining Stage 1b components under ui library with react-comp metadata', () => {
    for (const id of stage1bRestIds) {
      const {desc, factory} = getRegistered(id);
      expect(desc?.tags, id).toContain('react-comp');
      expect(factory?.getMeta(metaKey), id).toBeTruthy();
    }
  });

  it('registers and cleans up ElementMap DOM nodes for adapted and wrapped Stage 1b components', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const icon = flow.createBlock('ico');
    icon.setValue('#is', 'ui:icon');
    icon.setValue('name', 'star');
    const skeleton = flow.createBlock('sk');
    skeleton.setValue('#is', 'ui:skeleton');
    const skAvatar = flow.createBlock('ska');
    skAvatar.setValue('#is', 'ui:skeleton-avatar');
    const skButton = flow.createBlock('skb');
    skButton.setValue('#is', 'ui:skeleton-button');
    const qrcode = flow.createBlock('qr');
    qrcode.setValue('#is', 'ui:qrcode');
    qrcode.setValue('value', 'https://ticlo.org');
    const pagination = flow.createBlock('pg');
    pagination.setValue('#is', 'ui:pagination');
    pagination.setValue('total', 50);
    const otp = flow.createBlock('otp');
    otp.setValue('#is', 'ui:input-otp');
    const ctag = flow.createBlock('ctag');
    ctag.setValue('#is', 'ui:checkable-tag');
    const avGroup = flow.createBlock('avg');
    avGroup.setValue('#is', 'ui:avatar-group');
    const timer = flow.createBlock('tmr');
    timer.setValue('#is', 'ui:statistic-timer');
    timer.setValue('value', Date.now() + 60_000);

    const blocks = [icon, skeleton, skAvatar, skButton, qrcode, pagination, otp, ctag, avGroup, timer];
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

  it('renders ui:icon, applies size/color/onClick, and supports registerUiIcons/unregisterUiIcons', async () => {
    registerUiIcons({'custom-star-filled': StarFilled});
    expect(getUiIconNames()).toContain('custom-star-filled');

    const flow = new Flow();
    const elementMap = new ElementMap();

    const icon = flow.createBlock('ico');
    icon.setValue('#is', 'ui:icon');
    icon.setValue('#optional', ['onClick']);
    icon.setValue('name', 'custom-star-filled');
    icon.setValue('size', 22);
    icon.setValue('color', '#1677ff');

    const unknown = flow.createBlock('unk');
    unknown.setValue('#is', 'ui:icon');
    unknown.setValue('name', 'does-not-exist');

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={icon} />
        <TicloComp block={unknown} />
      </ComponentContext.Provider>
    );

    const iconEl = elementMap.getElements(icon)[0] as HTMLElement;
    expect(iconEl.querySelector('svg')).not.toBeNull();
    expect(iconEl.style.fontSize).toBe('22px');
    expect(iconEl.style.color).toBeTruthy();
    expect(elementMap.getElements(unknown)).toBeUndefined();

    await act(async () => {
      iconEl.click();
    });
    const clickEvent = icon.getValue('onClick') as UiEvent;
    expect(clickEvent).toBeInstanceOf(UiEvent);
    expect(clickEvent.type).toBe('click');

    unregisterUiIcons(['custom-star-filled']);
    expect(getUiIconNames()).not.toContain('custom-star-filled');
  });

  it('toggles ui:skeleton loading vs children and renders skeleton subcomponents', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const sk = flow.createBlock('sk');
    sk.setValue('#is', 'ui:skeleton');
    sk.setValue('loading', true);
    sk.setValue('#order', ['child']);
    const child = sk.createBlock('child');
    child.setValue('#is', 'react:span');
    child.setValue('content', 'Loaded Content');

    const skBtn = flow.createBlock('skb');
    skBtn.setValue('#is', 'ui:skeleton-button');
    skBtn.setValue('block', true);

    const skNode = flow.createBlock('skn');
    skNode.setValue('#is', 'ui:skeleton-node');
    skNode.setValue('#order', ['inner']);
    const inner = skNode.createBlock('inner');
    inner.setValue('#is', 'react:span');
    inner.setValue('content', 'CustomPlaceholder');

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={sk} />
        <TicloComp block={skBtn} />
        <TicloComp block={skNode} />
      </ComponentContext.Provider>
    );

    expect(root.div.querySelector('.ant-skeleton-section')).not.toBeNull();
    expect(root.div.textContent).not.toContain('Loaded Content');
    const skBtnEl = elementMap.getElements(skBtn)[0] as HTMLElement;
    expect(skBtnEl.style.display).toBe('block');
    expect((elementMap.getElements(skNode)[0] as HTMLElement).textContent).toContain('CustomPlaceholder');

    sk.setValue('loading', false);
    await root.waitRender();
    expect(root.div.textContent).toContain('Loaded Content');
  });

  it('renders ui:qrcode svg/icon file-path and emits onRefresh when expired', async () => {
    class ResolvingStorage extends MemoryFlowStorage {
      resolveFilePath(path: string) {
        return `https://cdn.example.test/${path}`;
      }
    }

    const rootNode = new Root();
    await rootNode.setStorage(new ResolvingStorage());
    const flow = rootNode.addFlow('qrpage', undefined, undefined, true);
    const elementMap = new ElementMap();

    const qr = flow.createBlock('qr');
    qr.setValue('#is', 'ui:qrcode');
    qr.setValue('#optional', ['icon', 'onRefresh']);
    qr.setValue('value', 'https://ticlo.org');
    qr.setValue('type', 'svg');
    qr.setValue('icon', 'assets/logo.png');
    qr.setValue('status', 'expired');

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={qr} />
      </ComponentContext.Provider>
    );

    const qrEl = elementMap.getElements(qr)[0] as HTMLElement;
    expect(qrEl.querySelector('svg')).not.toBeNull();
    expect(qrEl.querySelector('image, img')).not.toBeNull();

    const refreshBtn = qrEl.querySelector('button') as HTMLButtonElement;
    await act(async () => {
      refreshBtn.click();
    });
    const refreshEvent = qr.getValue('onRefresh') as UiEvent;
    expect(refreshEvent).toBeInstanceOf(UiEvent);
    expect(refreshEvent.type).toBe('refresh');

    rootNode.destroy();
  });

  it('handles ui:pagination unbound dual outputs before onChange and bound current mode', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();
    const src = flow.createBlock('src');
    src.setValue('page', 1);

    const pg = flow.createBlock('pg');
    pg.setValue('#is', 'ui:pagination');
    pg.setValue('#optional', ['pageSizeOutput', 'onChange']);
    pg.setValue('current', 1);
    pg.setValue('pageSize', 10);
    pg.setValue('total', 50);

    let observedPage: unknown;
    let observedPageSize: unknown;
    pg.getProperty('onChange').listen({
      onChange(val) {
        if (val instanceof UiEvent) {
          observedPage = pg.getValue('current');
          observedPageSize = pg.getValue('pageSizeOutput');
        }
      },
    });

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={pg} />
      </ComponentContext.Provider>
    );

    const pgEl = elementMap.getElements(pg)[0] as HTMLElement;
    const page2Item = pgEl.querySelector('.ant-pagination-item-2 a') as HTMLElement;
    await act(async () => {
      page2Item.click();
    });
    expect(observedPage).toBe(2);
    expect(observedPageSize).toBe(10);
    expect(pg.getValue('current')).toBe(2);
    expect(pg.getValue('pageSizeOutput')).toBe(10);
    expect(pgEl.querySelector('.ant-pagination-item-active')?.textContent).toBe('2');

    // Bind current -> strictly controlled by src.page
    pg.setBinding('current', '##.src.page');
    await root.waitRender();
    expect(pgEl.querySelector('.ant-pagination-item-active')?.textContent).toBe('1');
    await act(async () => {
      (pgEl.querySelector('.ant-pagination-item-3 a') as HTMLElement).click();
    });
    expect(pg.getValue('current')).toBe(1);
    expect((pg.getValue('onChange') as UiEvent).data.page).toBe(3);
    expect(pgEl.querySelector('.ant-pagination-item-active')?.textContent).toBe('1');
    src.setValue('page', 3);
    await root.waitRender();
    expect(pgEl.querySelector('.ant-pagination-item-active')?.textContent).toBe('3');
  });

  it('supports ui:input-otp, ui:checkable-tag, ui:avatar-group maxCount, and ui:statistic-timer', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const otp = flow.createBlock('otp');
    otp.setValue('#is', 'ui:input-otp');
    otp.setValue('#optional', ['onInput', 'onChange']);
    otp.setValue('length', 4);

    const tagSrc = flow.createBlock('tsrc');
    tagSrc.setValue('checked', true);
    const ctag = flow.createBlock('ctag');
    ctag.setValue('#is', 'ui:checkable-tag');
    ctag.setValue('checked', false);
    ctag.setValue('#order', ['lbl']);
    const lbl = ctag.createBlock('lbl');
    lbl.setValue('#is', 'react:span');
    lbl.setValue('content', 'Hot');

    const avGroup = flow.createBlock('avg');
    avGroup.setValue('#is', 'ui:avatar-group');
    avGroup.setValue('maxCount', 2);
    avGroup.setValue('#order', ['a1', 'a2', 'a3']);
    for (const key of ['a1', 'a2', 'a3']) {
      const av = avGroup.createBlock(key);
      av.setValue('#is', 'ui:avatar');
      av.setValue('#order', ['t']);
      const t = av.createBlock('t');
      t.setValue('#is', 'react:span');
      t.setValue('content', key.toUpperCase());
    }

    const timer = flow.createBlock('tmr');
    timer.setValue('#is', 'ui:statistic-timer');
    timer.setValue('type', 'countdown');
    timer.setValue('title', 'Remaining');
    timer.setValue('value', Date.now() + 120_000);
    timer.setValue('format', 'mm:ss');

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={otp} />
        <TicloComp block={ctag} />
        <TicloComp block={avGroup} />
        <TicloComp block={timer} />
      </ComponentContext.Provider>
    );

    const otpInputs = Array.from((elementMap.getElements(otp)[0] as HTMLElement).querySelectorAll('input'));
    expect(otpInputs).toHaveLength(4);
    await act(async () => {
      setNativeInputValue(otpInputs[0], '1');
      setNativeInputValue(otpInputs[1], '2');
      setNativeInputValue(otpInputs[2], '3');
      setNativeInputValue(otpInputs[3], '4');
    });
    expect(otp.getValue('value')).toBe('1234');
    expect((otp.getValue('onInput') as UiEvent).type).toBe('input');
    expect((otp.getValue('onChange') as UiEvent).data.value).toBe('1234');

    const ctagEl = elementMap.getElements(ctag)[0] as HTMLElement;
    expect(ctagEl.classList.contains('ant-tag-checkable-checked')).toBe(false);
    await act(async () => {
      ctagEl.click();
    });
    expect(ctag.getValue('checked')).toBe(true);
    expect(ctagEl.classList.contains('ant-tag-checkable-checked')).toBe(true);

    ctag.setBinding('checked', '##.tsrc.checked');
    await root.waitRender();
    expect(ctagEl.classList.contains('ant-tag-checkable-checked')).toBe(true);
    await act(async () => {
      ctagEl.click();
    });
    expect(ctagEl.classList.contains('ant-tag-checkable-checked')).toBe(true);

    const avGroupEl = elementMap.getElements(avGroup)[0] as HTMLElement;
    expect(avGroupEl.textContent).toContain('+1');

    const timerEl = elementMap.getElements(timer)[0] as HTMLElement;
    expect(timerEl.textContent).toContain('Remaining');
    expect(timerEl.querySelector('.ant-statistic-content-value')?.textContent).toMatch(/^\d{2}:\d{2}$/);
  });
});
