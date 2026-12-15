import React, {act} from 'react';
import {vi} from 'vitest';
import {Flow, globalFunctions} from '@ticlo/core';
import {ComponentContext, ElementMap, metaKey, revealChild, TicloComp} from '@ticlo/react';
import '../../react/style/index.css';
import {creatReactRoot, type ReactRoot} from '../../react/functions/__spec__/render.ts';
import {UiEvent} from '../index.ts';

function makeCtx(elementMap: ElementMap) {
  return {
    designMode: false,
    elementMap,
    select: () => false,
    addSelection: () => false,
  };
}

describe('ui navigation components (breadcrumb, steps, tabs)', () => {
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

  it('registers ui:breadcrumb, ui:steps, and ui:tabs with expected container vs leaf metadata', () => {
    for (const id of ['ui:breadcrumb', 'ui:steps']) {
      const desc = globalFunctions.getDesc(id);
      const factory = globalFunctions.listen(id, null)?.getValue();
      expect(desc?.tags, id).toContain('react-comp');
      expect(desc?.childrenTags, id).toBeUndefined();
      expect(desc?.properties.some((prop) => prop.name === 'selectedIndex')).toBe(true);
      expect(factory?.getMeta(metaKey), id).toBeTruthy();
    }

    const stepsDesc = globalFunctions.getDesc('ui:steps');
    expect(stepsDesc?.optional?.selectedKey).toMatchObject({type: 'string', readonly: true});

    const tabsDesc = globalFunctions.getDesc('ui:tabs');
    const tabsFactory = globalFunctions.listen('ui:tabs', null)?.getValue();
    expect(tabsDesc?.tags).toContain('react-comp');
    expect(tabsDesc?.childrenTags).toContain('react-comp');
    expect(tabsDesc?.properties.some((prop) => prop.name === 'selectedIndex')).toBe(true);
    expect(tabsDesc?.properties.some((prop) => prop.name === 'items')).toBe(false);
    expect(tabsDesc?.optional?.activeKey).toMatchObject({type: 'string', readonly: true});
    expect(tabsFactory?.getMeta(metaKey)).toBeTruthy();

    const menuDesc = globalFunctions.getDesc('ui:menu');
    const menuFactory = globalFunctions.listen('ui:menu', null)?.getValue();
    expect(menuDesc?.tags).toContain('react-comp');
    expect(menuDesc?.childrenTags).toBeUndefined();
    expect(menuDesc?.properties.map((prop) => prop.name)).toEqual(
      expect.arrayContaining([
        'items',
        'mode',
        'theme',
        'selectedKeys',
        'openKeys',
        'inlineCollapsed',
        'selectable',
        'multiple',
      ])
    );
    expect(menuDesc?.optional?.selectedKey).toBeTruthy();
    expect(menuDesc?.optional?.clickedKey).toBeTruthy();
    expect(menuFactory?.getMeta(metaKey)).toBeTruthy();
  });

  it('ui:breadcrumb tracks selectedIndex without mutating items, handles separators, dropdown menus, addons, and ViewDeck', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const col = flow.createBlock('col');
    col.setValue('#is', 'react:vertical');
    col.setValue('#order', ['crumb', 'deck']);

    const crumb = col.createBlock('crumb');
    crumb.setValue('#is', 'ui:breadcrumb');
    crumb.setValue('#optional', ['selectedKey', 'onItemClick', 'onMenuClick']);
    crumb.setValue('separator', '>');
    crumb.setValue('selectedIndex', 2);
    const originalItems = [
      {key: 'home', title: 'Home'},
      {type: 'separator', separator: '::'},
      {
        key: 'section',
        title: 'Section',
        dropdownProps: {trigger: ['click']},
        menu: {
          items: [
            {key: 'opt1', label: 'Option One'},
            {key: 'opt2', label: 'Option Two'},
          ],
        },
      },
      {key: 'detail', title: 'Detail'},
    ];
    crumb.setValue('items', originalItems);

    const tip = crumb.createBlock('#-tip');
    tip.setValue('#is', 'ui:tooltip');
    tip.setValue('title', 'Nav Trail');
    crumb.setValue('#addon', ['#-tip']);

    const deck = col.createBlock('deck');
    deck.setValue('#is', 'react:view-deck');
    deck.setBinding('selectedIndex', '##.crumb.selectedIndex');
    deck.setValue('#order', ['p0', 'p1', 'p2']);
    for (const [name, text] of [
      ['p0', 'Home View'],
      ['p1', 'Section View'],
      ['p2', 'Detail View'],
    ] as const) {
      const pane = deck.createBlock(name);
      pane.setValue('#is', 'react:div');
      pane.setValue('content', text);
    }

    flow.applyChange();
    await root.waitRender(
      <ComponentContext.Provider value={makeCtx(elementMap)}>
        <TicloComp block={col} />
      </ComponentContext.Provider>
    );

    const navEl = root.div.querySelector('nav.ant-breadcrumb');
    expect(navEl).toBeTruthy();
    expect(elementMap.getElements(crumb)).toEqual([navEl!]);
    expect(crumb.getValue('selectedKey')).toBe('detail');
    expect(root.div.textContent).toContain('Detail View');

    await act(async () => {
      crumb.setValue('selectedIndex', 1);
      flow.applyChange();
    });
    expect(crumb.getValue('selectedKey')).toBe('section');
    await act(async () => {
      crumb.setValue('selectedIndex', 2);
      flow.applyChange();
    });
    expect(crumb.getValue('selectedKey')).toBe('detail');

    const links = root.div.querySelectorAll<HTMLElement>('.ant-breadcrumb-link');
    expect(links).toHaveLength(3);

    // Click first crumb -> selectedIndex = 0, selectedKey = 'home', ViewDeck switches to Home View, items stays intact.
    await act(async () => {
      links[0].click();
    });
    flow.applyChange();
    expect(crumb.getValue('selectedIndex')).toBe(0);
    expect(crumb.getValue('selectedKey')).toBe('home');
    expect(crumb.getValue('onItemClick')).toBeInstanceOf(UiEvent);
    expect((crumb.getValue('onItemClick') as UiEvent).data).toMatchObject({
      index: 0,
      selectedIndex: 0,
      key: 'home',
      title: 'Home',
    });
    expect(crumb.getValue('items')).toHaveLength(4);
    expect(root.div.textContent).toContain('Home View');
    expect(root.div.textContent).not.toContain('Detail View');

    // Click crumb after explicit separator -> selectedIndex = 1 (not shifted by separator object)
    await act(async () => {
      links[1].click();
    });
    flow.applyChange();
    expect(crumb.getValue('selectedIndex')).toBe(1);
    expect(crumb.getValue('selectedKey')).toBe('section');
    expect(root.div.textContent).toContain('Section View');

    // Open dropdown menu on Section crumb and click Option Two
    const overlayTrigger = links[1].closest('.ant-dropdown-trigger') as HTMLElement | null;
    expect(overlayTrigger).toBeTruthy();
    await act(async () => {
      overlayTrigger!.click();
    });
    await vi.waitFor(() => {
      const menuItem = [...document.body.querySelectorAll<HTMLElement>('.ant-dropdown-menu-item')].find((el) =>
        el.textContent?.includes('Option Two')
      );
      expect(menuItem).toBeTruthy();
    });
    const menuItem = [...document.body.querySelectorAll<HTMLElement>('.ant-dropdown-menu-item')].find((el) =>
      el.textContent?.includes('Option Two')
    )!;
    await act(async () => {
      menuItem.click();
    });
    flow.applyChange();
    expect((crumb.getValue('onMenuClick') as UiEvent).data).toMatchObject({
      key: 'opt2',
      parentIndex: 1,
      parentKey: 'section',
    });
  });

  it('ui:steps switches ViewDeck when clickable, maps description to content, respects disabled & clickable=false', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const col = flow.createBlock('col');
    col.setValue('#is', 'react:vertical');
    col.setValue('#order', ['steps', 'deck']);

    const steps = col.createBlock('steps');
    steps.setValue('#is', 'ui:steps');
    steps.setValue('#optional', ['selectedKey', 'onChange']);
    steps.setValue('selectedIndex', 0);
    steps.setValue('clickable', true);
    steps.setValue('items', [
      {key: 's1', title: 'Account', content: 'Account details'},
      {key: 's2', title: 'Preferences', description: 'Legacy fallback content'},
      {key: 's3', title: 'Locked', content: 'Disabled step', disabled: true},
    ]);

    const deck = col.createBlock('deck');
    deck.setValue('#is', 'react:view-deck');
    deck.setBinding('selectedIndex', '##.steps.selectedIndex');
    deck.setValue('#order', ['d1', 'd2', 'd3']);
    for (const [name, text] of [
      ['d1', 'Pane Account'],
      ['d2', 'Pane Preferences'],
      ['d3', 'Pane Locked'],
    ] as const) {
      const pane = deck.createBlock(name);
      pane.setValue('#is', 'react:div');
      pane.setValue('content', text);
    }

    flow.applyChange();
    await root.waitRender(
      <ComponentContext.Provider value={makeCtx(elementMap)}>
        <TicloComp block={col} />
      </ComponentContext.Provider>
    );

    const stepsEls = elementMap.getElements(steps);
    expect(stepsEls).toHaveLength(1);
    expect(stepsEls[0].querySelector('.ant-steps')).toBeTruthy();
    expect(steps.getValue('selectedKey')).toBe('s1');
    expect(root.div.textContent).toContain('Legacy fallback content');
    expect(root.div.textContent).toContain('Pane Account');

    const stepContainers = root.div.querySelectorAll<HTMLElement>('.ant-steps-item-wrapper');
    expect(stepContainers).toHaveLength(3);

    // Click step 2 -> updates selectedIndex, selectedKey & switches ViewDeck
    await act(async () => {
      stepContainers[1].click();
    });
    flow.applyChange();
    expect(steps.getValue('selectedIndex')).toBe(1);
    expect(steps.getValue('selectedKey')).toBe('s2');
    expect((steps.getValue('onChange') as UiEvent).data).toEqual({selectedIndex: 1, key: 's2'});
    expect(root.div.textContent).toContain('Pane Preferences');

    // Programmatic selectedIndex updates selectedKey
    await act(async () => {
      steps.setValue('selectedIndex', 0);
      flow.applyChange();
    });
    expect(steps.getValue('selectedKey')).toBe('s1');
    await act(async () => {
      steps.setValue('selectedIndex', 1);
      flow.applyChange();
    });
    expect(steps.getValue('selectedKey')).toBe('s2');

    // Disabled step 3 cannot be clicked
    await act(async () => {
      stepContainers[2].click();
    });
    flow.applyChange();
    expect(steps.getValue('selectedIndex')).toBe(1);

    // Setting clickable = false prevents clicking step 1
    await act(async () => {
      steps.setValue('clickable', false);
      flow.applyChange();
    });
    await act(async () => {
      stepContainers[0].click();
    });
    flow.applyChange();
    expect(steps.getValue('selectedIndex')).toBe(1);
  });

  it('ui:tabs renders #order children with #label or name fallback, syncs selectedIndex/activeKey/ViewDeck, editable onEdit, destroyOnHidden, and revealChild', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const col = flow.createBlock('col');
    col.setValue('#is', 'react:vertical');
    col.setValue('#order', ['tabs', 'deck']);

    const tabs = col.createBlock('tabs');
    tabs.setValue('#is', 'ui:tabs');
    tabs.setValue('#optional', ['activeKey', 'tabBarExtraRight', 'onChange', 'onEdit']);
    tabs.setValue('type', 'editable-card');
    tabs.setValue('selectedIndex', 0);
    const extraTag = tabs.createBlock('extraTag');
    extraTag.setValue('#is', 'ui:tag');
    extraTag.setValue('content', 'Extra Badge');
    tabs.setValue('tabBarExtraRight', extraTag);

    tabs.setValue('#order', ['first', 'second', 'extraPanel']);
    const pFirst = tabs.createBlock('first');
    pFirst.setValue('#is', 'react:div');
    pFirst.setValue('#label', 'First Tab');
    pFirst.setValue('content', 'First Panel Body');
    const pSecond = tabs.createBlock('second');
    pSecond.setValue('#is', 'react:div');
    pSecond.setValue('#label', 'Second Tab');
    pSecond.setValue('content', 'Second Panel Body');
    const pExtra = tabs.createBlock('extraPanel');
    pExtra.setValue('#is', 'react:div');
    pExtra.setValue('content', 'Extra Panel Body');
    pExtra.setValue('customProp', 'keep-me');

    const tip = tabs.createBlock('#-tip');
    tip.setValue('#is', 'ui:tooltip');
    tip.setValue('title', 'Tabs Tip');
    tabs.setValue('#addon', ['#-tip']);

    const deck = col.createBlock('deck');
    deck.setValue('#is', 'react:view-deck');
    deck.setBinding('selectedIndex', '##.tabs.selectedIndex');
    deck.setValue('#order', ['v0', 'v1', 'v2']);
    for (const [name, text] of [
      ['v0', 'Deck 0'],
      ['v1', 'Deck 1'],
      ['v2', 'Deck 2'],
    ] as const) {
      const d = deck.createBlock(name);
      d.setValue('#is', 'react:div');
      d.setValue('content', text);
    }

    flow.applyChange();
    await root.waitRender(
      <ComponentContext.Provider value={makeCtx(elementMap)}>
        <TicloComp block={col} />
      </ComponentContext.Provider>
    );

    const tabsEl = root.div.querySelector('.ant-tabs');
    expect(tabsEl).toBeTruthy();
    expect(elementMap.getElements(tabs)).toEqual([tabsEl!]);
    expect(root.div.textContent).toContain('Extra Badge');
    expect(root.div.textContent).toContain('First Panel Body');
    expect(root.div.textContent).toContain('Deck 0');
    expect(tabs.getValue('activeKey')).toBe('first');

    // Click Second Tab -> selectedIndex becomes 1, activeKey becomes 'second', ViewDeck switches to Deck 1
    const tabButtons = root.div.querySelectorAll<HTMLElement>('.ant-tabs-tab');
    expect(tabButtons).toHaveLength(3);
    expect(tabButtons[0].querySelector('.ant-tabs-tab-btn')?.textContent).toBe('First Tab');
    expect(tabButtons[1].querySelector('.ant-tabs-tab-btn')?.textContent).toBe('Second Tab');
    expect(tabButtons[2].querySelector('.ant-tabs-tab-btn')?.textContent).toBe('extraPanel');

    // Updating a child's #label updates the tab label reactively.
    await act(async () => {
      pExtra.setValue('#label', 'Renamed Extra');
      flow.applyChange();
    });
    expect(tabButtons[2].querySelector('.ant-tabs-tab-btn')?.textContent).toBe('Renamed Extra');

    await act(async () => {
      tabButtons[1].querySelector<HTMLElement>('.ant-tabs-tab-btn')!.click();
    });
    flow.applyChange();
    expect(tabs.getValue('selectedIndex')).toBe(1);
    expect(tabs.getValue('activeKey')).toBe('second');
    expect((tabs.getValue('onChange') as UiEvent).data).toEqual({selectedIndex: 1, activeKey: 'second'});
    expect(root.div.textContent).toContain('Second Panel Body');
    expect(root.div.textContent).toContain('Deck 1');

    // editable-card add & remove events
    const addBtn = root.div.querySelector<HTMLButtonElement>('.ant-tabs-nav-add');
    expect(addBtn).toBeTruthy();
    await act(async () => {
      addBtn!.click();
    });
    flow.applyChange();
    expect((tabs.getValue('onEdit') as UiEvent).data).toEqual({action: 'add'});

    const removeBtn = tabButtons[1].querySelector<HTMLButtonElement>('.ant-tabs-tab-remove');
    expect(removeBtn).toBeTruthy();
    await act(async () => {
      removeBtn!.click();
    });
    flow.applyChange();
    expect((tabs.getValue('onEdit') as UiEvent).data).toEqual({action: 'remove', key: 'second'});

    // destroyOnHidden unmounts inactive DOM pane without destroying the Block
    await act(async () => {
      tabs.setValue('destroyOnHidden', true);
      flow.applyChange();
    });
    expect(pExtra._destroyed).toBe(false);
    expect(pExtra.getValue('customProp')).toBe('keep-me');
    expect(root.div.textContent).not.toContain('Extra Panel Body');

    // revealChild(tabs, pExtra) activates index 2 and mirrors activeKey
    await act(async () => {
      revealChild(tabs, pExtra);
    });
    flow.applyChange();
    expect(tabs.getValue('selectedIndex')).toBe(2);
    expect(tabs.getValue('activeKey')).toBe('extraPanel');
    expect(root.div.textContent).toContain('Extra Panel Body');
    expect(root.div.textContent).toContain('Deck 2');

    // Bound string selectedIndex drives active tab, mirrors readonly activeKey, and resolves numeric string names
    await act(async () => {
      col.setValue('targetKey', 'first');
      tabs.setBinding('selectedIndex', '##.targetKey');
      flow.applyChange();
      await new Promise((resolve) => setTimeout(resolve));
    });
    expect(tabs.getValue('selectedIndex')).toBe('first');
    expect(tabs.getValue('activeKey')).toBe('first');
    expect(root.div.textContent).toContain('First Panel Body');

    // Clicking another tab while selectedIndex is bound does not overwrite bound selectedIndex or activeKey
    await act(async () => {
      tabButtons[1].querySelector<HTMLElement>('.ant-tabs-tab-btn')!.click();
    });
    flow.applyChange();
    expect(tabs.getValue('selectedIndex')).toBe('first');
    expect(tabs.getValue('activeKey')).toBe('first');

    // Numeric child name '1' matches by name rather than index 1
    const pNumeric = tabs.createBlock('1');
    pNumeric.setValue('#is', 'react:div');
    pNumeric.setValue('#label', 'Numeric Tab');
    pNumeric.setValue('content', 'Numeric Panel Body');
    await act(async () => {
      tabs.setValue('#order', ['first', 'second', 'extraPanel', '1']);
      col.setValue('targetKey', '1');
      flow.applyChange();
      await new Promise((resolve) => setTimeout(resolve));
    });
    expect(tabs.getValue('activeKey')).toBe('1');
    expect(root.div.textContent).toContain('Numeric Panel Body');
  });

  it('ui:menu handles single/multi/non-selectable items, openKeys, inlineCollapsed warning guard, addons, ElementMap, and ViewDeck', async () => {
    const warnSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const flow = new Flow();
      const elementMap = new ElementMap();

      const col = flow.createBlock('col');
      col.setValue('#is', 'react:vertical');
      col.setValue('#order', ['menu', 'deck', 'multiMenu', 'actionMenu']);

      const menu = col.createBlock('menu');
      menu.setValue('#is', 'ui:menu');
      menu.setValue('#optional', ['selectedKey', 'clickedKey', 'onClick', 'onSelect', 'onOpenChange']);
      menu.setValue('mode', 'inline');
      // Setting inlineCollapsed on a horizontal menu later must not trigger Antd dev warnings.
      menu.setValue('inlineCollapsed', false);
      menu.setValue('selectedKeys', ['home']);
      menu.setValue('openKeys', ['sub']);
      menu.setValue('items', [
        {key: 'home', label: 'Home'},
        {type: 'divider'},
        {
          key: 'sub',
          label: 'Workspace',
          children: [
            {key: 'projects', label: 'Projects'},
            {key: 'locked', label: 'Locked', disabled: true},
          ],
        },
        {
          key: 'grp',
          type: 'group',
          label: 'Admin',
          children: [{key: 'settings', label: 'Settings'}],
        },
      ]);

      const tip = menu.createBlock('#-tip');
      tip.setValue('#is', 'ui:tooltip');
      tip.setValue('title', 'Menu Hint');
      menu.setValue('#addon', ['#-tip']);

      const idxBlock = col.createBlock('idx');
      idxBlock.setValue('#is', 'array:index-of');
      idxBlock.setValue('input', ['home', 'projects', 'settings']);
      idxBlock.setBinding('search', '##.menu.selectedKey');

      const deck = col.createBlock('deck');
      deck.setValue('#is', 'react:view-deck');
      deck.setBinding('selectedIndex', '##.idx.#output');
      deck.setValue('#order', ['p0', 'p1', 'p2']);
      for (const [name, text] of [
        ['p0', 'Deck Home'],
        ['p1', 'Deck Projects'],
        ['p2', 'Deck Settings'],
      ] as const) {
        const d = deck.createBlock(name);
        d.setValue('#is', 'react:div');
        d.setValue('content', text);
      }

      const multiMenu = col.createBlock('multiMenu');
      multiMenu.setValue('#is', 'ui:menu');
      multiMenu.setValue('#optional', ['onSelect', 'onDeselect']);
      multiMenu.setValue('multiple', true);
      multiMenu.setValue('selectedKeys', ['a']);
      multiMenu.setValue('items', [
        {key: 'a', label: 'Alpha'},
        {key: 'b', label: 'Beta'},
      ]);

      const actionMenu = col.createBlock('actionMenu');
      actionMenu.setValue('#is', 'ui:menu');
      actionMenu.setValue('#optional', ['clickedKey', 'onClick']);
      actionMenu.setValue('selectable', false);
      actionMenu.setValue('selectedKeys', ['pinned']);
      actionMenu.setValue('items', [
        {key: 'pinned', label: 'Pinned'},
        {key: 'run', label: 'Run Task'},
      ]);

      flow.applyChange();
      await root.waitRender(
        <ComponentContext.Provider value={makeCtx(elementMap)}>
          <TicloComp block={col} />
        </ComponentContext.Provider>
      );

      const menuListEl = elementMap.getElements(menu)[0] as HTMLElement;
      expect(menuListEl).toBeInstanceOf(HTMLUListElement);
      expect(menuListEl.classList.contains('ant-menu')).toBe(true);
      expect(menu.getValue('selectedKey')).toBe('home');
      expect(root.div.textContent).toContain('Deck Home');

      // Click Projects -> updates selectedKeys, selectedKey, clickedKey, emits events, switches ViewDeck
      const projectsItem = [...menuListEl.querySelectorAll<HTMLElement>('.ant-menu-item')].find((el) =>
        el.textContent?.includes('Projects')
      )!;
      await act(async () => {
        projectsItem.click();
      });
      flow.applyChange();
      expect(menu.getValue('selectedKeys')).toEqual(['projects']);
      expect(menu.getValue('selectedKey')).toBe('projects');
      expect(menu.getValue('clickedKey')).toBe('projects');
      expect((menu.getValue('onClick') as UiEvent).data).toMatchObject({key: 'projects', keyPath: ['projects', 'sub']});
      expect((menu.getValue('onSelect') as UiEvent).data).toMatchObject({
        key: 'projects',
        selectedKeys: ['projects'],
      });
      expect(root.div.textContent).toContain('Deck Projects');

      // Toggle submenu collapse updates openKeys & emits onOpenChange
      const subTitle = menuListEl.querySelector<HTMLElement>('.ant-menu-submenu-title')!;
      await act(async () => {
        subTitle.click();
      });
      flow.applyChange();
      expect(menu.getValue('openKeys')).toEqual([]);
      expect((menu.getValue('onOpenChange') as UiEvent).data).toEqual({openKeys: []});

      // Switch to horizontal with inlineCollapsed=true guarded cleanly (no Antd inlineCollapsed warning)
      await act(async () => {
        menu.setValue('inlineCollapsed', true);
        menu.setValue('mode', 'horizontal');
        flow.applyChange();
      });
      const inlineCollapsedWarnings = warnSpy.mock.calls
        .map((args) => args.map(String).join(' '))
        .filter((msg) => msg.includes('inlineCollapsed'));
      expect(inlineCollapsedWarnings).toHaveLength(0);

      // Multi-select menu adds Beta then deselects Alpha
      const multiEl = elementMap.getElements(multiMenu)[0] as HTMLElement;
      const alphaItem = [...multiEl.querySelectorAll<HTMLElement>('.ant-menu-item')].find((el) =>
        el.textContent?.includes('Alpha')
      )!;
      const betaItem = [...multiEl.querySelectorAll<HTMLElement>('.ant-menu-item')].find((el) =>
        el.textContent?.includes('Beta')
      )!;
      await act(async () => {
        betaItem.click();
      });
      flow.applyChange();
      expect(multiMenu.getValue('selectedKeys')).toEqual(['a', 'b']);

      await act(async () => {
        alphaItem.click();
      });
      flow.applyChange();
      expect(multiMenu.getValue('selectedKeys')).toEqual(['b']);
      expect((multiMenu.getValue('onDeselect') as UiEvent).data).toMatchObject({
        key: 'a',
        selectedKeys: ['b'],
      });

      // Non-selectable command menu updates clickedKey without overwriting selectedKeys
      const actionEl = elementMap.getElements(actionMenu)[0] as HTMLElement;
      const runItem = [...actionEl.querySelectorAll<HTMLElement>('.ant-menu-item')].find((el) =>
        el.textContent?.includes('Run Task')
      )!;
      await act(async () => {
        runItem.click();
      });
      flow.applyChange();
      expect(actionMenu.getValue('clickedKey')).toBe('run');
      expect(actionMenu.getValue('selectedKeys')).toEqual(['pinned']);
    } finally {
      warnSpy.mockRestore();
    }
  });
});
