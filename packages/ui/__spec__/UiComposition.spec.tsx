import React, {act} from 'react';
import {Block, Flow, getDefaultFuncData, getOutputDesc, globalFunctions, type DataMap} from '@ticlo/core';
import {ComponentContext, ElementMap, TicloComp} from '@ticlo/react';
import {creatReactRoot, type ReactRoot} from '../../react/functions/__spec__/render.ts';
import '../index.ts';

const structuralContainers = [
  'ui:avatar-group',
  'ui:badge',
  'ui:badge-ribbon',
  'ui:card',
  'ui:checkbox-group',
  'ui:radio-group',
  'ui:spin',
  'ui:skeleton',
  'ui:skeleton-node',
  'ui:empty',
  'ui:result',
];

const inlineContentControls = [
  'ui:button',
  'ui:tag',
  'ui:checkable-tag',
  'ui:avatar',
  'ui:checkbox',
  'ui:radio',
  'ui:text',
  'ui:title',
  'ui:paragraph',
  'ui:link',
];

const pureLeafControls = [
  'ui:input',
  'ui:textarea',
  'ui:input-password',
  'ui:input-search',
  'ui:input-otp',
  'ui:input-number',
  'ui:switch',
  'ui:select',
  'ui:segmented',
  'ui:slider',
  'ui:rate',
  'ui:alert',
  'ui:progress',
  'ui:statistic',
  'ui:statistic-timer',
  'ui:qrcode',
  'ui:pagination',
  'ui:icon',
  'ui:card-meta',
  'ui:skeleton-avatar',
  'ui:skeleton-button',
  'ui:skeleton-input',
  'ui:skeleton-image',
];

const standardOutputControls = [
  'ui:input',
  'ui:textarea',
  'ui:input-password',
  'ui:input-search',
  'ui:input-otp',
  'ui:input-number',
  'ui:switch',
  'ui:select',
  'ui:checkable-tag',
  'ui:tooltip',
  'ui:checkbox',
  'ui:checkbox-group',
  'ui:radio',
  'ui:radio-group',
  'ui:segmented',
  'ui:slider',
  'ui:rate',
  'ui:pagination',
];

function getDesc(id: string) {
  return globalFunctions.listen(id, null)?.getValue()?.desc;
}

