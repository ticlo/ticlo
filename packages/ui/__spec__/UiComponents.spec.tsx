import React, {Profiler, act} from 'react';
import {vi} from 'vitest';
import {Block, encode, encodeDisplay, Flow, globalFunctions, Root, type PropDesc} from '@ticlo/core';
import {ComponentContext, ElementMap, metaKey, TicloComp, useBlockProps} from '@ticlo/react';
import {creatReactRoot, type ReactRoot} from '../../react/functions/__spec__/render.ts';
import {addonMetaKey, UiEvent, UiValues, useUiComp, useUiEvents} from '../index.ts';

function getRegistered(id: string) {
  const dispatcher = globalFunctions.listen(id, null);
  const factory = dispatcher?.getValue();
  return {desc: factory?.desc, factory};
}

describe('ui components MVP', () => {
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
    root.remove();
    (globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean}).IS_REACT_ACT_ENVIRONMENT = previousActEnv;
  });

  it('registers ui components and ui-addon metadata cleanly', () => {
    for (const id of ['ui:button', 'ui:input', 'ui:switch', 'ui:select', 'ui:tag']) {
      const {desc, factory} = getRegistered(id);
      expect(desc?.tags).toContain('react-comp');
      expect(factory?.getMeta(metaKey)).toBeTruthy();
      expect(factory?.getMeta(addonMetaKey)).toBeUndefined();
    }
    for (const containerId of ['ui:badge-box', 'ui:ribbon-box']) {
      const {desc, factory} = getRegistered(containerId);
      expect(desc?.tags, containerId).toContain('react-comp');
      expect(desc?.childrenTags, containerId).toContain('react-comp');
      expect(desc?.tags, containerId).not.toContain('ui-addon');
      expect(factory?.getMeta(metaKey), containerId).toBeTruthy();
      expect(factory?.getMeta(addonMetaKey), containerId).toBeUndefined();
    }
    const tooltip = getRegistered('ui:tooltip');
    expect(tooltip.desc?.tags).toContain('ui-addon');
    expect(tooltip.desc?.tags).not.toContain('react-comp');
    expect(tooltip.factory?.getMeta(metaKey)).toBeUndefined();
    expect(tooltip.factory?.getMeta(addonMetaKey)).toBeTruthy();

    for (const legacyId of ['ui:badge', 'ui:ribbon', 'ui:badge-ribbon']) {
      expect(getRegistered(legacyId).factory, legacyId).toBeUndefined();
    }
  });

  it('renders ui:button with children, icon slot, native props merge, serializable UiEvent, and ElementMap registration', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();
    const nativeClick = vi.fn();

    const button = flow.createBlock('btn');
    button.setValue('#is', 'ui:button');
    button.setValue('#optional', ['onClick']);
    button.setValue('type', 'primary');
    button.setValue('content', 'Save');
    button.setValue('class', 'custom-btn');
    button.setValue('style', {paddingLeft: '12px'});
    button.setValue('#order', ['badge']);
    const badge = button.createBlock('badge');
    badge.setValue('#is', 'react:span');
    badge.setValue('content', '!');
    const icon = button.createBlock('icon');
    icon.setValue('#is', 'react:span');
    icon.setValue('content', '*');
    button.setValue('icon', icon);
    button.setValue('props', {
      'data-testid': 'save-btn',
      'className': 'native-btn',
      'style': {paddingLeft: '4px', marginTop: '8px'},
      'onClick': nativeClick,
      '#output': 'ignored-output',
      '#internal': 'ignored-internal',
    });

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={button} />
      </ComponentContext.Provider>
    );

    const btnEl = root.div.querySelector('button');
    expect(btnEl).toBeInstanceOf(HTMLButtonElement);
    expect(btnEl.textContent).toContain('*');
    expect(btnEl.textContent).toContain('Save');
    expect(btnEl.textContent).toContain('!');
    expect(btnEl.dataset.testid).toBe('save-btn');
    expect(btnEl.className).toContain('native-btn');
    expect(btnEl.className).toContain('custom-btn');
    expect(btnEl.style.paddingLeft).toBe('12px');
    expect(btnEl.style.marginTop).toBe('8px');
    expect(btnEl.getAttribute('#output')).toBeNull();
    expect(elementMap.getElements(button)).toEqual([btnEl]);
    expect(elementMap.getBlock(btnEl)).toBe(button);

    await act(async () => {
      btnEl.click();
    });
    expect(nativeClick).toHaveBeenCalledTimes(1);
    const event = button.getValue('onClick') as UiEvent;
    expect(event).toBeInstanceOf(UiEvent);
    expect(event.type).toBe('click');
    expect(encodeDisplay(event)).toContain('"type":"click"');
    const serialized = encode(event);
    expect(serialized).toContain('click');

    // Unmount disconnects ElementMap entry.
    await root.waitRender(<div />);
    expect(elementMap.getElements(button)).toEqual([]);
    expect(elementMap.getBlock(btnEl)).toBeUndefined();
  });

  it('registers ui:input outer nativeElement, publishes value before onChange, preserves controlled cursor, and emits onPressEnter', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();
    const src = flow.createBlock('src');
    src.setValue('v', 'ab');
    const input = flow.createBlock('inp');
    input.setValue('#is', 'ui:input');
    input.setValue('#optional', ['onChange', 'onPressEnter']);
    input.setValue('value', 'abc');
    const prefix = input.createBlock('prefix');
    prefix.setValue('#is', 'react:span');
    prefix.setValue('content', '$');
    input.setValue('prefix', prefix);

    const recorder = flow.createBlock('rec');
    recorder.setValue('#is', 'add');
    recorder.setBinding('0', '##.inp.value');
    recorder.setBinding('#call', '##.inp.onChange');
    let observedValue: unknown;
    input.getProperty('onChange').listen({
      onChange(val) {
        if (val instanceof UiEvent) {
          observedValue = recorder.getValue('0');
        }
      },
    });

    await root.waitRender(
      <ComponentContext.Provider value={{designMode: true, elementMap, select: () => false, addSelection: () => false}}>
        <TicloComp block={input} />
      </ComponentContext.Provider>
    );

    const registered = elementMap.getElements(input);
    expect(registered).toHaveLength(1);
    const outerEl = registered[0] as HTMLElement;
    const htmlInput = outerEl.querySelector('input');
    expect(htmlInput).toBeInstanceOf(HTMLInputElement);
    expect(outerEl).not.toBe(htmlInput);
    expect(outerEl.textContent).toContain('$');
    expect(htmlInput.value).toBe('abc');
    expect(outerEl.getBoundingClientRect().width).toBeGreaterThanOrEqual(htmlInput.getBoundingClientRect().width);

    // The downstream binding sees the edit before onChange.
    await act(async () => {
      const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
      descriptor.set.call(htmlInput, 'abcd');
      htmlInput.dispatchEvent(new Event('input', {bubbles: true}));
    });
    expect(input.getValue('value')).toBe('abcd');
    expect(flow.save().inp).toMatchObject({value: 'abc'});
    expect(observedValue).toBe('abcd');

    // An external configuration edit replaces the runtime value.
    input.setValue('value', 'sync');
    await root.waitRender();
    expect(htmlInput.value).toBe('sync');
    expect(input.getValue('value')).toBe('sync');

    // Enter emits onPressEnter UiEvent.
    await act(async () => {
      htmlInput.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', code: 'Enter', bubbles: true}));
    });
    const enterEvent = input.getValue('onPressEnter') as UiEvent;
    expect(enterEvent).toBeInstanceOf(UiEvent);
    expect(enterEvent.type).toBe('pressEnter');
    expect(enterEvent.data.value).toBe('sync');

    // Binding value enters controlled mode with asynchronous value echo preserving cursor position.
    input.setBinding('value', '##.src.v');
    await root.waitRender();
    expect(htmlInput.value).toBe('ab');

    htmlInput.focus();
    htmlInput.setSelectionRange(1, 1);

    await act(async () => {
      const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
      descriptor.set.call(htmlInput, 'axb');
      htmlInput.setSelectionRange(2, 2);
      htmlInput.dispatchEvent(new Event('input', {bubbles: true}));
    });
    expect(input.getValue('value')).toBe('ab');
    const requestedValue = (input.getValue('onChange') as UiEvent).data.value;
    expect(requestedValue).toBe('axb');
    expect(htmlInput.value).toBe('axb');
    expect(htmlInput.selectionStart).toBe(2);

    // Asynchronous upstream echo arrives on next microtask.
    await act(async () => {
      await Promise.resolve();
      src.setValue('v', requestedValue);
      Root.run();
      await new Promise((resolve) => setTimeout(resolve));
    });
    expect(htmlInput.value).toBe('axb');
    expect(htmlInput.selectionStart).toBe(2);
    expect(htmlInput.selectionEnd).toBe(2);
  });

  it('handles ui:switch unbound vs bound checked and emits false output + UiEvent', async () => {
    const flow = new Flow();
    const src = flow.createBlock('src');
    src.setValue('on', true);
    const sw = flow.createBlock('sw');
    sw.setValue('#is', 'ui:switch');
    sw.setValue('#optional', ['onChange']);
    sw.setValue('checked', true);

    await root.waitRender(<TicloComp block={sw} />);
    const switchEl = root.div.querySelector('button[role="switch"]') as HTMLButtonElement;
    expect(switchEl).toBeInstanceOf(HTMLButtonElement);
    expect(switchEl.getAttribute('aria-checked')).toBe('true');
    expect(sw.getValue('checked')).toBe(true);

    // Unbound switch toggles locally without altering stored checked value.
    await act(async () => {
      switchEl.click();
    });
    expect(sw.getValue('checked')).toBe(false);
    expect(flow.save().sw).toMatchObject({checked: true});
    expect(switchEl.getAttribute('aria-checked')).toBe('false');
    const changeEvent = sw.getValue('onChange') as UiEvent;
    expect(changeEvent).toBeInstanceOf(UiEvent);
    expect(changeEvent.data.checked).toBe(false);
    expect(encodeDisplay(changeEvent)).toContain('"checked":false');

    // Binding checked switches to strictly controlled mode.
    sw.setBinding('checked', '##.src.on');
    await root.waitRender();
    expect(switchEl.getAttribute('aria-checked')).toBe('true');
    await act(async () => {
      switchEl.click();
    });
    expect(sw.getValue('checked')).toBe(true);
    expect((sw.getValue('onChange') as UiEvent).data.checked).toBe(false);
    expect(switchEl.getAttribute('aria-checked')).toBe('true');
    src.setValue('on', false);
    await root.waitRender();
    expect(switchEl.getAttribute('aria-checked')).toBe('false');
  });

  it('handles ui:select options, outer ElementMap ref, and DTO-safe option projection', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();
    const sel = flow.createBlock('sel');
    sel.setValue('#is', 'ui:select');
    sel.setValue('#optional', ['onChange']);
    sel.setValue('options', [
      {value: 'a', label: 'Alpha'},
      {value: 'b', label: <span>BetaNode</span>},
    ]);
    sel.setValue('open', false);

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={sel} />
      </ComponentContext.Provider>
    );

    const registered = elementMap.getElements(sel);
    expect(registered).toHaveLength(1);
    const selectRoot = registered[0] as HTMLElement;
    expect(selectRoot).toBeInstanceOf(HTMLElement);
    expect(selectRoot.className).toContain('ant-select');

    // Open dropdown and select second option whose label is a ReactElement.
    await act(async () => {
      selectRoot.dispatchEvent(new MouseEvent('mousedown', {bubbles: true}));
    });
    await vi.waitFor(() => expect(document.querySelectorAll('.ant-select-item-option').length).toBe(2));
    const options = document.querySelectorAll<HTMLElement>('.ant-select-item-option');
    await act(async () => {
      options[1].click();
    });

    expect(sel.getValue('value')).toBe('b');
    const event = sel.getValue('onChange') as UiEvent;
    expect(event).toBeInstanceOf(UiEvent);
    expect(event.data.value).toBe('b');
    // ReactElement label must be stripped while scalar value remains.
    expect((event.data.option as Record<string, unknown>).value).toBe('b');
    expect((event.data.option as Record<string, unknown>).label).toBeUndefined();
    expect(() => encode(event)).not.toThrow();
  });

  it('parses comma-separated string options and exposes fixed columns on ui:select descriptor', async () => {
    const {desc} = getRegistered('ui:select');
    const optionsProp = desc?.properties?.find((prop) => prop.name === 'options') as PropDesc | undefined;
    expect(optionsProp?.type).toBe('any');
    expect(optionsProp?.types).toEqual(['string', 'table']);
    expect(optionsProp?.placeholder).toContain('Comma-separated');
    expect(optionsProp?.rowType).toBe('object');
    expect(optionsProp?.columns?.map((column) => column.key)).toEqual(['value', 'label', 'disabled']);

    const flow = new Flow();
    const sel = flow.createBlock('sel');
    sel.setValue('#is', 'ui:select');
    sel.setValue('options', 'Apple, Banana, , Cherry');

    await root.waitRender(<TicloComp block={sel} />);
    const selectRoot = root.div.querySelector('.ant-select') as HTMLElement;
    await act(async () => {
      selectRoot.dispatchEvent(new MouseEvent('mousedown', {bubbles: true}));
    });
    await vi.waitFor(() => expect(document.querySelectorAll('.ant-select-item-option').length).toBe(3));
    const items = Array.from(document.querySelectorAll<HTMLElement>('.ant-select-item-option'));
    expect(items.map((item) => item.textContent)).toEqual(['Apple', 'Banana', 'Cherry']);

    await act(async () => {
      items[2].click();
    });
    expect(sel.getValue('value')).toBe('Cherry');
  });

  it('renders ui:tag and emits onClose UiEvent', async () => {
    const flow = new Flow();
    const tag = flow.createBlock('tag');
    tag.setValue('#is', 'ui:tag');
    tag.setValue('#optional', ['onClose']);
    tag.setValue('content', 'Release');
    tag.setValue('color', 'blue');
    tag.setValue('closable', true);

    await root.waitRender(<TicloComp block={tag} />);
    const closeBtn = root.div.querySelector('.ant-tag-close-icon') as HTMLElement;
    expect(closeBtn).toBeTruthy();

    await act(async () => {
      closeBtn.click();
    });
    const event = tag.getValue('onClose') as UiEvent;
    expect(event).toBeInstanceOf(UiEvent);
    expect(event.type).toBe('close');
  });

  it('reverse-wraps host element with ui:tooltip addon without ElementMap collision', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();
    const button = flow.createBlock('btn');
    button.setValue('#is', 'ui:button');
    button.setValue('content', 'Hover Me');
    const tip = button.createBlock('#-tip');
    tip.setValue('#is', 'ui:tooltip');
    tip.setValue('#optional', ['onOpenChange']);
    tip.setValue('title', 'Helpful Tip');
    tip.setValue('trigger', 'click');
    button.setValue('#addon', ['#-tip']);

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={button} />
      </ComponentContext.Provider>
    );

    const btnEl = root.div.querySelector('button');
    expect(btnEl).toBeInstanceOf(HTMLButtonElement);
    expect(elementMap.getElements(button)).toEqual([btnEl]);
    expect(elementMap.getElements(tip)).toBeUndefined();
    expect(elementMap.getBlock(btnEl)).toBe(button);
    expect(btnEl.getBoundingClientRect().width).toBeGreaterThan(0);

    await act(async () => {
      btnEl.click();
    });
    await vi.waitFor(() => expect(document.body.textContent).toContain('Helpful Tip'));
    expect(tip.getValue('open')).toBe(true);
    const openEvent = tip.getValue('onOpenChange') as UiEvent;
    expect(openEvent).toBeInstanceOf(UiEvent);
    expect(openEvent.data.open).toBe(true);

    // Binding open enters controlled mode on tooltip addon.
    const src = flow.createBlock('src');
    src.setValue('open', false);
    tip.setBinding('open', '##.##.src.open');
    await root.waitRender();
    await vi.waitFor(() => expect(tip.getValue('open')).toBe(false));
    await vi.waitFor(() =>
      expect(document.querySelector('.ant-tooltip-hidden') || !document.querySelector('.ant-tooltip')).toBeTruthy()
    );
    await act(async () => {
      btnEl.click();
    });
    expect(document.querySelector('.ant-tooltip-hidden') || !document.querySelector('.ant-tooltip')).toBeTruthy();
    src.setValue('open', true);
    await root.waitRender();
    await vi.waitFor(() => expect(tip.getValue('open')).toBe(true));
    await vi.waitFor(() => expect(document.querySelector('.ant-tooltip:not(.ant-tooltip-hidden)')).not.toBeNull());
  });

  it('isolates subscriptions so unrelated property or output updates do not re-render ui components', async () => {
    const flow = new Flow();
    const button = flow.createBlock('btn');
    button.setValue('#is', 'ui:button');
    button.setValue('content', 'Stable');

    const disabledMap = {disabled: {value: UiValues.optionalBoolean}};
    let containerRenders = 0;
    function ProbeContainer({block}: {block: Block}) {
      containerRenders++;
      const {ref, wrap} = useUiComp<HTMLDivElement>(block);
      const {disabled} = useBlockProps(block, disabledMap);
      return wrap(
        <div ref={ref} data-disabled={String(Boolean(disabled))}>
          container
        </div>
      );
    }

    let leafRenders = 0;
    function ProbeLeaf({block}: {block: Block}) {
      leafRenders++;
      const {ref, wrap} = useUiComp(block, {noChildren: true});
      return wrap(<div ref={ref}>leaf</div>);
    }

    await root.waitRender(
      <div>
        <ProbeContainer block={button} />
        <ProbeLeaf block={button} />
      </div>
    );
    const initialContainerRenders = containerRenders;
    const initialLeafRenders = leafRenders;

    await act(async () => {
      button.updateValue('#output', 'ignored');
      button.setValue('unrelatedField', 123);
      Root.run();
      await new Promise((resolve) => setTimeout(resolve));
    });
    expect(containerRenders).toBe(initialContainerRenders);
    expect(leafRenders).toBe(initialLeafRenders);

    // Changing an observed property updates only the component subscribed to it.
    await act(async () => {
      button.setValue('disabled', true);
      Root.run();
      await new Promise((resolve) => setTimeout(resolve));
    });
    expect(containerRenders).toBe(initialContainerRenders + 1);
    expect(leafRenders).toBe(initialLeafRenders);
  });

  it('emits optional UiEvents only when enabled in #optional and ignores unrelated #optional changes', async () => {
    const flow = new Flow();
    const nativeClick = vi.fn();

    const button = flow.createBlock('btn');
    button.setValue('#is', 'ui:button');
    button.setValue('content', 'Gated');
    button.setValue('props', {onClick: nativeClick});

    const modal = flow.createBlock('modal');
    modal.setValue('#is', 'ui:modal');
    modal.setValue('open', false);
    modal.setBinding('show', '##.btn.onClick');
    flow.applyChange();

    const eventSnapshots: Record<string, boolean>[] = [];
    let buttonRenders = 0;
    function EventProbe({target, tick: _tick}: {target: Block; tick: number}): null {
      const events = useUiEvents(target, ['onClick']);
      eventSnapshots.push(events);
      return null;
    }

    const renderScene = (tick: number) => (
      <>
        <Profiler
          id="btn-optional"
          onRender={() => {
            buttonRenders++;
          }}
        >
          <TicloComp block={button} />
        </Profiler>
        <EventProbe target={button} tick={tick} />
      </>
    );

    await root.waitRender(renderScene(0));

    const initialSnapshot = eventSnapshots[eventSnapshots.length - 1];
    expect(initialSnapshot).toEqual({onClick: false});

    // Re-rendering with an inline event name array preserves snapshot identity when #optional is unchanged.
    const snapshotsBeforeRerender = eventSnapshots.length;
    await root.waitRender(renderScene(1));
    expect(eventSnapshots.length).toBeGreaterThan(snapshotsBeforeRerender);
    expect(eventSnapshots[eventSnapshots.length - 1]).toBe(initialSnapshot);

    const initialRenders = buttonRenders;

    // Toggling unrelated #optional entries keeps the useUiEvents snapshot stable and avoids re-renders.
    await act(async () => {
      button.setValue('#optional', ['variant']);
      Root.run();
      await new Promise((resolve) => setTimeout(resolve));
    });
    expect(buttonRenders).toBe(initialRenders);
    expect(eventSnapshots[eventSnapshots.length - 1]).toBe(initialSnapshot);

    const btnEl = root.div.querySelector('button') as HTMLButtonElement;
    await act(async () => {
      btnEl.click();
    });
    Root.run();
    expect(nativeClick).toHaveBeenCalledTimes(1);
    expect(button.getValue('onClick')).toBeUndefined();
    expect(modal.getValue('open')).toBe(false);

    await act(async () => {
      button.setValue('#optional', ['onClick']);
      Root.run();
      await new Promise((resolve) => setTimeout(resolve));
    });
    expect(buttonRenders).toBe(initialRenders + 1);
    const enabledSnapshot = eventSnapshots[eventSnapshots.length - 1];
    expect(enabledSnapshot).toEqual({onClick: true});

    await act(async () => {
      btnEl.click();
    });
    Root.run();
    expect(nativeClick).toHaveBeenCalledTimes(2);
    const firstEvent = button.getValue('onClick') as UiEvent;
    expect(firstEvent).toBeInstanceOf(UiEvent);
    expect(modal.getValue('open')).toBe(true);

    modal.setValue('open', false);
    await act(async () => {
      button.setValue('#optional', []);
      Root.run();
      await new Promise((resolve) => setTimeout(resolve));
    });
    expect(buttonRenders).toBe(initialRenders + 2);
    expect(eventSnapshots[eventSnapshots.length - 1]).toEqual({onClick: false});

    await act(async () => {
      btnEl.click();
    });
    Root.run();
    expect(nativeClick).toHaveBeenCalledTimes(3);
    expect(button.getValue('onClick')).toBe(firstEvent);
    expect(modal.getValue('open')).toBe(false);
    flow.destroy();
  });
});
