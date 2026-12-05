import React, {act} from 'react';
import {vi} from 'vitest';
import {Block, Flow, getDefaultFuncData, getOutputDesc, globalFunctions, Root, type DataMap} from '@ticlo/core';
import {ComponentContext, ElementMap, TicloComp} from '@ticlo/react';
import '../../react/style/index.css';
import {creatReactRoot, type ReactRoot} from '../../react/functions/__spec__/render.ts';
import {UiEvent, useUiComp} from '../index.ts';

const structuralContainers = [
  'ui:avatar-group',
  'ui:badge-box',
  'ui:card',
  'ui:checkbox-group',
  'ui:radio-group',
  'ui:ribbon-box',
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
      expect(desc.attributes, id).toEqual(['@d-lock', '@d-seal', '@d-hide']);
      expect((desc.init as DataMap | undefined)?.['@d-seal'], id).toBeUndefined();
    }

    for (const id of inlineContentControls) {
      const desc = getDesc(id);
      expect(desc, id).toBeDefined();
      expect(desc.childrenTags, id).toEqual(['react-comp']);
      expect(desc.configs, id).toContain('#order');
      expect(desc.attributes, id).toEqual(['@d-lock', '@d-seal', '@d-hide']);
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
      expect(desc.attributes, id).toEqual(['@d-lock', '@d-hide']);
      expect((desc.init as DataMap | undefined)?.['@d-seal'], `${id} leaf @d-seal`).toBeUndefined();
    }

    expect(getDesc('ui:table')?.attributes).toEqual(['@d-lock', '@d-hide']);
    expect(getDesc('ui:table-column')?.attributes).toBeUndefined();
    expect(getDesc('ui:tooltip')?.attributes).toBeUndefined();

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

  it('renders ui:badge-box and ui:ribbon-box as containers with root style/class, indicator props, nesting, and standalone mode', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();
    flow.load({
      bdgBox: {
        '#is': 'ui:badge-box',
        '#optional': ['props'],
        'count': 7,
        'class': 'custom-badge-root',
        'style': {
          position: 'absolute',
          left: '24px',
          top: '16px',
          width: '180px',
          height: '90px',
          marginTop: '6px',
        },
        'props': {
          className: 'custom-badge-legacy',
          classNames: {indicator: 'custom-badge-ind'},
          style: {letterSpacing: '2px'},
        },
        '#order': ['card'],
        'card': {
          '#is': 'ui:card',
          'title': 'Account',
          'style': {
            width: '100%',
            height: '100%',
            backgroundColor: 'rgb(250, 250, 250)',
            paddingLeft: '14px',
          },
        },
      },
      ribBox: {
        '#is': 'ui:ribbon-box',
        '#optional': ['props'],
        'text': 'VIP',
        'class': 'custom-ribbon-root',
        'style': {
          position: 'absolute',
          left: '220px',
          top: '16px',
          width: '160px',
          height: '80px',
        },
        'props': {
          className: 'custom-ribbon-ind',
          style: {fontWeight: 700},
        },
        '#order': ['card'],
        'card': {
          '#is': 'ui:card',
          'title': 'Plan',
          'style': {width: '100%', height: '100%', backgroundColor: 'rgb(245, 245, 245)'},
        },
      },
      standaloneBadge: {
        '#is': 'ui:badge-box',
        'status': 'processing',
        'text': 'Syncing',
        'count': null,
      },
      nestedRibbon: {
        '#is': 'ui:ribbon-box',
        'text': 'Pro',
        'style': {width: '150px', height: '70px'},
        '#order': ['innerBadge'],
        'innerBadge': {
          '#is': 'ui:badge-box',
          'count': 3,
          'style': {width: '100%', height: '100%'},
          '#order': ['innerCard'],
          'innerCard': {
            '#is': 'ui:card',
            'title': 'Nested',
            'style': {width: '100%', height: '100%', color: 'rgb(1, 2, 3)'},
          },
        },
      },
      abs: {
        '#is': 'react:absolute',
        '#order': ['absBdg', 'absRib'],
        'absBdg': {
          '#is': 'ui:badge-box',
          'count': 1,
          'style': {left: '15px', top: '20px'},
          '#order': ['btn'],
          'btn': {'#is': 'ui:button', 'content': 'AbsB'},
        },
        'absRib': {
          '#is': 'ui:ribbon-box',
          'text': 'Abs',
          'style': {left: '80px', top: '20px'},
          '#order': ['btn'],
          'btn': {'#is': 'ui:button', 'content': 'AbsR'},
        },
      },
    });

    const bdgBox = flow.getValue('bdgBox') as Block;
    const bdgChild = bdgBox.getValue('card') as Block;
    const ribBox = flow.getValue('ribBox') as Block;
    const ribChild = ribBox.getValue('card') as Block;
    const standaloneBadge = flow.getValue('standaloneBadge') as Block;
    const nestedRibbon = flow.getValue('nestedRibbon') as Block;
    const abs = flow.getValue('abs') as Block;
    const absBdg = abs.getValue('absBdg') as Block;
    const absRib = abs.getValue('absRib') as Block;

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <div style={{position: 'relative', width: '500px', height: '300px'}}>
          <TicloComp block={bdgBox} />
          <TicloComp block={ribBox} />
          <TicloComp block={standaloneBadge} />
          <TicloComp block={nestedRibbon} />
          <TicloComp block={abs} />
        </div>
      </ComponentContext.Provider>
    );

    const badgeRoot = elementMap.getElements(bdgBox)[0] as HTMLElement;
    expect(badgeRoot.classList.contains('ant-badge')).toBe(true);
    expect(badgeRoot.classList.contains('custom-badge-root')).toBe(true);
    expect(elementMap.getBlock(badgeRoot)).toBe(bdgBox);
    expect(badgeRoot.style.position).toBe('absolute');
    expect(badgeRoot.style.left).toBe('24px');
    expect(badgeRoot.style.top).toBe('16px');
    expect(badgeRoot.style.width).toBe('180px');
    expect(badgeRoot.style.height).toBe('90px');
    expect(badgeRoot.style.marginTop).toBe('6px');
    expect(badgeRoot.getBoundingClientRect().width).toBeCloseTo(180, 0);
    expect(badgeRoot.getBoundingClientRect().height).toBeCloseTo(90, 0);

    const innerBadgeCard = elementMap.getElements(bdgChild)[0] as HTMLElement;
    expect(innerBadgeCard.classList.contains('ant-card')).toBe(true);
    expect(elementMap.getBlock(innerBadgeCard)).toBe(bdgChild);
    expect(innerBadgeCard.style.backgroundColor).toBe('rgb(250, 250, 250)');
    expect(innerBadgeCard.style.paddingLeft).toBe('14px');

    const badgeCount = badgeRoot.querySelector('.ant-badge-count') as HTMLElement;
    expect(badgeCount.textContent).toContain('7');
    expect(badgeCount.classList.contains('custom-badge-ind')).toBe(true);
    expect(badgeCount.style.letterSpacing).toBe('2px');
    expect(badgeCount.style.marginTop).toBe('');

    const ribbonRoot = elementMap.getElements(ribBox)[0] as HTMLElement;
    expect(ribbonRoot.classList.contains('ant-ribbon-wrapper')).toBe(true);
    expect(ribbonRoot.classList.contains('custom-ribbon-root')).toBe(true);
    expect(elementMap.getBlock(ribbonRoot)).toBe(ribBox);
    expect(ribbonRoot.style.position).toBe('absolute');
    expect(ribbonRoot.style.left).toBe('220px');
    expect(ribbonRoot.style.width).toBe('160px');
    expect(ribbonRoot.style.height).toBe('80px');

    const innerRibbonCard = elementMap.getElements(ribChild)[0] as HTMLElement;
    expect(innerRibbonCard.classList.contains('ant-card')).toBe(true);
    expect(innerRibbonCard.style.backgroundColor).toBe('rgb(245, 245, 245)');

    const ribbonIndicator = ribbonRoot.querySelector('.ant-ribbon') as HTMLElement;
    expect(ribbonIndicator.classList.contains('custom-ribbon-ind')).toBe(true);
    expect(ribbonIndicator.style.fontWeight).toBe('700');
    expect(ribbonIndicator.style.width).toBe('');

    const standaloneEl = elementMap.getElements(standaloneBadge)[0] as HTMLElement;
    expect(standaloneEl.classList.contains('ant-badge-status')).toBe(true);
    expect(standaloneEl.querySelector('.ant-badge-status-processing')).toBeInstanceOf(HTMLElement);
    expect(standaloneEl.textContent).toContain('Syncing');

    const nestedRoot = elementMap.getElements(nestedRibbon)[0] as HTMLElement;
    expect(nestedRoot.classList.contains('ant-ribbon-wrapper')).toBe(true);
    expect(nestedRoot.style.width).toBe('150px');
    expect(nestedRoot.style.height).toBe('70px');
    const nestedBadge = nestedRoot.querySelector('.ant-badge') as HTMLElement;
    expect(nestedBadge.style.width).toBe('100%');
    expect(nestedBadge.style.height).toBe('100%');
    expect(nestedRoot.querySelector('.ant-badge-count')?.textContent).toContain('3');
    expect(nestedRoot.querySelector('.ant-ribbon')?.textContent).toContain('Pro');
    const nestedCard = nestedRoot.querySelector('.ant-card') as HTMLElement;
    expect(nestedCard.style.color).toBe('rgb(1, 2, 3)');

    const absBdgEl = elementMap.getElements(absBdg)[0] as HTMLElement;
    const absRibEl = elementMap.getElements(absRib)[0] as HTMLElement;
    expect(getComputedStyle(absBdgEl).position).toBe('absolute');
    expect(getComputedStyle(absRibEl).position).toBe('absolute');
    expect(absBdgEl.style.left).toBe('15px');
    expect(absRibEl.style.left).toBe('80px');
  });

  it('handles dynamic addon attach/detach/unmount, react:absolute, and ElementMap cleanup cleanly', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();
    flow.load({
      dynamicHost: {
        '#is': 'ui:button',
        'content': 'Toggle',
        'style': {width: '120px', color: 'rgb(10, 20, 30)'},
        '#-tip': {'#is': 'ui:tooltip', 'title': 'Dynamic Tip', 'trigger': 'click'},
      },
      abs: {
        '#is': 'react:absolute',
        '#order': ['btnTip'],
        'btnTip': {
          '#is': 'ui:button',
          'content': 'AbsTip',
          'style': {left: '15px', top: '20px'},
          '#addon': ['#-tip'],
          '#-tip': {'#is': 'ui:tooltip', 'title': 'Abs Tip', 'trigger': 'click'},
        },
      },
    });

    const dynamicHost = flow.getValue('dynamicHost') as Block;
    const abs = flow.getValue('abs') as Block;
    const btnTip = abs.getValue('btnTip') as Block;

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={dynamicHost} />
        <TicloComp block={abs} />
      </ComponentContext.Provider>
    );

    const initialBtnEl = elementMap.getElements(dynamicHost)[0] as HTMLElement;
    expect(initialBtnEl.tagName).toBe('BUTTON');
    expect(initialBtnEl.style.width).toBe('120px');

    dynamicHost.setValue('#addon', ['#-tip']);
    await root.waitRender();
    const attachedBtn = elementMap.getElements(dynamicHost)[0] as HTMLButtonElement;
    expect(elementMap.getElements(dynamicHost)).toHaveLength(1);
    expect(attachedBtn.tagName).toBe('BUTTON');
    expect(attachedBtn.style.width).toBe('120px');
    expect(attachedBtn.style.color).toBe('rgb(10, 20, 30)');

    await act(async () => {
      attachedBtn.click();
    });
    await vi.waitFor(() => expect(document.body.textContent).toContain('Dynamic Tip'));

    dynamicHost.setValue('#addon', undefined);
    await root.waitRender();
    const detachedBtnEl = elementMap.getElements(dynamicHost)[0] as HTMLElement;
    expect(detachedBtnEl.tagName).toBe('BUTTON');
    expect(detachedBtnEl.style.width).toBe('120px');

    const absBtnEl = elementMap.getElements(btnTip)[0] as HTMLElement;
    expect(getComputedStyle(absBtnEl).position).toBe('absolute');
    await act(async () => {
      absBtnEl.click();
    });
    await vi.waitFor(() => expect(document.body.textContent).toContain('Abs Tip'));

    await act(async () => {
      root.remove();
    });
    expect(elementMap.getElements(dynamicHost)).toHaveLength(0);
    expect(elementMap.getElements(btnTip)).toHaveLength(0);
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

  it('supports ui:tooltip addons alone, stacked with each other, on ui:badge-box, and with ui:popover', async () => {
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
        '#optional': ['onClick'],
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
      tipOnBadgeBox: {
        '#is': 'ui:badge-box',
        'count': 4,
        'style': {position: 'absolute', left: '12px', top: '80px', width: '140px', height: '40px'},
        '#addon': ['#-tip'],
        '#-tip': {'#is': 'ui:tooltip', 'title': 'Badge Box Tip', 'trigger': 'click'},
        '#order': ['btn'],
        'btn': {'#is': 'ui:button', 'content': 'BoxBtn', 'style': {width: '100%', height: '100%'}},
      },
      tipWithPopover: {
        '#is': 'ui:button',
        'content': 'TipAndPop',
        'style': {position: 'absolute', left: '170px', top: '80px', width: '150px', height: '42px'},
        '#addon': ['#-tip', '#-pop'],
        '#-tip': {
          '#is': 'ui:tooltip',
          'title': 'Hover Around Popover',
          'trigger': 'hover',
          'props': {mouseEnterDelay: 0, mouseLeaveDelay: 0},
        },
        '#-pop': {'#is': 'ui:popover', 'title': 'Pop Title', 'content': 'Pop Body', 'trigger': 'click'},
      },
    });

    const abs = flow.getValue('abs') as Block;
    const singleTip = abs.getValue('singleTip') as Block;
    const singleTipAddon = singleTip.getValue('#-tip') as Block;
    const multiTip = flow.getValue('multiTip') as Block;
    const tipHover = multiTip.getValue('#-tipHover') as Block;
    const tipClick = multiTip.getValue('#-tipClick') as Block;
    const tipOnBadgeBox = flow.getValue('tipOnBadgeBox') as Block;
    const tipWithPopover = flow.getValue('tipWithPopover') as Block;

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <div style={{position: 'relative', width: '700px', height: '300px'}}>
          <TicloComp block={abs} />
          <TicloComp block={multiTip} />
          <TicloComp block={tipOnBadgeBox} />
          <TicloComp block={tipWithPopover} />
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

    // 3a. ui:tooltip on ui:badge-box
    const badgeOuter = elementMap.getElements(tipOnBadgeBox)[0] as HTMLElement;
    expect(badgeOuter.classList.contains('ant-badge')).toBe(true);
    expect(badgeOuter.style.left).toBe('12px');
    expect(badgeOuter.style.width).toBe('140px');
    await act(async () => {
      badgeOuter.click();
    });
    await vi.waitFor(() => expect(document.body.textContent).toContain('Badge Box Tip'));

    // 3b. Stacked ui:tooltip + ui:popover
    const popBtn = elementMap.getElements(tipWithPopover)[0] as HTMLButtonElement;
    expect(popBtn.tagName).toBe('BUTTON');
    expect(elementMap.getBlock(popBtn)).toBe(tipWithPopover);
    expect(popBtn.style.left).toBe('170px');
    expect(popBtn.style.width).toBe('150px');
    await act(async () => {
      popBtn.click();
    });
    await vi.waitFor(() => expect(document.body.textContent).toContain('Pop Body'));
    expect((tipWithPopover.getValue('#-pop') as Block).getValue('open')).toBe(true);
    await act(async () => {
      popBtn.dispatchEvent(new MouseEvent('mouseover', {bubbles: true}));
    });
    await vi.waitFor(() => expect(document.body.textContent).toContain('Hover Around Popover'));
  });

  it('supports ui:tooltip and ui:popover on @ticlo/react elements via #addon and ignores non-UI core addons', async () => {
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
        '#addon': ['#-log', '#-pop'],
        '#-log': {'#is': 'log', 'message': 'hi'},
        '#-pop': {'#is': 'ui:popover', 'title': 'Div Pop', 'content': 'Div Pop Body', 'trigger': 'click'},
      },
      reactBtn: {
        '#is': 'react:button',
        'content': 'PlainBtn',
        'style': {width: '130px', height: '40px'},
        '#addon': ['#-tip'],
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

    const divEl = elementMap.getElements(reactDiv)[0] as HTMLElement;
    expect(divEl.tagName).toBe('DIV');
    expect(divEl.style.left).toBe('16px');
    expect(divEl.style.width).toBe('140px');
    expect(divEl.style.backgroundColor).toBe('rgb(240, 240, 240)');
    await act(async () => {
      divEl.click();
    });
    await vi.waitFor(() => expect(document.body.textContent).toContain('Div Pop Body'));

    const btnEl = elementMap.getElements(reactBtn)[0] as HTMLButtonElement;
    expect(btnEl.tagName).toBe('BUTTON');
    expect(btnEl.style.width).toBe('130px');
    await act(async () => {
      btnEl.click();
    });
    await vi.waitFor(() => expect(document.body.textContent).toContain('React Btn Tip'));

    const logOnlyEl = elementMap.getElements(logOnly)[0] as HTMLElement;
    expect(logOnlyEl.textContent).toBe('LogOnly');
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
        '#optional': ['onChange'],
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
        '#optional': ['onChange'],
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

  it('applies ui:tooltip and ui:theme addons attached to custom worker components', async () => {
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
          '#addon': ['#-tip'],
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
          '#addon': ['#-theme', '#-pop'],
          '#-theme': {'#is': 'ui:theme', 'componentSize': 'small'},
          '#-pop': {'#is': 'ui:popover', 'title': 'Worker Pop', 'content': 'Worker Pop Body', 'trigger': 'click'},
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

    const btnEl = elementMap.getElements(btnWorker)[0] as HTMLButtonElement;
    expect(btnEl.tagName).toBe('BUTTON');
    expect(elementMap.getBlock(btnEl)).toBe(btnWorker);
    expect(btnEl.style.position).toBe('absolute');
    expect(btnEl.style.left).toBe('30px');
    expect(btnEl.style.top).toBe('20px');
    expect(btnEl.style.width).toBe('140px');
    expect(btnEl.style.height).toBe('44px');
    expect(btnEl.style.backgroundColor).toBe('rgb(20, 40, 60)');

    await act(async () => {
      btnEl.dispatchEvent(new MouseEvent('mouseover', {bubbles: true}));
    });
    await vi.waitFor(() => expect(document.body.textContent).toContain('Worker Tip'));

    const divEl = elementMap.getElements(divWorker)[0] as HTMLElement;
    expect(divEl.tagName).toBe('DIV');
    expect(elementMap.getBlock(divEl)).toBe(divWorker);
    expect(divEl.style.position).toBe('absolute');
    expect(divEl.style.left).toBe('200px');
    expect(divEl.style.width).toBe('160px');
    expect(divEl.style.height).toBe('60px');
    expect(divEl.style.color).toBe('rgb(15, 25, 35)');

    await act(async () => {
      divEl.click();
    });
    await vi.waitFor(() => expect(document.body.textContent).toContain('Worker Pop Body'));

    flow.destroy();
  });
});
