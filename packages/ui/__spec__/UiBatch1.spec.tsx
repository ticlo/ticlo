import React, {act} from 'react';
import {Flow, globalFunctions, MemoryFlowStorage, Root} from '@ticlo/core';
import {ComponentContext, ElementMap, metaKey, TicloComp} from '@ticlo/react';
import {creatReactRoot, type ReactRoot} from '../../react/functions/__spec__/render.ts';
import {UiEvent} from '../index.ts';

const batch1Ids = [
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
];

function getRegistered(id: string) {
  const dispatcher = globalFunctions.listen(id, null);
  const factory = dispatcher?.getValue();
  return {desc: factory?.desc, factory};
}

function setNativeValue(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  setter?.call(element, value);
  element.dispatchEvent(new Event('input', {bubbles: true}));
}

function findSelfOrDescendant<K extends keyof HTMLElementTagNameMap>(el: Element, tag: K): HTMLElementTagNameMap[K] {
  return (el.tagName.toLowerCase() === tag ? el : el.querySelector(tag)) as HTMLElementTagNameMap[K];
}

describe('ui batch 1 components', () => {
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

  it('registers all Batch 1 components under ui library with react-comp metadata', () => {
    for (const id of batch1Ids) {
      const {desc, factory} = getRegistered(id);
      expect(desc?.tags, id).toContain('react-comp');
      expect(factory?.getMeta(metaKey), id).toBeTruthy();
    }
  });

  it('registers and cleans up ElementMap DOM nodes for adapted and wrapped refs', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const textarea = flow.createBlock('ta');
    textarea.setValue('#is', 'ui:textarea');
    const checkbox = flow.createBlock('cb');
    checkbox.setValue('#is', 'ui:checkbox');
    const num = flow.createBlock('num');
    num.setValue('#is', 'ui:input-number');
    const alert = flow.createBlock('al');
    alert.setValue('#is', 'ui:alert');
    alert.setValue('title', 'Notice');
    const slider = flow.createBlock('sl');
    slider.setValue('#is', 'ui:slider');
    const rate = flow.createBlock('rt');
    rate.setValue('#is', 'ui:rate');

    const blocks = [textarea, checkbox, num, alert, slider, rate];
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

  it('supports ui:textarea, ui:input-password, and ui:input-search uncontrolled/controlled output and onSearch', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const ta = flow.createBlock('ta');
    ta.setValue('#is', 'ui:textarea');
    ta.setValue('value', 'hello');
    ta.setValue('rows', 3);

    const pwd = flow.createBlock('pwd');
    pwd.setValue('#is', 'ui:input-password');
    pwd.setValue('value', 'secret');

    const search = flow.createBlock('search');
    search.setValue('#is', 'ui:input-search');
    search.setValue('#optional', ['onSearch']);
    search.setValue('value', 'ticlo');
    search.setValue('allowClear', true);

    const searchEvents: unknown[] = [];
    search.getProperty('onSearch').listen({
      onChange(val) {
        if (val instanceof UiEvent) {
          searchEvents.push({
            payload: val.data,
            output: search.getValue('value'),
          });
        }
      },
    });

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={ta} />
        <TicloComp block={pwd} />
        <TicloComp block={search} />
      </ComponentContext.Provider>
    );

    const taEl = findSelfOrDescendant(elementMap.getElements(ta)[0], 'textarea');
    expect(taEl.value).toBe('hello');
    await act(async () => {
      setNativeValue(taEl, 'updated');
    });
    expect(ta.getValue('value')).toBe('updated');

    const pwdInput = findSelfOrDescendant(elementMap.getElements(pwd)[0], 'input');
    expect(pwdInput.type).toBe('password');
    expect(pwdInput.value).toBe('secret');

    const searchWrap = elementMap.getElements(search)[0] as HTMLElement;
    const searchBtn = searchWrap.querySelector('button.ant-input-search-btn') as HTMLButtonElement;
    await act(async () => {
      searchBtn.click();
    });
    expect(searchEvents[0]).toMatchObject({payload: {value: 'ticlo', source: 'input'}});

    const clearBtn = searchWrap.querySelector('.ant-input-clear-icon') as HTMLElement;
    await act(async () => {
      clearBtn.click();
    });
    expect(search.getValue('value')).toBe('');
    expect(searchEvents[1]).toMatchObject({payload: {value: '', source: 'clear'}});
  });

  it('handles ui:checkbox, ui:checkbox-group, ui:radio-group, and ui:segmented', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const cb = flow.createBlock('cb');
    cb.setValue('#is', 'ui:checkbox');
    cb.setValue('checked', true);
    cb.setValue('#order', ['lbl']);
    const cbLabel = cb.createBlock('lbl');
    cbLabel.setValue('#is', 'react:span');
    cbLabel.setValue('content', 'Accept');

    const cbg = flow.createBlock('cbg');
    cbg.setValue('#is', 'ui:checkbox-group');
    cbg.setValue('options', 'a, b, c');
    cbg.setValue('value', ['a']);

    const rg = flow.createBlock('rg');
    rg.setValue('#is', 'ui:radio-group');
    rg.setValue('options', [
      {value: 1, label: 'One'},
      {value: 2, label: 'Two'},
    ]);
    rg.setValue('value', 1);

    const seg = flow.createBlock('seg');
    seg.setValue('#is', 'ui:segmented');
    seg.setValue('options', 'Day, Week, Month');
    seg.setValue('value', 'Day');

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={cb} />
        <TicloComp block={cbg} />
        <TicloComp block={rg} />
        <TicloComp block={seg} />
      </ComponentContext.Provider>
    );

    const cbEl = elementMap.getElements(cb)[0] as HTMLElement;
    expect(cbEl.textContent).toContain('Accept');
    const cbInput = cbEl.querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(cbInput.checked).toBe(true);
    await act(async () => {
      cbInput.click();
    });
    expect(cb.getValue('checked')).toBe(false);

    const cbgEl = elementMap.getElements(cbg)[0] as HTMLElement;
    const cbgInputs = cbgEl.querySelectorAll('input[type="checkbox"]') as NodeListOf<HTMLInputElement>;
    expect(cbgInputs).toHaveLength(3);
    expect(cbgInputs[0].checked).toBe(true);
    await act(async () => {
      cbgInputs[1].click();
    });
    expect(cbg.getValue('value')).toEqual(['a', 'b']);

    const rgEl = elementMap.getElements(rg)[0] as HTMLElement;
    const rgInputs = rgEl.querySelectorAll('input[type="radio"]') as NodeListOf<HTMLInputElement>;
    await act(async () => {
      rgInputs[1].click();
    });
    expect(rg.getValue('value')).toBe(2);

    const segEl = elementMap.getElements(seg)[0] as HTMLElement;
    const segItems = segEl.querySelectorAll('.ant-segmented-item');
    await act(async () => {
      (segItems[2] as HTMLElement).click();
    });
    expect(seg.getValue('value')).toBe('Month');
  });

  it('preserves stringMode precision and null clear on ui:input-number, and interacts with ui:slider & ui:rate', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const num = flow.createBlock('num');
    num.setValue('#is', 'ui:input-number');
    num.setValue('#optional', ['stringMode']);
    num.setValue('stringMode', true);
    num.setValue('value', '9007199254740993.123');

    const srcSlider = flow.createBlock('src');
    srcSlider.setValue('v', 40);
    const slider = flow.createBlock('slider');
    slider.setValue('#is', 'ui:slider');
    slider.setValue('min', 0);
    slider.setValue('max', 100);
    slider.setBinding('value', '##.src.v');

    const rate = flow.createBlock('rate');
    rate.setValue('#is', 'ui:rate');
    rate.setValue('value', 2);

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={num} />
        <TicloComp block={slider} />
        <TicloComp block={rate} />
      </ComponentContext.Provider>
    );

    const numInput = findSelfOrDescendant(elementMap.getElements(num)[0], 'input');
    expect(numInput.value).toBe('9007199254740993.123');
    await act(async () => {
      setNativeValue(numInput, '9007199254740993.456');
    });
    expect(num.getValue('value')).toBe('9007199254740993.456');

    await act(async () => {
      setNativeValue(numInput, '');
    });
    expect(num.getValue('value')).toBeNull();

    const sliderWrap = elementMap.getElements(slider)[0] as HTMLElement;
    expect(sliderWrap.querySelector('[role="slider"]')?.getAttribute('aria-valuenow')).toBe('40');

    const rateWrap = elementMap.getElements(rate)[0] as HTMLElement;
    const fourthStar = rateWrap.querySelectorAll('.ant-rate-star')[3]?.querySelector('[role="radio"]') as HTMLElement;
    await act(async () => {
      fourthStar.click();
    });
    expect(rate.getValue('value')).toBe(4);
  });

  it('renders ui:badge-box count 0, resolves ui:avatar file-path, builds ui:card slots, and handles ui:empty & ui:alert', async () => {
    class ResolvingStorage extends MemoryFlowStorage {
      resolveFilePath(path: string) {
        return `https://cdn.example.test/${path}`;
      }
    }

    const rootNode = new Root();
    await rootNode.setStorage(new ResolvingStorage());
    const flow = rootNode.addFlow('page', undefined, undefined, true);
    const elementMap = new ElementMap();

    const badgeHost = flow.createBlock('bdgHost');
    badgeHost.setValue('#is', 'ui:badge-box');
    badgeHost.setValue('#optional', ['showZero']);
    badgeHost.setValue('count', 0);
    badgeHost.setValue('showZero', true);
    badgeHost.setValue('#order', ['sp']);
    const innerSpan = badgeHost.createBlock('sp');
    innerSpan.setValue('#is', 'react:span');
    innerSpan.setValue('content', 'Inbox');

    const avatar = flow.createBlock('av');
    avatar.setValue('#is', 'ui:avatar');
    avatar.setValue('src', 'assets/user.png');
    avatar.setValue('alt', 'User Avatar');

    const card = flow.createBlock('crd');
    card.setValue('#is', 'ui:card');
    card.setValue('#optional', ['actions']);
    card.setValue('title', 'Profile');
    card.setValue('extra', 'More');
    card.setValue('#order', ['meta']);
    const actionsArr = card.createBindingBlock('actions');
    actionsArr.setValue('#is', 'react:create-array');
    const actionBtn = actionsArr.createBlock('0');
    actionBtn.setValue('#is', 'ui:button');
    actionBtn.setValue('content', 'Edit');
    const meta = card.createBlock('meta');
    meta.setValue('#is', 'ui:card-meta');
    meta.setValue('title', 'Alice');
    meta.setValue('description', 'Engineer');

    const empty = flow.createBlock('emp');
    empty.setValue('#is', 'ui:empty');
    empty.setValue('description', false);
    empty.setValue('image', 'simple');

    const alert = flow.createBlock('alrt');
    alert.setValue('#is', 'ui:alert');
    alert.setValue('#optional', ['onClose']);
    alert.setValue('title', 'Saved');
    alert.setValue('closable', true);
    let closedEvent = false;
    alert.getProperty('onClose').listen({
      onChange(val) {
        if (val instanceof UiEvent) closedEvent = true;
      },
    });

    const link = flow.createBlock('lnk');
    link.setValue('#is', 'ui:link');
    link.setValue('href', '#docs');
    link.setValue('#order', ['lt']);
    const linkText = link.createBlock('lt');
    linkText.setValue('#is', 'react:span');
    linkText.setValue('content', 'Docs');

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={badgeHost} />
        <TicloComp block={avatar} />
        <TicloComp block={card} />
        <TicloComp block={empty} />
        <TicloComp block={alert} />
        <TicloComp block={link} />
      </ComponentContext.Provider>
    );

    const badgeEl = elementMap.getElements(badgeHost)[0] as HTMLElement;
    expect(badgeEl.classList.contains('ant-badge')).toBe(true);
    expect(badgeEl.textContent).toContain('Inbox');
    expect(badgeEl.querySelector('.ant-badge-count')?.textContent).toContain('0');

    const avatarImg = (elementMap.getElements(avatar)[0] as HTMLElement).querySelector('img')!;
    expect(avatarImg.getAttribute('src')).toBe('https://cdn.example.test/assets/user.png');

    const cardEl = elementMap.getElements(card)[0] as HTMLElement;
    expect(cardEl.textContent).toContain('Profile');
    expect(cardEl.textContent).toContain('More');
    expect(cardEl.textContent).toContain('Edit');
    expect(cardEl.textContent).toContain('Alice');
    expect(cardEl.textContent).toContain('Engineer');

    const emptyEl = elementMap.getElements(empty)[0] as HTMLElement;
    expect(emptyEl.querySelector('.ant-empty-image svg')?.getAttribute('viewBox')).toBe('0 0 64 41');
    expect(emptyEl.querySelector('.ant-empty-description')).toBeNull();

    const alertEl = elementMap.getElements(alert)[0] as HTMLElement;
    const closeBtn = alertEl.querySelector('button.ant-alert-close-icon') as HTMLButtonElement;
    await act(async () => {
      closeBtn.click();
    });
    expect(closedEvent).toBe(true);

    const linkEl = elementMap.getElements(link)[0] as HTMLElement;
    expect(linkEl.getAttribute('href')).toBe('#docs');

    rootNode.destroy();
  });

  it('renders ui:title, ui:paragraph, ui:spin, ui:progress, ui:result, and ui:statistic', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const title = flow.createBlock('ttl');
    title.setValue('#is', 'ui:title');
    title.setValue('level', 3);
    title.setValue('#order', ['s']);
    const titleSpan = title.createBlock('s');
    titleSpan.setValue('#is', 'react:span');
    titleSpan.setValue('content', 'Dashboard');

    const paragraph = flow.createBlock('prg');
    paragraph.setValue('#is', 'ui:paragraph');
    paragraph.setValue('#order', ['s']);
    const pSpan = paragraph.createBlock('s');
    pSpan.setValue('#is', 'react:span');
    pSpan.setValue('content', 'Summary');

    const spin = flow.createBlock('spn');
    spin.setValue('#is', 'ui:spin');
    spin.setValue('spinning', true);
    spin.setValue('description', 'Loading...');

    const progress = flow.createBlock('pg');
    progress.setValue('#is', 'ui:progress');
    progress.setValue('percent', 75);

    const result = flow.createBlock('res');
    result.setValue('#is', 'ui:result');
    result.setValue('status', 'success');
    result.setValue('title', 'Done');

    const statistic = flow.createBlock('stat');
    statistic.setValue('#is', 'ui:statistic');
    statistic.setValue('title', 'Users');
    statistic.setValue('value', 1234);

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={title} />
        <TicloComp block={paragraph} />
        <TicloComp block={spin} />
        <TicloComp block={progress} />
        <TicloComp block={result} />
        <TicloComp block={statistic} />
      </ComponentContext.Provider>
    );

    expect((elementMap.getElements(title)[0] as HTMLElement).tagName).toBe('H3');
    expect((elementMap.getElements(paragraph)[0] as HTMLElement).textContent).toBe('Summary');
    expect((elementMap.getElements(spin)[0] as HTMLElement).textContent).toContain('Loading...');
    expect((elementMap.getElements(progress)[0] as HTMLElement).textContent).toContain('75%');
    expect((elementMap.getElements(result)[0] as HTMLElement).textContent).toContain('Done');
    expect((elementMap.getElements(statistic)[0] as HTMLElement).textContent).toContain('1,234');
  });
});
