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

describe('ui display panels (collapse)', () => {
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

  it('registers ui:collapse as a react-comp container without items property', () => {
    const desc = globalFunctions.getDesc('ui:collapse');
    const factory = globalFunctions.listen('ui:collapse', null)?.getValue();
    expect(desc?.tags).toContain('react-comp');
    expect(desc?.childrenTags).toEqual(['react-comp']);
    expect(desc?.properties.some((prop) => prop.name === 'items')).toBe(false);
    expect(desc?.properties.map((prop) => prop.name)).toEqual(
      expect.arrayContaining([
        'activeKeys',
        'accordion',
        'bordered',
        'ghost',
        'size',
        'expandIconPlacement',
        'destroyOnHidden',
      ])
    );
    expect(desc?.optional?.activeKey).toBeTruthy();
    expect(desc?.optional?.collapsible).toBeTruthy();
    expect(desc?.optional?.expandIcon).toBeTruthy();
    expect(desc?.optional?.onChange).toBeTruthy();
    expect(factory?.getMeta(metaKey)).toBeTruthy();
  });

  it('ui:collapse renders #order children with #label or name fallback, multi/accordion activeKeys, destroyOnHidden, revealChild, addons, and ElementMap', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const collapse = flow.createBlock('collapse');
    collapse.setValue('#is', 'ui:collapse');
    collapse.setValue('#optional', ['activeKey', 'onChange', 'expandIcon']);
    collapse.setValue('activeKeys', ['first']);
    collapse.setValue('expandIcon', '+');
    collapse.setValue('#order', ['first', 'second', 'thirdPanel']);

    const p1 = collapse.createBlock('first');
    p1.setValue('#is', 'react:div');
    p1.setValue('#label', 'First Header');
    p1.setValue('content', 'First Body');

    const p2 = collapse.createBlock('second');
    p2.setValue('#is', 'react:div');
    p2.setValue('#label', 'Second Header');
    p2.setValue('content', 'Second Body');

    const p3 = collapse.createBlock('thirdPanel');
    p3.setValue('#is', 'react:div');
    p3.setValue('content', 'Third Body');
    p3.setValue('keepMe', 'intact');

    const tip = collapse.createBlock('#-tip');
    tip.setValue('#is', 'ui:tooltip');
    tip.setValue('title', 'Collapse Hint');
    collapse.setValue('#addon', ['#-tip']);

    flow.applyChange();
    await root.waitRender(
      <ComponentContext.Provider value={makeCtx(elementMap)}>
        <TicloComp block={collapse} />
      </ComponentContext.Provider>
    );

    const collapseEl = root.div.querySelector('.ant-collapse') as HTMLElement;
    expect(collapseEl).toBeTruthy();
    expect(elementMap.getElements(collapse)).toEqual([collapseEl]);
    expect(collapse.getValue('activeKey')).toBe('first');
    expect(collapseEl.textContent).toContain('First Body');
    expect(collapseEl.textContent).toContain('+');

    const headers = collapseEl.querySelectorAll<HTMLElement>('.ant-collapse-header');
    expect(headers).toHaveLength(3);
    expect(headers[0].textContent).toContain('First Header');
    expect(headers[1].textContent).toContain('Second Header');
    expect(headers[2].textContent).toContain('thirdPanel');

    // Updating child #label updates header text reactively.
    await act(async () => {
      p3.setValue('#label', 'Renamed Third');
      flow.applyChange();
    });
    expect(headers[2].textContent).toContain('Renamed Third');

    // Multi-expand: clicking second panel appends 'second' to activeKeys and emits onChange.
    await act(async () => {
      headers[1].click();
    });
    flow.applyChange();
    expect(collapse.getValue('activeKeys')).toEqual(['first', 'second']);
    expect(collapse.getValue('activeKey')).toBe('first');
    expect(collapse.getValue('onChange')).toBeInstanceOf(UiEvent);
    expect((collapse.getValue('onChange') as UiEvent).data).toEqual({
      activeKeys: ['first', 'second'],
      activeKey: 'first',
    });
    expect(collapseEl.textContent).toContain('Second Body');

    // revealChild in multi-panel mode preserves existing open panels while adding target.
    await act(async () => {
      revealChild(collapse, p3);
    });
    flow.applyChange();
    expect(collapse.getValue('activeKeys')).toEqual(['first', 'second', 'thirdPanel']);
    expect(collapseEl.textContent).toContain('Third Body');

    // destroyOnHidden unmounts closed panels without destroying their Block instances.
    await act(async () => {
      collapse.setValue('destroyOnHidden', true);
      collapse.setValue('activeKeys', ['first']);
      flow.applyChange();
    });
    expect(p3._destroyed).toBe(false);
    expect(p3.getValue('keepMe')).toBe('intact');
    await vi.waitFor(() => {
      expect(collapseEl.textContent).not.toContain('Third Body');
    });

    // Accordion mode opens one panel at a time and collapses all when clicked again.
    await act(async () => {
      collapse.setValue('accordion', true);
      flow.applyChange();
    });
    await act(async () => {
      headers[1].click();
    });
    flow.applyChange();
    expect(collapse.getValue('activeKeys')).toEqual(['second']);
    expect(collapse.getValue('activeKey')).toBe('second');

    await act(async () => {
      headers[1].click();
    });
    flow.applyChange();
    expect(collapse.getValue('activeKeys')).toEqual([]);
    expect(collapse.getValue('activeKey')).toBeUndefined();

    // revealChild in accordion mode switches directly to [targetKey].
    await act(async () => {
      revealChild(collapse, p3);
    });
    flow.applyChange();
    expect(collapse.getValue('activeKeys')).toEqual(['thirdPanel']);
    expect(collapse.getValue('activeKey')).toBe('thirdPanel');
    expect(collapseEl.textContent).toContain('Third Body');

    // collapsible: 'disabled' prevents toggling.
    await act(async () => {
      collapse.setValue('#optional', ['activeKey', 'collapsible']);
      collapse.setValue('collapsible', 'disabled');
      flow.applyChange();
    });
    await act(async () => {
      headers[0].click();
    });
    flow.applyChange();
    expect(collapse.getValue('activeKeys')).toEqual(['thirdPanel']);
  });
});