describe('ui container composition and designer usability', () => {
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

  it('declares childrenTags, #order, content properties, and @d-seal conventions consistently across all ui components', () => {
    for (const id of structuralContainers) {
      const desc = getDesc(id);
      expect(desc, id).toBeDefined();
      expect(desc.childrenTags, id).toEqual(['react-comp']);
      expect(desc.configs, id).toContain('#order');
      expect((desc.init as DataMap | undefined)?.['@d-seal'], id).toBeUndefined();
    }

    for (const id of inlineContentControls) {
      const desc = getDesc(id);
      expect(desc, id).toBeDefined();
      expect(desc.childrenTags, id).toEqual(['react-comp']);
      expect(desc.configs, id).toContain('#order');
      expect(
        desc.properties?.some((prop) => 'name' in prop && prop.name === 'content'),
        `${id} content property`
      ).toBe(true);
      expect((desc.init as DataMap | undefined)?.content, `${id} init.content`).toBeDefined();
      expect((desc.init as DataMap | undefined)?.['@d-seal'], `${id} init.@d-seal`).toBe(true);
    }

    for (const id of pureLeafControls) {
      const desc = getDesc(id);
      expect(desc, id).toBeDefined();
      expect((desc.init as DataMap | undefined)?.['@d-seal'], `${id} leaf @d-seal`).toBeUndefined();
    }

    for (const id of standardOutputControls) {
      expect(getOutputDesc(getDesc(id))?.name, `${id} #output`).toBe('#output');
    }
  });

  it('renders non-zero bounding boxes for default instances and emptied container fallbacks', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const defaultIds = [
      'ui:avatar-group',
      'ui:checkbox-group',
      'ui:radio-group',
      'ui:badge',
      'ui:badge-ribbon',
      'ui:card',
      'ui:card-meta',
      'ui:text',
      'ui:title',
      'ui:paragraph',
      'ui:link',
      'ui:avatar',
      'ui:checkbox',
      'ui:radio',
    ];

    const flowData: DataMap = {};
    const names: string[] = [];
    defaultIds.forEach((id, index) => {
      const name = `def${index}`;
      names.push(name);
      flowData[name] = getDefaultFuncData(getDesc(id));
    });

    const emptyContainerIds = ['ui:badge-ribbon', 'ui:avatar-group', 'ui:checkbox-group', 'ui:radio-group'];
    emptyContainerIds.forEach((id, index) => {
      const name = `empty${index}`;
      names.push(name);
      flowData[name] = {'#is': id, '#order': []};
    });

    flow.load(flowData);
    const blocks = names.map((name) => flow.getValue(name) as Block);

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
      const el = elementMap.getElements(block)?.[0] as HTMLElement | undefined;
      expect(el, block._prop._name).toBeInstanceOf(Element);
      const rect = el.getBoundingClientRect();
      expect(rect.width, `${block._prop._name} width`).toBeGreaterThan(0);
      expect(rect.height, `${block._prop._name} height`).toBeGreaterThan(0);
    }
  });

  it('supports ui:avatar-group with default and dynamically appended ui:avatar children', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();
    flow.load({
      grp: getDefaultFuncData(getDesc('ui:avatar-group')),
    });
    const group = flow.getValue('grp') as Block;

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={group} />
      </ComponentContext.Provider>
    );

    const groupEl = elementMap.getElements(group)[0] as HTMLElement;
    expect(groupEl.querySelectorAll('.ant-avatar')).toHaveLength(2);
    expect(groupEl.textContent).toContain('A');
    expect(groupEl.textContent).toContain('B');

    const extra = group.createBlock('avatar3');
    extra.setValue('#is', 'ui:avatar');
    extra.setValue('content', 'C');
    extra.setValue('@d-seal', true);
    group.setValue('#order', ['avatar1', 'avatar2', 'avatar3']);
    await root.waitRender();

    expect(groupEl.querySelectorAll('.ant-avatar')).toHaveLength(3);
    expect(groupEl.textContent).toContain('C');
  });

  it('composes ui:badge and ui:badge-ribbon with wrapped children and routes style/class to wrapper root', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();
    flow.load({
      ribbon: {
        '#is': 'ui:badge-ribbon',
        'text': 'VIP',
        'class': 'custom-ribbon-root',
        'style': {marginTop: '12px'},
        '#order': ['badge'],
        'badge': {
          '#is': 'ui:badge',
          'count': 7,
          'style': {marginLeft: '8px'},
          '#order': ['card'],
          'card': {
            '#is': 'ui:card',
            'title': 'Account',
          },
        },
      },
    });
    const ribbon = flow.getValue('ribbon') as Block;
    const badge = ribbon.getValue('badge') as Block;

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={ribbon} />
      </ComponentContext.Provider>
    );

    const ribbonRoot = elementMap.getElements(ribbon)[0] as HTMLElement;
    expect(ribbonRoot.classList.contains('ant-ribbon-wrapper')).toBe(true);
    expect(ribbonRoot.classList.contains('custom-ribbon-root')).toBe(true);
    expect(ribbonRoot.style.marginTop).toBe('12px');
    const ribbonIndicator = ribbonRoot.querySelector('.ant-ribbon') as HTMLElement;
    expect(ribbonIndicator.classList.contains('custom-ribbon-root')).toBe(false);
    expect(ribbonIndicator.style.marginTop).toBe('');
    expect(ribbonRoot.textContent).toContain('VIP');
    expect(ribbonRoot.textContent).toContain('Account');

    const badgeRoot = elementMap.getElements(badge)[0] as HTMLElement;
    expect(badgeRoot.classList.contains('ant-badge')).toBe(true);
    expect(badgeRoot.style.marginLeft).toBe('8px');
    const badgeCount = badgeRoot.querySelector('.ant-badge-count') as HTMLElement;
    expect(badgeCount.style.marginLeft).toBe('');
    expect(badgeCount.textContent).toContain('7');
  });

  it('supports ui:checkbox-group with direct/nested ui:checkbox children and options shorthand', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();
    flow.load({
      src: {'#is': '', 'vals': ['alpha']},
      cbg: {
        '#is': 'ui:checkbox-group',
        '~value': '##.src.vals',
        '#order': ['cb1', 'box'],
        'cb1': {'#is': 'ui:checkbox', 'content': 'Alpha', 'value': 'alpha'},
        'box': {
          '#is': 'react:div',
          '#order': ['cb2'],
          'cb2': {'#is': 'ui:checkbox', 'content': 'Beta'},
        },
      },
      cbgOpt: {
        '#is': 'ui:checkbox-group',
        'options': 'one, two',
        'value': ['one'],
      },
    });
    const src = flow.getValue('src') as Block;
    const cbg = flow.getValue('cbg') as Block;
    const cbgOpt = flow.getValue('cbgOpt') as Block;

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={cbg} />
        <TicloComp block={cbgOpt} />
      </ComponentContext.Provider>
    );

    const cbgEl = elementMap.getElements(cbg)[0] as HTMLElement;
    const cbgInputs = cbgEl.querySelectorAll('input[type="checkbox"]') as NodeListOf<HTMLInputElement>;
    expect(cbgInputs).toHaveLength(2);
    expect(cbgInputs[0].checked).toBe(true);
    expect(cbgInputs[1].checked).toBe(false);

    // Block-name fallback (`cb2`) and nested layout container both participate in group toggling.
    await act(async () => {
      cbgInputs[1].click();
    });
    expect(cbg.getValue('#output')).toEqual(['alpha', 'cb2']);

    src.setValue('vals', ['cb2']);
    await root.waitRender();
    expect(cbgInputs[0].checked).toBe(false);
    expect(cbgInputs[1].checked).toBe(true);

    const optInputs = (elementMap.getElements(cbgOpt)[0] as HTMLElement).querySelectorAll(
      'input[type="checkbox"]'
    ) as NodeListOf<HTMLInputElement>;
    expect(optInputs).toHaveLength(2);
    expect(optInputs[0].checked).toBe(true);
  });

  it('supports standalone ui:radio and ui:radio-group with direct/nested ui:radio children, button mode, and options shorthand', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();
    flow.load({
      src: {'#is': '', 'choice': 'first'},
      single: {'#is': 'ui:radio', 'content': 'Single', 'checked': false},
      rg: {
        '#is': 'ui:radio-group',
        'optionType': 'button',
        '~value': '##.src.choice',
        '#order': ['r1', 'wrap'],
        'r1': {'#is': 'ui:radio', 'content': 'First', 'value': 'first'},
        'wrap': {
          '#is': 'react:div',
          '#order': ['r2'],
          'r2': {'#is': 'ui:radio', 'content': 'Second'},
        },
      },
      rgOpt: {
        '#is': 'ui:radio-group',
        'options': 'x, y',
        'value': 'x',
      },
    });
    const src = flow.getValue('src') as Block;
    const single = flow.getValue('single') as Block;
    const rg = flow.getValue('rg') as Block;
    const r1 = rg.getValue('r1') as Block;
    const rgOpt = flow.getValue('rgOpt') as Block;

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={single} />
        <TicloComp block={rg} />
        <TicloComp block={rgOpt} />
      </ComponentContext.Provider>
    );

    const singleEl = elementMap.getElements(single)[0] as HTMLElement;
    expect(singleEl.classList.contains('ant-radio-wrapper')).toBe(true);
    const singleInput = singleEl.querySelector('input[type="radio"]') as HTMLInputElement;
    expect(singleInput.checked).toBe(false);
    await act(async () => {
      singleInput.click();
    });
    expect(single.getValue('#output')).toBe(true);

    const r1El = elementMap.getElements(r1)[0] as HTMLElement;
    expect(r1El.classList.contains('ant-radio-button-wrapper')).toBe(true);

    const rgEl = elementMap.getElements(rg)[0] as HTMLElement;
    const rgInputs = rgEl.querySelectorAll('input[type="radio"]') as NodeListOf<HTMLInputElement>;
    expect(rgInputs).toHaveLength(2);
    expect(rgInputs[0].checked).toBe(true);
    expect(rgInputs[1].checked).toBe(false);

    // Block-name fallback (`r2`) and nested container participate in group selection.
    await act(async () => {
      rgInputs[1].click();
    });
    expect(rg.getValue('#output')).toBe('r2');

    src.setValue('choice', 'r2');
    await root.waitRender();
    expect(rgInputs[0].checked).toBe(false);
    expect(rgInputs[1].checked).toBe(true);

    const rgOptInputs = (elementMap.getElements(rgOpt)[0] as HTMLElement).querySelectorAll(
      'input[type="radio"]'
    ) as NodeListOf<HTMLInputElement>;
    expect(rgOptInputs).toHaveLength(2);
    expect(rgOptInputs[0].checked).toBe(true);
  });

  it('syncs unbound ui:checkbox checked value when toggled via UI click and re-edited externally', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();
    const cb = flow.createBlock('cb');
    cb.setValue('#is', 'ui:checkbox');
    cb.setValue('content', 'Agree');
    cb.setValue('checked', true);

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={cb} />
      </ComponentContext.Provider>
    );

    const cbEl = elementMap.getElements(cb)[0] as HTMLElement;
    const cbInput = cbEl.querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(cbInput.checked).toBe(true);
    expect(cb.getValue('#output')).toBe(true);

    await act(async () => {
      cbInput.click();
    });
    expect(cbInput.checked).toBe(false);
    expect(cb.getValue('#output')).toBe(false);

    cb.setValue('checked', false);
    await root.waitRender();
    expect(cbInput.checked).toBe(false);
    expect(cb.getValue('#output')).toBe(false);

    cb.setValue('checked', true);
    await root.waitRender();
    expect(cbInput.checked).toBe(true);
    expect(cb.getValue('#output')).toBe(true);
  });
});
