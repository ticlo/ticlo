import React, {act} from 'react';
import {vi} from 'vitest';
import {Block, Flow, getDefaultFuncData, getOutputDesc, globalFunctions, Root, type DataMap} from '@ticlo/core';
import {ComponentContext, ElementMap, TicloComp} from '@ticlo/react';
import '../../react/style/index.css';
import {creatReactRoot, type ReactRoot} from '../../react/functions/__spec__/render.ts';
import {UiEvent, useUiComp} from '../index.ts';

const structuralContainers = [
  'ui:avatar-group',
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

const formControls = [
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

    for (const id of formControls) {
      expect(getOutputDesc(getDesc(id)), id).toBeNull();
    }
  });

  it('renders non-zero bounding boxes for default instances and emptied container fallbacks', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const defaultIds = [
      'ui:avatar-group',
      'ui:checkbox-group',
      'ui:radio-group',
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

    const emptyContainerIds = ['ui:avatar-group', 'ui:checkbox-group', 'ui:radio-group'];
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

  it('hoists host layout styles and ElementMap ref to outermost ui:badge and ui:ribbon addons', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();
    flow.load({
      bdgCard: {
        '#is': 'ui:card',
        'title': 'Account',
        'style': {
          position: 'absolute',
          left: '24px',
          top: '16px',
          width: '180px',
          height: '90px',
          marginTop: '6px',
          flex: 1,
          backgroundColor: 'rgb(250, 250, 250)',
          paddingLeft: '14px',
        },
        '#addon': ['#-bdg'],
        '#-bdg': {
          '#is': 'ui:badge',
          'count': 7,
          'class': 'custom-badge-class',
          'style': {letterSpacing: '2px'},
        },
      },
      ribCard: {
        '#is': 'ui:card',
        'title': 'Plan',
        'style': {
          position: 'absolute',
          left: '220px',
          top: '16px',
          width: '160px',
          height: '80px',
          backgroundColor: 'rgb(245, 245, 245)',
        },
        '#addon': ['#-rib'],
        '#-rib': {
          '#is': 'ui:ribbon',
          'text': 'VIP',
          'class': 'custom-ribbon-ind',
          'style': {fontWeight: 700},
        },
      },
    });

    const bdgCard = flow.getValue('bdgCard') as Block;
    const bdg = bdgCard.getValue('#-bdg') as Block;
    const ribCard = flow.getValue('ribCard') as Block;
    const rib = ribCard.getValue('#-rib') as Block;

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <div style={{position: 'relative', width: '500px', height: '300px'}}>
          <TicloComp block={bdgCard} />
          <TicloComp block={ribCard} />
        </div>
      </ComponentContext.Provider>
    );

    const badgeRoot = elementMap.getElements(bdgCard)[0] as HTMLElement;
    expect(badgeRoot.classList.contains('ant-badge')).toBe(true);
    expect(elementMap.getBlock(badgeRoot)).toBe(bdgCard);
    expect(elementMap.getElements(bdg)).toBeUndefined();
    expect(badgeRoot.style.position).toBe('absolute');
    expect(badgeRoot.style.left).toBe('24px');
    expect(badgeRoot.style.top).toBe('16px');
    expect(badgeRoot.style.width).toBe('180px');
    expect(badgeRoot.style.height).toBe('90px');
    expect(badgeRoot.style.marginTop).toBe('6px');
    expect(badgeRoot.getBoundingClientRect().width).toBeCloseTo(180, 0);
    expect(badgeRoot.getBoundingClientRect().height).toBeCloseTo(90, 0);

    const innerBadgeCard = badgeRoot.querySelector('.ant-card') as HTMLElement;
    expect(innerBadgeCard.style.position).toBe('');
    expect(innerBadgeCard.style.left).toBe('');
    expect(innerBadgeCard.style.width).toBe('100%');
    expect(innerBadgeCard.style.height).toBe('100%');
    expect(innerBadgeCard.style.backgroundColor).toBe('rgb(250, 250, 250)');
    expect(innerBadgeCard.style.paddingLeft).toBe('14px');

    const badgeCount = badgeRoot.querySelector('.ant-badge-count') as HTMLElement;
    expect(badgeCount.textContent).toContain('7');
    expect(badgeCount.style.letterSpacing).toBe('2px');
    expect(badgeCount.style.marginTop).toBe('');

    const ribbonRoot = elementMap.getElements(ribCard)[0] as HTMLElement;
    expect(ribbonRoot.classList.contains('ant-ribbon-wrapper')).toBe(true);
    expect(elementMap.getBlock(ribbonRoot)).toBe(ribCard);
    expect(elementMap.getElements(rib)).toBeUndefined();
    expect(ribbonRoot.style.position).toBe('absolute');
    expect(ribbonRoot.style.left).toBe('220px');
    expect(ribbonRoot.style.width).toBe('160px');
    expect(ribbonRoot.style.height).toBe('80px');

    const innerRibbonCard = ribbonRoot.querySelector('.ant-card') as HTMLElement;
    expect(innerRibbonCard.style.width).toBe('100%');
    expect(innerRibbonCard.style.height).toBe('100%');
    expect(innerRibbonCard.style.backgroundColor).toBe('rgb(245, 245, 245)');

    const ribbonIndicator = ribbonRoot.querySelector('.ant-ribbon') as HTMLElement;
    expect(ribbonIndicator.classList.contains('custom-ribbon-ind')).toBe(true);
    expect(ribbonIndicator.style.fontWeight).toBe('700');
    expect(ribbonIndicator.style.width).toBe('');
  });

  it('handles stacked wrapper/tooltip addons, dynamic attach/detach/unmount, react:absolute, and no-addon fast path', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();
    flow.load({
      stacked: {
        '#is': 'ui:card',
        'title': 'Stacked',
        'style': {
          position: 'absolute',
          left: '10px',
          top: '10px',
          width: '150px',
          height: '70px',
          color: 'rgb(1, 2, 3)',
        },
        '#addon': ['#-bdg', '#-rib'],
        '#-bdg': {'#is': 'ui:badge', 'count': 3},
        '#-rib': {'#is': 'ui:ribbon', 'text': 'Pro'},
      },
      withTip: {
        '#is': 'ui:button',
        'content': 'Click',
        '#addon': ['#-bdg', '#-tip'],
        '#-bdg': {'#is': 'ui:badge', 'count': 2},
        '#-tip': {'#is': 'ui:tooltip', 'title': 'Stack Tip', 'trigger': 'click'},
      },
      dynamicHost: {
        '#is': 'ui:button',
        'content': 'Toggle',
        'style': {width: '120px', color: 'rgb(10, 20, 30)'},
        '#-bdg': {'#is': 'ui:badge', 'count': 9},
      },
      abs: {
        '#is': 'react:absolute',
        '#order': ['btnBdg', 'btnRib'],
        'btnBdg': {
          '#is': 'ui:button',
          'content': 'AbsB',
          'style': {left: '15px', top: '20px'},
          '#addon': ['#-bdg'],
          '#-bdg': {'#is': 'ui:badge', 'count': 1},
        },
        'btnRib': {
          '#is': 'ui:button',
          'content': 'AbsR',
          'style': {left: '80px', top: '20px'},
          '#addon': ['#-rib'],
          '#-rib': {'#is': 'ui:ribbon', 'text': 'Abs'},
        },
      },
    });

    const stacked = flow.getValue('stacked') as Block;
    const withTip = flow.getValue('withTip') as Block;
    const dynamicHost = flow.getValue('dynamicHost') as Block;
    const abs = flow.getValue('abs') as Block;
    const btnBdg = abs.getValue('btnBdg') as Block;
    const btnRib = abs.getValue('btnRib') as Block;

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={stacked} />
        <TicloComp block={withTip} />
        <TicloComp block={dynamicHost} />
        <TicloComp block={abs} />
      </ComponentContext.Provider>
    );

    // 1. Stacked [bdg, rib]: outer .ant-ribbon-wrapper gets outerStyle + ElementMap, inner .ant-badge gets 100% fill.
    const stackedOuter = elementMap.getElements(stacked)[0] as HTMLElement;
    expect(stackedOuter.classList.contains('ant-ribbon-wrapper')).toBe(true);
    expect(stackedOuter.style.width).toBe('150px');
    expect(stackedOuter.style.height).toBe('70px');
    const stackedBadge = stackedOuter.querySelector('.ant-badge') as HTMLElement;
    expect(stackedBadge.style.width).toBe('100%');
    expect(stackedBadge.style.height).toBe('100%');
    const stackedCard = stackedOuter.querySelector('.ant-card') as HTMLElement;
    expect(stackedCard.style.width).toBe('100%');
    expect(stackedCard.style.height).toBe('100%');
    expect(stackedCard.style.color).toBe('rgb(1, 2, 3)');

    // 2. Stacked [bdg, tip]: Tooltip opens cleanly and ElementMap maps withTip -> .ant-badge.
    const tipBadgeEl = elementMap.getElements(withTip)[0] as HTMLElement;
    expect(tipBadgeEl.classList.contains('ant-badge')).toBe(true);
    expect(elementMap.getBlock(tipBadgeEl)).toBe(withTip);
    const tipBtnEl = tipBadgeEl.querySelector('button') as HTMLButtonElement;
    await act(async () => {
      tipBtnEl.click();
    });
    await vi.waitFor(() => expect(document.body.textContent).toContain('Stack Tip'));

    // 3. Dynamic addon attach -> detach -> unmount moves ElementMap cleanly with zero leaks.
    const initialBtnEl = elementMap.getElements(dynamicHost)[0] as HTMLElement;
    expect(initialBtnEl.tagName).toBe('BUTTON');
    expect(initialBtnEl.style.width).toBe('120px');

    dynamicHost.setValue('#addon', ['#-bdg']);
    await root.waitRender();
    expect(elementMap.getBlock(initialBtnEl)).toBeUndefined();
    const attachedBadge = elementMap.getElements(dynamicHost)[0] as HTMLElement;
    expect(elementMap.getElements(dynamicHost)).toHaveLength(1);
    expect(attachedBadge.classList.contains('ant-badge')).toBe(true);
    expect(attachedBadge.style.width).toBe('120px');
    const wrappedBtnEl = attachedBadge.querySelector('button') as HTMLButtonElement;
    expect(wrappedBtnEl.style.width).toBe('100%');
    expect(wrappedBtnEl.style.color).toBe('rgb(10, 20, 30)');

    dynamicHost.setValue('#addon', undefined);
    await root.waitRender();
    expect(elementMap.getBlock(attachedBadge)).toBeUndefined();
    const detachedBtnEl = elementMap.getElements(dynamicHost)[0] as HTMLElement;
    expect(detachedBtnEl.tagName).toBe('BUTTON');
    expect(detachedBtnEl.style.width).toBe('120px');

    // 4. Inside react:absolute, computed position is absolute on wrapper elements.
    const absBdgEl = elementMap.getElements(btnBdg)[0] as HTMLElement;
    const absRibEl = elementMap.getElements(btnRib)[0] as HTMLElement;
    expect(absBdgEl.classList.contains('ant-badge')).toBe(true);
    expect(absRibEl.classList.contains('ant-ribbon-wrapper')).toBe(true);
    expect(getComputedStyle(absBdgEl).position).toBe('absolute');
    expect(getComputedStyle(absRibEl).position).toBe('absolute');

    await act(async () => {
      root.remove();
    });
    expect(elementMap.getElements(dynamicHost)).toHaveLength(0);
    expect(elementMap.getElements(stacked)).toHaveLength(0);
  });

  it('keeps zero-overhead style reference and stable wrap callback when no addons are present', async () => {
    const flow = new Flow();
    const host = flow.createBlock('plain');
    host.setValue('#is', 'ui:button');
    const styleObj = {paddingLeft: '9px', width: '100px'};
    host.setValue('style', styleObj);

    const observed: Array<{style: unknown; wrap: unknown}> = [];
    function Probe({block}: {block: Block}) {
      const {style, wrap, ref} = useUiComp<HTMLDivElement>(block, {noChildren: true});
      observed.push({style, wrap});
      return wrap(<div ref={ref}>plain</div>);
    }

    await root.waitRender(<TicloComp block={host} />);
    await root.waitRender(<Probe block={host} />);
    expect(observed[0].style).toBe(styleObj);

    host.setValue('class', 're-render-trigger');
    await root.waitRender();
    expect(observed.length).toBeGreaterThanOrEqual(2);
    expect(observed[1].style).toBe(styleObj);
    expect(observed[1].wrap).toBe(observed[0].wrap);
  });

  it('supports non-wrapper ui:tooltip addons alone, stacked with each other, and combined with wrapper addons in any order', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();
    flow.load({
      abs: {
        '#is': 'react:absolute',
        'style': {width: '600px', height: '300px'},
        '#order': ['singleTip'],
        'singleTip': {
          '#is': 'ui:button',
          'content': 'SingleTip',
          'style': {left: '28px', top: '22px', width: '132px', height: '38px'},
          '#addon': ['#-tip'],
          '#-tip': {'#is': 'ui:tooltip', 'title': 'Single Tip Text', 'trigger': 'click'},
        },
      },
      multiTip: {
        '#is': 'ui:button',
        'content': 'MultiTip',
        '#addon': ['#-tipHover', '#-tipClick'],
        '#-tipHover': {
          '#is': 'ui:tooltip',
          'title': 'Hover Tip Text',
          'trigger': 'hover',
          'props': {mouseEnterDelay: 0, mouseLeaveDelay: 0},
        },
        '#-tipClick': {
          '#is': 'ui:tooltip',
          'title': 'Click Tip Text',
          'trigger': 'click',
        },
      },
      tipInBadge: {
        '#is': 'ui:button',
        'content': 'TipInBadge',
        'style': {position: 'absolute', left: '12px', top: '80px', width: '140px', height: '40px'},
        '#addon': ['#-tip', '#-bdg'],
        '#-tip': {'#is': 'ui:tooltip', 'title': 'Tip Inside Badge', 'trigger': 'click'},
        '#-bdg': {'#is': 'ui:badge', 'count': 4},
      },
      tipInRibbon: {
        '#is': 'ui:button',
        'content': 'TipInRibbon',
        'style': {position: 'absolute', left: '170px', top: '80px', width: '160px', height: '72px'},
        '#addon': ['#-tip', '#-rib'],
        '#-tip': {'#is': 'ui:tooltip', 'title': 'Tip Inside Ribbon', 'trigger': 'click'},
        '#-rib': {'#is': 'ui:ribbon', 'text': 'New'},
      },
      ribbonInTip: {
        '#is': 'ui:button',
        'content': 'RibbonInTip',
        'style': {position: 'absolute', left: '350px', top: '80px', width: '150px', height: '42px'},
        '#addon': ['#-rib', '#-tip'],
        '#-rib': {'#is': 'ui:ribbon', 'text': 'Hot'},
        '#-tip': {'#is': 'ui:tooltip', 'title': 'Tooltip Around Ribbon', 'trigger': 'click'},
      },
    });

    const abs = flow.getValue('abs') as Block;
    const singleTip = abs.getValue('singleTip') as Block;
    const singleTipAddon = singleTip.getValue('#-tip') as Block;
    const multiTip = flow.getValue('multiTip') as Block;
    const tipHover = multiTip.getValue('#-tipHover') as Block;
    const tipClick = multiTip.getValue('#-tipClick') as Block;
    const tipInBadge = flow.getValue('tipInBadge') as Block;
    const tipInRibbon = flow.getValue('tipInRibbon') as Block;
    const ribbonInTip = flow.getValue('ribbonInTip') as Block;

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <div style={{position: 'relative', width: '700px', height: '300px'}}>
          <TicloComp block={abs} />
          <TicloComp block={multiTip} />
          <TicloComp block={tipInBadge} />
          <TicloComp block={tipInRibbon} />
          <TicloComp block={ribbonInTip} />
        </div>
      </ComponentContext.Provider>
    );

    // 1. Single ui:tooltip creates no wrapper DOM element and leaves host positioning/sizing intact.
    const singleBtn = elementMap.getElements(singleTip)[0] as HTMLButtonElement;
    expect(singleBtn.tagName).toBe('BUTTON');
    expect(elementMap.getBlock(singleBtn)).toBe(singleTip);
    expect(elementMap.getElements(singleTipAddon)).toBeUndefined();
    expect(singleBtn.style.left).toBe('28px');
    expect(singleBtn.style.top).toBe('22px');
    expect(singleBtn.style.width).toBe('132px');
    expect(singleBtn.style.height).toBe('38px');
    expect(getComputedStyle(singleBtn).position).toBe('absolute');

    await act(async () => {
      singleBtn.click();
    });
    await vi.waitFor(() => expect(document.body.textContent).toContain('Single Tip Text'));
    expect(singleTipAddon.getValue('open')).toBe(true);

    // 2. Stacked non-wrapper addons preserve ElementMap and chain click + hover triggers alongside host onClick.
    const multiBtn = elementMap.getElements(multiTip)[0] as HTMLButtonElement;
    expect(multiBtn.tagName).toBe('BUTTON');
    expect(elementMap.getBlock(multiBtn)).toBe(multiTip);

    await act(async () => {
      multiBtn.click();
    });
    await vi.waitFor(() => expect(document.body.textContent).toContain('Click Tip Text'));
    expect(tipClick.getValue('open')).toBe(true);
    expect(multiTip.getValue('onClick')).toBeInstanceOf(UiEvent);

    await act(async () => {
      multiBtn.dispatchEvent(new MouseEvent('mouseover', {bubbles: true}));
    });
    await vi.waitFor(() => expect(document.body.textContent).toContain('Hover Tip Text'));
    expect(tipHover.getValue('open')).toBe(true);

    // 3a. addons: ['tip', 'bdg'] (Badge outside Tooltip)
    const badgeOuter = elementMap.getElements(tipInBadge)[0] as HTMLElement;
    expect(badgeOuter.classList.contains('ant-badge')).toBe(true);
    expect(badgeOuter.style.left).toBe('12px');
    expect(badgeOuter.style.width).toBe('140px');
    await act(async () => {
      (badgeOuter.querySelector('button') as HTMLButtonElement).click();
    });
    await vi.waitFor(() => expect(document.body.textContent).toContain('Tip Inside Badge'));
    expect(tipInBadge.getValue('onClick')).toBeInstanceOf(UiEvent);

    // 3b. addons: ['tip', 'rib'] (Ribbon outside Tooltip)
    const ribbonOuter = elementMap.getElements(tipInRibbon)[0] as HTMLElement;
    expect(ribbonOuter.classList.contains('ant-ribbon-wrapper')).toBe(true);
    expect(ribbonOuter.style.left).toBe('170px');
    expect(ribbonOuter.style.width).toBe('160px');
    const ribbonInnerBtn = ribbonOuter.querySelector('button') as HTMLButtonElement;
    await act(async () => {
      ribbonInnerBtn.click();
    });
    await vi.waitFor(() => expect(document.body.textContent).toContain('Tip Inside Ribbon'));
    expect(tipInRibbon.getValue('onClick')).toBeInstanceOf(UiEvent);

    // 3c. addons: ['rib', 'tip'] (Tooltip outside Ribbon)
    const ribTipOuter = elementMap.getElements(ribbonInTip)[0] as HTMLElement;
    expect(ribTipOuter.classList.contains('ant-ribbon-wrapper')).toBe(true);
    expect(elementMap.getBlock(ribTipOuter)).toBe(ribbonInTip);
    expect(ribTipOuter.style.left).toBe('350px');
    expect(ribTipOuter.style.width).toBe('150px');
    const ribTipBtn = ribTipOuter.querySelector('button') as HTMLButtonElement;
    await act(async () => {
      ribTipBtn.click();
    });
    await vi.waitFor(() => expect(document.body.textContent).toContain('Tooltip Around Ribbon'));
    expect((ribbonInTip.getValue('#-tip') as Block).getValue('open')).toBe(true);
    expect(ribbonInTip.getValue('onClick')).toBeInstanceOf(UiEvent);
  });

  it('supports ui:badge, ui:ribbon, and ui:tooltip on @ticlo/react elements via #addon and ignores non-UI core addons', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();
    flow.load({
      reactDiv: {
        '#is': 'react:div',
        'content': 'PlainDiv',
        'style': {
          position: 'absolute',
          left: '16px',
          top: '12px',
          width: '140px',
          height: '50px',
          backgroundColor: 'rgb(240, 240, 240)',
        },
        '#addon': ['#-log', '#-badge'],
        '#-log': {'#is': 'log', 'message': 'hi'},
        '#-badge': {'#is': 'ui:badge', 'count': 6},
      },
      reactBtn: {
        '#is': 'react:button',
        'content': 'PlainBtn',
        'style': {width: '130px', height: '40px'},
        '#addon': ['#-ribbon', '#-tip'],
        '#-ribbon': {'#is': 'ui:ribbon', 'text': 'Tag'},
        '#-tip': {'#is': 'ui:tooltip', 'title': 'React Btn Tip', 'trigger': 'click'},
      },
      logOnly: {
        '#is': 'react:div',
        'content': 'LogOnly',
        'style': {position: 'absolute', left: '10px', width: '90px'},
        '#addon': ['#-log'],
        '#-log': {'#is': 'log', 'message': 'only'},
      },
    });

    const reactDiv = flow.getValue('reactDiv') as Block;
    const reactBtn = flow.getValue('reactBtn') as Block;
    const logOnly = flow.getValue('logOnly') as Block;

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <div style={{position: 'relative', width: '500px', height: '300px'}}>
          <TicloComp block={reactDiv} />
          <TicloComp block={reactBtn} />
          <TicloComp block={logOnly} />
        </div>
      </ComponentContext.Provider>
    );

    const divBadge = elementMap.getElements(reactDiv)[0] as HTMLElement;
    expect(divBadge.classList.contains('ant-badge')).toBe(true);
    expect(divBadge.style.left).toBe('16px');
    expect(divBadge.style.width).toBe('140px');
    expect(divBadge.querySelector('.ant-badge-count')?.textContent).toContain('6');
    const innerDiv = Array.from(divBadge.children).find((el) => el.textContent === 'PlainDiv') as HTMLElement;
    expect(innerDiv.style.width).toBe('100%');
    expect(innerDiv.style.backgroundColor).toBe('rgb(240, 240, 240)');

    const btnRibbon = elementMap.getElements(reactBtn)[0] as HTMLElement;
    expect(btnRibbon.classList.contains('ant-ribbon-wrapper')).toBe(true);
    expect(btnRibbon.style.width).toBe('130px');
    const innerBtn = btnRibbon.querySelector('button') as HTMLButtonElement;
    await act(async () => {
      innerBtn.click();
    });
    await vi.waitFor(() => expect(document.body.textContent).toContain('React Btn Tip'));

    const logOnlyEl = elementMap.getElements(logOnly)[0] as HTMLElement;
    expect(logOnlyEl.textContent).toBe('LogOnly');
    expect(logOnlyEl.classList.contains('ant-badge')).toBe(false);
    expect(logOnlyEl.style.width).toBe('90px');
    expect(logOnlyEl.style.position).toBe('absolute');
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
    expect(cbg.getValue('value')).toEqual(['alpha']);
    expect((cbg.getValue('onChange') as UiEvent).data.value).toEqual(['alpha', 'cb2']);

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
    expect(single.getValue('checked')).toBe(true);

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
    expect(rg.getValue('value')).toBe('first');
    expect((rg.getValue('onChange') as UiEvent).data.value).toBe('r2');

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
    expect(cb.getValue('checked')).toBe(true);

    await act(async () => {
      cbInput.click();
    });
    expect(cbInput.checked).toBe(false);
    expect(cb.getValue('checked')).toBe(false);

    cb.setValue('checked', false);
    await root.waitRender();
    expect(cbInput.checked).toBe(false);
    expect(cb.getValue('checked')).toBe(false);

    cb.setValue('checked', true);
    await root.waitRender();
    expect(cbInput.checked).toBe(true);
    expect(cb.getValue('checked')).toBe(true);
  });

  it('applies ui:badge, ui:tooltip, and ui:ribbon addons attached to custom worker components', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const makeStyledWorker = (main: DataMap, extra: DataMap): DataMap => ({
      '#is': 'worker',
      '#use': {
        '#is': {
          '#is': '',
          '#inputs': {
            '#is': '',
            '#custom': [
              {name: '#order', type: 'array'},
              {name: 'style', type: 'object'},
            ],
          },
          '#main': main,
          '#outputs': {
            '#is': '',
            '~#return': '##.#main',
          },
        },
      },
      ...extra,
    });

    flow.load({
      btnWorker: makeStyledWorker(
        {'#is': 'ui:button', 'content': 'WorkerBtn', '~style': '##.#inputs.style'},
        {
          'style': {
            position: 'absolute',
            left: '30px',
            top: '20px',
            width: '140px',
            height: '44px',
            backgroundColor: 'rgb(20, 40, 60)',
          },
          '#addon': ['#-bdg', '#-tip'],
          '#-bdg': {'#is': 'ui:badge', 'count': 8},
          '#-tip': {'#is': 'ui:tooltip', 'title': 'Worker Tip'},
        }
      ),
      divWorker: makeStyledWorker(
        {'#is': 'react:div', 'content': 'WorkerDiv', '~style': '##.#inputs.style'},
        {
          'style': {
            position: 'absolute',
            left: '200px',
            top: '20px',
            width: '160px',
            height: '60px',
            color: 'rgb(15, 25, 35)',
          },
          '#addon': ['#-rib'],
          '#-rib': {'#is': 'ui:ribbon', 'text': 'New'},
        }
      ),
    });
    Root.run();

    const btnWorker = flow.getValue('btnWorker') as Block;
    const divWorker = flow.getValue('divWorker') as Block;

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <div style={{position: 'relative', width: '420px', height: '160px'}}>
          <TicloComp block={btnWorker} />
          <TicloComp block={divWorker} />
        </div>
      </ComponentContext.Provider>
    );

    const badgeRoot = elementMap.getElements(btnWorker)[0] as HTMLElement;
    expect(badgeRoot.classList.contains('ant-badge')).toBe(true);
    expect(elementMap.getBlock(badgeRoot)).toBe(btnWorker);
    expect(badgeRoot.style.position).toBe('absolute');
    expect(badgeRoot.style.left).toBe('30px');
    expect(badgeRoot.style.top).toBe('20px');
    expect(badgeRoot.style.width).toBe('140px');
    expect(badgeRoot.style.height).toBe('44px');
    expect(badgeRoot.querySelector('.ant-badge-count')?.textContent).toContain('8');

    const innerBtn = badgeRoot.querySelector('button') as HTMLButtonElement;
    expect(innerBtn.style.position).toBe('');
    expect(innerBtn.style.width).toBe('100%');
    expect(innerBtn.style.height).toBe('100%');
    expect(innerBtn.style.backgroundColor).toBe('rgb(20, 40, 60)');

    await act(async () => {
      badgeRoot.dispatchEvent(new MouseEvent('mouseover', {bubbles: true}));
    });
    await vi.waitFor(() => expect(document.body.textContent).toContain('Worker Tip'));

    const ribbonRoot = elementMap.getElements(divWorker)[0] as HTMLElement;
    expect(ribbonRoot.classList.contains('ant-ribbon-wrapper')).toBe(true);
    expect(elementMap.getBlock(ribbonRoot)).toBe(divWorker);
    expect(ribbonRoot.style.position).toBe('absolute');
    expect(ribbonRoot.style.left).toBe('200px');
    expect(ribbonRoot.style.width).toBe('160px');
    expect(ribbonRoot.style.height).toBe('60px');
    expect(ribbonRoot.querySelector('.ant-ribbon')?.textContent).toContain('New');

    const innerDiv = ribbonRoot.firstElementChild as HTMLElement;
    expect(innerDiv.style.position).toBe('');
    expect(innerDiv.style.width).toBe('100%');
    expect(innerDiv.style.height).toBe('100%');
    expect(innerDiv.style.color).toBe('rgb(15, 25, 35)');

    flow.destroy();
  });
});
