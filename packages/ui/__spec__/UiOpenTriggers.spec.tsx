import React, {act} from 'react';
import {vi} from 'vitest';
import {
  Block,
  DoneEvent,
  ErrorEvent,
  Event,
  Flow,
  globalFunctions,
  NO_EMIT,
  Root,
  WAIT,
  WarningEvent,
  type PropDesc,
} from '@ticlo/core';
import {TicloComp} from '@ticlo/react';
import '../../react/style/index.css';
import {creatReactRoot, type ReactRoot} from '../../react/functions/__spec__/render.ts';
import '../index.ts';

const groupAIds = [
  'ui:modal',
  'ui:drawer',
  'ui:popover',
  'ui:popconfirm',
  'ui:tooltip',
  'ui:dropdown',
  'ui:float-button-group',
  'ui:image-preview-group',
] as const;

const groupBIds = [
  'ui:select',
  'ui:tree-select',
  'ui:cascader',
  'ui:auto-complete',
  'ui:date-picker',
  'ui:date-range-picker',
  'ui:time-picker',
  'ui:time-range-picker',
  'ui:color-picker',
] as const;

const allOpenTriggerIds = [...groupAIds, ...groupBIds];

describe('ui open/show/hide triggers', () => {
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

  it('registers show and hide event properties and UiOpenFunction on all 17 open-capable ui blocks', () => {
    for (const id of groupAIds) {
      const desc = globalFunctions.getDesc(id);
      expect(desc?.mode, id).toBe('onCall');
      const props = (desc?.properties ?? []).filter((p): p is PropDesc => 'name' in p);
      const openIndex = props.findIndex((p) => p.name === 'open');
      expect(openIndex, `${id} open in properties`).toBeGreaterThanOrEqual(0);
      expect(props[openIndex + 1]).toMatchObject({name: 'show', type: 'event'});
      expect(props[openIndex + 1].readonly).toBeFalsy();
      expect(props[openIndex + 2]).toMatchObject({name: 'hide', type: 'event'});
      expect(props[openIndex + 2].readonly).toBeFalsy();
    }

    for (const id of groupBIds) {
      const desc = globalFunctions.getDesc(id);
      expect(desc?.mode, id).toBe('onCall');
      expect(desc?.optional?.open, `${id} open in optional`).toMatchObject({name: 'open', type: 'toggle'});
      expect(desc?.optional?.show, `${id} show in optional`).toMatchObject({name: 'show', type: 'event'});
      expect(desc?.optional?.show?.readonly).toBeFalsy();
      expect(desc?.optional?.hide, `${id} hide in optional`).toMatchObject({name: 'hide', type: 'event'});
      expect(desc?.optional?.hide?.readonly).toBeFalsy();
    }

    for (const excludedId of ['ui:image', 'ui:float-button', 'ui:back-top']) {
      const desc = globalFunctions.getDesc(excludedId);
      const props = (desc?.properties ?? []).filter((p): p is PropDesc => 'name' in p);
      expect(
        props.some((p) => p.name === 'show' || p.name === 'hide'),
        excludedId
      ).toBe(false);
      expect(desc?.optional?.show, excludedId).toBeUndefined();
      expect(desc?.optional?.hide, excludedId).toBeUndefined();
    }

    // Loading blocks with onCall mode must not trigger #emit
    const flow = new Flow();
    for (const [idx, id] of allOpenTriggerIds.entries()) {
      const b = flow.createBlock(`b${idx}`);
      b.setValue('#is', id);
    }
    flow.applyChange();
    Root.run();
    for (let idx = 0; idx < allOpenTriggerIds.length; idx++) {
      expect(flow.queryValue(`b${idx}.#emit`)).toBeUndefined();
    }
    flow.destroy();
  });

  it('ui:modal opens on show, closes on hide, and reopens after Cancel/OK or hide', async () => {
    const flow = new Flow();
    const openBtn = flow.createBlock('openBtn');
    openBtn.setValue('#is', 'ui:button');
    openBtn.setValue('#optional', ['onClick']);
    openBtn.setValue('content', 'Open');

    const closeBtn = flow.createBlock('closeBtn');
    closeBtn.setValue('#is', 'ui:button');
    closeBtn.setValue('#optional', ['onClick']);
    closeBtn.setValue('content', 'Close');

    const modal = flow.createBlock('modal');
    modal.setValue('#is', 'ui:modal');
    modal.setValue('open', false);
    modal.setValue('title', 'Trigger Modal');
    modal.setValue('content', 'Modal Trigger Content');
    modal.setValue('okText', 'OkBtn');
    modal.setValue('cancelText', 'CancelBtn');
    modal.setBinding('show', '##.openBtn.onClick');
    modal.setBinding('hide', '##.closeBtn.onClick');

    flow.applyChange();

    await root.waitRender(
      <div>
        <TicloComp block={openBtn} />
        <TicloComp block={closeBtn} />
        <TicloComp block={modal} />
      </div>
    );

    expect(modal.getValue('open')).toBe(false);
    expect(document.body.textContent).not.toContain('Modal Trigger Content');

    // Click Open -> show opens modal
    const openEl = [...root.div.querySelectorAll('button')].find((b) => b.textContent?.includes('Open'))!;
    await act(async () => {
      openEl.click();
    });
    Root.run();
    await root.waitRender();
    await vi.waitFor(() => expect(document.body.textContent).toContain('Modal Trigger Content'));
    expect(modal.getValue('open')).toBe(true);

    // Click Close -> hide closes modal
    const closeEl = [...root.div.querySelectorAll('button')].find((b) => b.textContent?.includes('Close'))!;
    await act(async () => {
      closeEl.click();
    });
    Root.run();
    await root.waitRender();
    expect(modal.getValue('open')).toBe(false);

    // Reopen via show after hide
    await act(async () => {
      openEl.click();
    });
    Root.run();
    await root.waitRender();
    expect(modal.getValue('open')).toBe(true);

    // User clicks Cancel -> modal closes
    const cancelEl = [...document.body.querySelectorAll('button')].find((b) => b.textContent?.includes('CancelBtn'))!;
    await act(async () => {
      cancelEl.click();
    });
    Root.run();
    await root.waitRender();
    expect(modal.getValue('open')).toBe(false);

    // Reopen via show after Cancel
    await act(async () => {
      openEl.click();
    });
    Root.run();
    await root.waitRender();
    expect(modal.getValue('open')).toBe(true);

    // User clicks OK -> modal closes
    const okEl = [...document.body.querySelectorAll('button')].find((b) => b.textContent?.includes('OkBtn'))!;
    await act(async () => {
      okEl.click();
    });
    Root.run();
    await root.waitRender();
    expect(modal.getValue('open')).toBe(false);

    // Reopen via show after OK
    await act(async () => {
      openEl.click();
    });
    Root.run();
    await root.waitRender();
    expect(modal.getValue('open')).toBe(true);
    flow.destroy();
  });

  it('ui:drawer opens on show and closes via extra button bound to hide', async () => {
    const flow = new Flow();
    const openBtn = flow.createBlock('openBtn');
    openBtn.setValue('#is', 'ui:button');
    openBtn.setValue('#optional', ['onClick']);
    openBtn.setValue('content', 'Open Drawer');

    const drawer = flow.createBlock('drawer');
    drawer.setValue('#is', 'ui:drawer');
    drawer.setValue('open', false);
    drawer.setValue('title', 'Trigger Drawer');
    drawer.setValue('content', 'Drawer Trigger Content');
    const extraBtn = drawer.createBlock('extra');
    extraBtn.setValue('#is', 'ui:button');
    extraBtn.setValue('#optional', ['onClick']);
    extraBtn.setValue('content', 'Done');
    drawer.setBinding('show', '##.openBtn.onClick');
    drawer.setBinding('hide', 'extra.onClick');

    flow.applyChange();

    await root.waitRender(
      <div>
        <TicloComp block={openBtn} />
        <TicloComp block={drawer} />
      </div>
    );

    expect(drawer.getValue('open')).toBe(false);

    const openEl = [...root.div.querySelectorAll('button')].find((b) => b.textContent?.includes('Open Drawer'))!;
    await act(async () => {
      openEl.click();
    });
    Root.run();
    await root.waitRender();
    await vi.waitFor(() => expect(document.body.textContent).toContain('Drawer Trigger Content'));
    expect(drawer.getValue('open')).toBe(true);

    const doneEl = [...document.body.querySelectorAll('button')].find((b) => b.textContent?.includes('Done'))!;
    await act(async () => {
      doneEl.click();
    });
    Root.run();
    await root.waitRender();
    expect(drawer.getValue('open')).toBe(false);
    flow.destroy();
  });

  it('ui:popover opens on show, closes on hide, and retains native click toggling afterwards', async () => {
    const flow = new Flow();
    const openBtn = flow.createBlock('openBtn');
    openBtn.setValue('#is', 'ui:button');
    openBtn.setValue('#optional', ['onClick']);
    openBtn.setValue('content', 'Show Pop');

    const closeBtn = flow.createBlock('closeBtn');
    closeBtn.setValue('#is', 'ui:button');
    closeBtn.setValue('#optional', ['onClick']);
    closeBtn.setValue('content', 'Hide Pop');

    const hostBtn = flow.createBlock('hostBtn');
    hostBtn.setValue('#is', 'ui:button');
    hostBtn.setValue('content', 'Host Target');
    const pop = hostBtn.createBlock('#-pop');
    pop.setValue('#is', 'ui:popover');
    pop.setValue('trigger', 'click');
    pop.setValue('title', 'Popover Title');
    pop.setValue('content', 'Popover Trigger Content');
    pop.setBinding('show', '##.##.openBtn.onClick');
    pop.setBinding('hide', '##.##.closeBtn.onClick');
    hostBtn.setValue('#addon', ['#-pop']);

    flow.applyChange();

    await root.waitRender(
      <div>
        <TicloComp block={openBtn} />
        <TicloComp block={closeBtn} />
        <TicloComp block={hostBtn} />
      </div>
    );

    expect(document.body.textContent).not.toContain('Popover Trigger Content');

    const buttons = [...root.div.querySelectorAll('button')];
    const showEl = buttons.find((b) => b.textContent?.includes('Show Pop'))!;
    const hideEl = buttons.find((b) => b.textContent?.includes('Hide Pop'))!;
    const hostEl = buttons.find((b) => b.textContent?.includes('Host Target'))!;

    await act(async () => {
      showEl.click();
    });
    Root.run();
    await root.waitRender();
    await vi.waitFor(() => expect(document.body.textContent).toContain('Popover Trigger Content'));
    expect(pop.getValue('open')).toBe(true);

    await act(async () => {
      hideEl.click();
    });
    Root.run();
    await root.waitRender();
    expect(pop.getValue('open')).toBe(false);

    // Native trigger click still toggles popover open afterwards
    await act(async () => {
      hostEl.click();
    });
    Root.run();
    await root.waitRender();
    expect(pop.getValue('open')).toBe(true);
    flow.destroy();
  });

  it('ui:select opens dropdown on show and closes it on hide', async () => {
    const flow = new Flow();
    const select = flow.createBlock('select');
    select.setValue('#is', 'ui:select');
    select.setValue('#optional', ['open', 'show', 'hide']);
    select.setValue('options', ['Alpha', 'Beta']);
    flow.applyChange();

    await root.waitRender(<TicloComp block={select} />);

    expect(document.body.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')).toBeNull();

    await act(async () => {
      select.updateValue('show', new Event('click'));
    });
    Root.run();
    await root.waitRender();
    await vi.waitFor(() =>
      expect(document.body.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')).toBeTruthy()
    );
    expect(select.getValue('open')).toBe(true);

    await act(async () => {
      select.updateValue('hide', new Event('click'));
    });
    Root.run();
    await root.waitRender();
    expect(select.getValue('open')).toBe(false);
    await vi.waitFor(() =>
      expect(document.body.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')).toBeNull()
    );
    flow.destroy();
  });

  it('preserves flow.save(), ignores load/stale/non-trigger/disabled states, respects bound open, and accepts DoneEvent', () => {
    // 1. flow.save() preservation & load-time ignoring of preset show/hide
    const flow = new Flow();
    flow.load({
      '#is': '',
      'v': true,
      'm1': {'#is': 'ui:modal', 'show': true, 'hide': true},
      'm2': {'#is': 'ui:modal', 'open': false},
      'src': {'#is': 'add', '#mode': 'onCall', '0': 1, '1': 2},
      'm3': {'#is': 'ui:modal', '~show': '##.src.#emit'},
      'm4': {'#is': 'ui:modal', '~show': '##.v'},
    });
    Root.run();
    expect(flow.queryValue('m1.open')).toBeUndefined();
    expect(flow.queryValue('m2.open')).toBe(false);
    expect(flow.queryValue('m3.open')).toBeUndefined();
    expect(flow.queryValue('m4.open')).toBeUndefined();

    // Runtime show/hide updates open without modifying saved flow JSON
    (flow.getValue('m1') as Block).updateValue('show', new DoneEvent());
    (flow.getValue('m2') as Block).updateValue('show', new DoneEvent());
    expect(flow.queryValue('m1.open')).toBe(true);
    expect(flow.queryValue('m2.open')).toBe(true);

    const saved = flow.save();
    expect((saved.m1 as Record<string, unknown>).open).toBeUndefined();
    expect((saved.m2 as Record<string, unknown>).open).toBe(false);

    (flow.getValue('m2') as Block).updateValue('hide', new DoneEvent());
    expect(flow.queryValue('m2.open')).toBe(false);
    expect((flow.save().m2 as Record<string, unknown>).open).toBe(false);

    // 2. Non-trigger values and stale events are ignored
    const modal = flow.getValue('m2') as Block;
    const staleEvent = new Event('stale');
    Root.run(); // advances Event.uid so staleEvent is from an older round

    for (const nonTrigger of [
      staleEvent,
      false,
      null,
      undefined,
      WAIT,
      NO_EMIT,
      new WarningEvent('warn'),
      new ErrorEvent(),
    ]) {
      modal.updateValue('show', nonTrigger);
      expect(modal.getValue('open')).toBe(false);
    }

    modal.updateValue('show', new Event('fresh'));
    expect(modal.getValue('open')).toBe(true);

    for (const nonTrigger of [
      staleEvent,
      false,
      null,
      undefined,
      WAIT,
      NO_EMIT,
      new WarningEvent('warn'),
      new ErrorEvent(),
    ]) {
      modal.updateValue('hide', nonTrigger);
      expect(modal.getValue('open')).toBe(true);
    }

    // 3. Bound ~open is never overwritten by show/hide
    const openFlag = flow.createBlock('openFlag');
    openFlag.setValue('#value', false);
    modal.setBinding('open', '##.openFlag.#value');
    flow.applyChange();
    expect(modal.getValue('open')).toBe(false);

    modal.updateValue('show', new DoneEvent());
    expect(modal.getValue('open')).toBe(false);

    openFlag.setValue('#value', true);
    flow.applyChange();
    expect(modal.getValue('open')).toBe(true);

    modal.updateValue('hide', new DoneEvent());
    expect(modal.getValue('open')).toBe(true);
    modal.setBinding('open', null);

    // 4. Disabled block and disabled flow ignore show/hide
    modal.setValue('open', false);
    modal.setValue('#disabled', true);
    modal.updateValue('show', new DoneEvent());
    expect(modal.getValue('open')).toBe(false);

    modal.setValue('#disabled', false);
    flow._enabled = false;
    modal.updateValue('show', new DoneEvent());
    expect(modal.getValue('open')).toBe(false);
    flow._enabled = true;

    // 5. Core block #emit (DoneEvent) bound to show/hide triggers open/close
    const driver = flow.createBlock('driver');
    driver.setValue('#is', 'set-state');
    driver.setValue('#mode', 'onCall');
    const triggerModal = flow.createBlock('triggerModal');
    triggerModal.setValue('#is', 'ui:modal');
    triggerModal.setValue('open', false);
    triggerModal.setBinding('show', '##.driver.#emit');
    flow.applyChange();

    driver.updateValue('#call', true);
    Root.run();
    expect(triggerModal.getValue('open')).toBe(true);

    const hideDriver = flow.createBlock('hideDriver');
    hideDriver.setValue('#is', 'set-state');
    hideDriver.setValue('#mode', 'onCall');
    triggerModal.setBinding('hide', '##.hideDriver.#emit');
    flow.applyChange();

    hideDriver.updateValue('#call', true);
    Root.run();
    expect(triggerModal.getValue('open')).toBe(false);

    flow.destroy();
  });
});
