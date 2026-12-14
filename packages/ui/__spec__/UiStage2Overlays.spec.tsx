import React, {act, useContext} from 'react';
import {theme as antdTheme} from 'antd';
import {vi} from 'vitest';
import {Flow, globalFunctions, shouldHappen, type DataMap} from '@ticlo/core';
import {WorkerFunctionGen} from '@ticlo/core/worker/WorkerFunctionGen.ts';
import {ComponentContext, ElementMap, metaKey, revealChild, TicloComp} from '@ticlo/react';
import '../../react/style/index.css';
import {creatReactRoot, type ReactRoot} from '../../react/functions/__spec__/render.ts';
import {addonMetaKey, getUiLocaleNames, registerUiLocales, UiEvent, unregisterUiLocales} from '../index.ts';

const overlayAddons = [
  'ui:popover',
  'ui:popconfirm',
  'ui:dropdown',
  'ui:error-boundary',
  'ui:image-preview-group',
  'ui:theme',
];

const displayAndPortalComps = [
  'ui:image',
  'ui:modal',
  'ui:drawer',
  'ui:float-button',
  'ui:float-button-group',
  'ui:back-top',
  'ui:watermark',
  'ui:carousel',
];

const overlayTagComps = new Set(['ui:modal', 'ui:drawer', 'ui:float-button', 'ui:float-button-group', 'ui:back-top']);

function getRegistered(id: string) {
  const dispatcher = globalFunctions.listen(id, null);
  const factory = dispatcher?.getValue();
  return {desc: factory?.desc, factory};
}

function makeCtx(elementMap: ElementMap) {
  return {designMode: false, elementMap, select: () => false, addSelection: () => false};
}

describe('ui stage 2 batch B2 overlays, portals, display, and theme', () => {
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

  it('registers all Batch 2 addons and components with expected tags and metadata', () => {
    for (const id of overlayAddons) {
      const {desc, factory} = getRegistered(id);
      expect(desc?.tags, id).toContain('ui-addon');
      expect(factory?.getMeta(addonMetaKey), id).toBeTruthy();
      expect(factory?.getMeta(metaKey), id).toBeUndefined();
    }
    for (const id of displayAndPortalComps) {
      const {desc, factory} = getRegistered(id);
      expect(desc?.tags, id).toContain('react-comp');
      if (overlayTagComps.has(id)) {
        expect(desc?.tags, `${id} react-overlay`).toContain('react-overlay');
      } else {
        expect(desc?.tags, `${id} non-overlay`).not.toContain('react-overlay');
      }
      expect(factory?.getMeta(metaKey), id).toBeTruthy();
      expect((desc?.init as DataMap | undefined)?.['@d-seal'], `${id} @d-seal`).toBeUndefined();
    }
  });

  it('ui:popover wraps host trigger, renders popup children, supports controlled open and revealChild', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const btn = flow.createBlock('btn');
    btn.setValue('#is', 'ui:button');
    btn.setValue('content', 'Host');

    const pop = btn.createBlock('#-pop');
    pop.setValue('#is', 'ui:popover');
    pop.setValue('#optional', ['onOpenChange']);
    pop.setValue('title', 'Pop Title');
    pop.setValue('trigger', 'click');
    pop.setValue('#order', ['bodyChild']);
    const bodyChild = pop.createBlock('bodyChild');
    bodyChild.setValue('#is', 'react:span');
    bodyChild.setValue('content', 'Pop Body Child');

    btn.setValue('#addon', ['#-pop']);
    flow.applyChange();

    await root.waitRender(
      <ComponentContext.Provider value={makeCtx(elementMap)}>
        <TicloComp block={btn} />
      </ComponentContext.Provider>
    );

    const buttonEl = root.div.querySelector('button') as HTMLButtonElement;
    expect(elementMap.getElements(btn)).toContain(buttonEl);
    expect(document.body.textContent).not.toContain('Pop Body Child');

    await act(async () => {
      buttonEl.click();
    });
    flow.applyChange();

    expect(document.body.textContent).toContain('Pop Title');
    expect(document.body.textContent).toContain('Pop Body Child');
    expect(pop.getValue('open')).toBe(true);
    const openEvt = pop.getValue('onOpenChange') as UiEvent;
    expect(openEvt).toBeInstanceOf(UiEvent);
    expect(openEvt.data).toEqual({open: true});

    // Controlled open via binding (`##.##` reaches Flow from `#-pop` child under `btn`)
    const openSource = flow.createBlock('openSource');
    openSource.setValue('#value', false);
    pop.setBinding('open', '##.##.openSource.#value');
    flow.applyChange();
    await act(async () => {});
    expect(pop.getValue('open')).toBe(false);

    // Trigger click while bound does not override bound false locally
    await act(async () => {
      buttonEl.click();
    });
    flow.applyChange();
    expect(pop.getValue('open')).toBe(false);

    // revealChild opens popover
    pop.setBinding('open', null);
    pop.setValue('open', false);
    flow.applyChange();
    await act(async () => {});
    await act(async () => {
      revealChild(pop, bodyChild);
    });
    flow.applyChange();
    expect(pop.getValue('open')).toBe(true);
  });

  it('ui:popconfirm emits onConfirm and onCancel and updates open', async () => {
    const flow = new Flow();
    const btn = flow.createBlock('btn');
    btn.setValue('#is', 'ui:button');
    btn.setValue('content', 'Delete');

    const pc = btn.createBlock('#-pc');
    pc.setValue('#is', 'ui:popconfirm');
    pc.setValue('#optional', ['onConfirm', 'onCancel']);
    pc.setValue('title', 'Delete item?');
    pc.setValue('okText', 'YesDelete');
    pc.setValue('cancelText', 'NoCancel');
    btn.setValue('#addon', ['#-pc']);
    flow.applyChange();

    await root.waitRender(<TicloComp block={btn} />);

    const btnEl = root.div.querySelector('button') as HTMLButtonElement;
    await act(async () => {
      btnEl.click();
    });
    flow.applyChange();

    expect(document.body.textContent).toContain('Delete item?');
    expect(pc.getValue('open')).toBe(true);

    const cancelBtn = [...document.body.querySelectorAll('button')].find((el) =>
      el.textContent?.includes('NoCancel')
    ) as HTMLButtonElement;
    await act(async () => {
      cancelBtn.click();
    });
    flow.applyChange();

    expect((pc.getValue('onCancel') as UiEvent).type).toBe('cancel');

    // Reopen and confirm
    await act(async () => {
      btnEl.click();
    });
    flow.applyChange();
    const okBtn = [...document.body.querySelectorAll('button')].find((el) =>
      el.textContent?.includes('YesDelete')
    ) as HTMLButtonElement;
    await act(async () => {
      okBtn.click();
    });
    flow.applyChange();

    expect((pc.getValue('onConfirm') as UiEvent).type).toBe('confirm');
  });

  it('ui:dropdown renders menu items, emits sanitized onMenuClick & clickedKey, and composes ref/props with outer tooltip', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const btn = flow.createBlock('btn');
    btn.setValue('#is', 'ui:button');
    btn.setValue('content', 'Menu');

    const dd = btn.createBlock('#-dd');
    dd.setValue('#is', 'ui:dropdown');
    dd.setValue('#optional', ['clickedKey', 'onMenuClick']);
    dd.setValue('trigger', 'click');
    dd.setValue('items', [
      {key: 'edit', label: 'Edit Action'},
      {key: 'sub', label: 'Sub', children: [{key: 'nested', label: 'Nested'}]},
    ]);

    const tip = btn.createBlock('#-tip');
    tip.setValue('#is', 'ui:tooltip');
    tip.setValue('title', 'Dropdown Hint');
    tip.setValue('trigger', 'hover');

    btn.setValue('#addon', ['#-dd', '#-tip']);
    flow.applyChange();

    await root.waitRender(
      <ComponentContext.Provider value={makeCtx(elementMap)}>
        <TicloComp block={btn} />
      </ComponentContext.Provider>
    );

    const btnEl = root.div.querySelector('button') as HTMLButtonElement;
    expect(elementMap.getElements(btn)).toContain(btnEl);

    await act(async () => {
      btnEl.click();
    });
    flow.applyChange();

    expect(dd.getValue('open')).toBe(true);
    const editItem = [...document.body.querySelectorAll('.ant-dropdown-menu-item')].find((el) =>
      el.textContent?.includes('Edit Action')
    ) as HTMLElement;
    expect(editItem).toBeTruthy();

    await act(async () => {
      editItem.click();
    });
    flow.applyChange();

    expect(dd.getValue('clickedKey')).toBe('edit');
    const menuEvt = dd.getValue('onMenuClick') as UiEvent;
    expect(menuEvt).toBeInstanceOf(UiEvent);
    expect(menuEvt.data?.key).toBe('edit');
    expect(menuEvt.data?.keyPath).toEqual(['edit']);
    expect((menuEvt.data as Record<string, unknown>).item).toBeUndefined();
  });

  it('ui:error-boundary forwards outer addon props normally and catches child render errors', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const box = flow.createBlock('box');
      box.setValue('#is', 'react:div');

      const eb = box.createBlock('#-eb');
      eb.setValue('#is', 'ui:error-boundary');
      eb.setValue('title', 'Custom Boundary Title');
      eb.setValue('description', 'Custom Boundary Desc');

      const tip = box.createBlock('#-tip');
      tip.setValue('#is', 'ui:tooltip');
      tip.setValue('title', 'Wrapped By Boundary');

      box.setValue('#addon', ['#-eb', '#-tip']);
      box.setValue('#order', ['child']);
      const child = box.createBlock('child');
      child.setValue('#is', 'test:throw-boom');

      let shouldThrow = false;
      function ThrowBoom() {
        if (shouldThrow) throw new Error('Boom!');
        return <span>Healthy Child</span>;
      }

      globalFunctions.addFactory(null, {name: 'throw-boom', tags: ['react-comp'], properties: []}, 'test', undefined, {
        meta: {[metaKey]: ThrowBoom},
      });

      flow.applyChange();

      await root.waitRender(
        <ComponentContext.Provider value={makeCtx(elementMap)}>
          <TicloComp block={box} />
        </ComponentContext.Provider>
      );

      const hostDiv = root.div.querySelector('div') as HTMLElement;
      expect(hostDiv.textContent).toContain('Healthy Child');
      expect(elementMap.getElements(box)).toContain(hostDiv);

      shouldThrow = true;
      await root.waitRender(
        <ComponentContext.Provider value={makeCtx(elementMap)}>
          <TicloComp key="rerender-throw" block={box} />
        </ComponentContext.Provider>
      );

      expect(root.div.textContent).toContain('Custom Boundary Title');
      expect(root.div.textContent).toContain('Custom Boundary Desc');
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('ui:image and ui:image-preview-group register ElementMap, forward outer addon props, and sync preview outputs', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const group = flow.createBlock('gallery');
    group.setValue('#is', 'react:div');

    const pg = group.createBlock('#-pg');
    pg.setValue('#is', 'ui:image-preview-group');
    pg.setValue('#optional', ['selectedIndexOutput', 'onOpenChange', 'onChange']);

    const tip = group.createBlock('#-tip');
    tip.setValue('#is', 'ui:tooltip');
    tip.setValue('title', 'Gallery Hint');

    group.setValue('#addon', ['#-pg', '#-tip']);
    group.setValue('#order', ['img1', 'img2']);

    const src1 =
      "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10'%3E%3Crect fill='red' width='10' height='10'/%3E%3C/svg%3E";
    const src2 =
      "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10'%3E%3Crect fill='blue' width='10' height='10'/%3E%3C/svg%3E";

    const img1 = group.createBlock('img1');
    img1.setValue('#is', 'ui:image');
    img1.setValue('src', src1);
    img1.setValue('alt', 'First');
    img1.setValue('width', 80);

    const img2 = group.createBlock('img2');
    img2.setValue('#is', 'ui:image');
    img2.setValue('src', src2);
    img2.setValue('alt', 'Second');
    img2.setValue('width', 80);

    const standalone = flow.createBlock('single');
    standalone.setValue('#is', 'ui:image');
    standalone.setValue('src', src1);
    standalone.setValue('alt', 'Standalone');
    standalone.setValue('preview', false);

    flow.applyChange();

    await root.waitRender(
      <ComponentContext.Provider value={makeCtx(elementMap)}>
        <div>
          <TicloComp block={group} />
          <TicloComp block={standalone} />
        </div>
      </ComponentContext.Provider>
    );

    const imageWrappers = root.div.querySelectorAll('.ant-image');
    expect(imageWrappers.length).toBe(3);
    expect(elementMap.getElements(img1)).toContain(imageWrappers[0]);
    expect(elementMap.getElements(img2)).toContain(imageWrappers[1]);
    expect(elementMap.getElements(standalone)).toContain(imageWrappers[2]);
    expect(elementMap.getElements(group).length).toBeGreaterThan(0);

    // Standalone image has preview disabled
    await act(async () => {
      (imageWrappers[2] as HTMLElement).click();
    });
    expect(document.body.querySelector('.ant-image-preview')).toBeNull();

    // Clicking second image opens PreviewGroup preview on the second image (not the first)
    await act(async () => {
      (imageWrappers[1] as HTMLElement).click();
    });
    flow.applyChange();
    expect(pg.getValue('open')).toBe(true);
    expect(pg.getValue('selectedIndex')).toBeUndefined();
    expect((pg.getValue('onOpenChange') as UiEvent).data?.open).toBe(true);
    await shouldHappen(() => document.body.querySelector<HTMLImageElement>('.ant-image-preview-img')?.src === src2);

    // Switching to previous image updates the preview image and selectedIndexOutput/onChange without forcing controlled selectedIndex
    await act(async () => {
      document.body.querySelector<HTMLButtonElement>('.ant-image-preview-switch-prev')?.click();
    });
    flow.applyChange();
    await shouldHappen(() => document.body.querySelector<HTMLImageElement>('.ant-image-preview-img')?.src === src1);
    expect(pg.getValue('selectedIndex')).toBeUndefined();
    expect(pg.getValue('selectedIndexOutput')).toBe(0);
    expect((pg.getValue('onChange') as UiEvent).data?.selectedIndex).toBe(0);

    // Close preview and click second image again — still opens at the clicked image
    await act(async () => {
      document.body.querySelector<HTMLButtonElement>('.ant-image-preview-close')?.click();
    });
    flow.applyChange();
    expect(pg.getValue('open')).toBe(false);

    await act(async () => {
      (imageWrappers[1] as HTMLElement).click();
    });
    flow.applyChange();
    expect(pg.getValue('open')).toBe(true);
    await shouldHappen(() => document.body.querySelector<HTMLImageElement>('.ant-image-preview-img')?.src === src2);

    // Close preview and click first image — opens at the first image
    await act(async () => {
      document.body.querySelector<HTMLButtonElement>('.ant-image-preview-close')?.click();
    });
    flow.applyChange();
    await act(async () => {
      (imageWrappers[0] as HTMLElement).click();
    });
    flow.applyChange();
    await shouldHappen(() => document.body.querySelector<HTMLImageElement>('.ant-image-preview-img')?.src === src1);

    // Close preview before testing controlled current
    await act(async () => {
      document.body.querySelector<HTMLButtonElement>('.ant-image-preview-close')?.click();
    });
    flow.applyChange();

    // Controlled selectedIndex: setting selectedIndex=1 and open=true opens at img2, and switching updates selectedIndex to 0
    pg.setValue('selectedIndex', 1);
    pg.setValue('open', true);
    flow.applyChange();
    await shouldHappen(() => document.body.querySelector<HTMLImageElement>('.ant-image-preview-img')?.src === src2);
    await act(async () => {
      document.body.querySelector<HTMLButtonElement>('.ant-image-preview-switch-prev')?.click();
    });
    flow.applyChange();
    expect(pg.getValue('selectedIndex')).toBe(0);
    await shouldHappen(() => document.body.querySelector<HTMLImageElement>('.ant-image-preview-img')?.src === src1);

    await act(async () => {
      document.body.querySelector<HTMLButtonElement>('.ant-image-preview-close')?.click();
    });
    flow.applyChange();

    // Standalone preview uses its configured previewOpen
    standalone.setValue('preview', true);
    standalone.setValue('previewOpen', true);
    flow.applyChange();
    await act(async () => {});
    expect(standalone.getValue('previewOpen')).toBe(true);
  });

  it('ui:modal respects closed default, footer: false, onOk/onCancel semantics, and revealChild', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const modal = flow.createBlock('modal');
    modal.setValue('#is', 'ui:modal');
    modal.setValue('#optional', ['onOk', 'onCancel']);
    modal.setValue('title', 'Confirm Modal');
    modal.setValue('okText', 'ProceedModal');
    modal.setValue('cancelText', 'AbortModal');
    modal.setValue('#order', ['bodyText']);
    const bodyText = modal.createBlock('bodyText');
    bodyText.setValue('#is', 'react:span');
    bodyText.setValue('content', 'Inner Modal Body');

    flow.applyChange();

    await root.waitRender(
      <ComponentContext.Provider value={makeCtx(elementMap)}>
        <TicloComp block={modal} />
      </ComponentContext.Provider>
    );

    expect(document.body.querySelector('.ant-modal')).toBeNull();

    // Open modal
    modal.setValue('open', true);
    flow.applyChange();
    await act(async () => {});

    expect(document.body.textContent).toContain('Confirm Modal');
    expect(document.body.textContent).toContain('Inner Modal Body');
    expect(elementMap.getElements(modal)[0]).toBeTruthy();

    // Clicking OK on unbound modal sets open to false and emits onOk
    const okBtn = [...document.body.querySelectorAll('button')].find((el) =>
      el.textContent?.includes('ProceedModal')
    ) as HTMLButtonElement;
    await act(async () => {
      okBtn.click();
    });
    flow.applyChange();
    const firstOk = modal.getValue('onOk');
    expect(modal.getValue('open')).toBe(false);
    expect((firstOk as UiEvent).type).toBe('ok');

    // Re-open modal before testing Cancel
    modal.setValue('open', true);
    flow.applyChange();
    await act(async () => {});

    // Clicking Cancel on unbound modal sets open to false
    const cancelBtn = [...document.body.querySelectorAll('button')].find((el) =>
      el.textContent?.includes('AbortModal')
    ) as HTMLButtonElement;
    await act(async () => {
      cancelBtn.click();
    });
    flow.applyChange();
    expect(modal.getValue('open')).toBe(false);
    expect((modal.getValue('onCancel') as UiEvent).type).toBe('cancel');

    // Bound open=true keeps modal open on OK and cancel click
    const openSrc = flow.createBlock('openSrc');
    openSrc.setValue('#value', true);
    modal.setBinding('open', '##.openSrc.#value');
    flow.applyChange();
    await act(async () => {});
    const okBtn2 = [...document.body.querySelectorAll('button')].find((el) =>
      el.textContent?.includes('ProceedModal')
    ) as HTMLButtonElement;
    await act(async () => {
      okBtn2.click();
    });
    flow.applyChange();
    expect(modal.getValue('open')).toBe(true);
    expect(document.body.querySelector('.ant-modal')).toBeTruthy();
    expect(modal.getValue('onOk')).not.toBe(firstOk);
    expect((modal.getValue('onOk') as UiEvent).type).toBe('ok');

    const cancelBtn2 = [...document.body.querySelectorAll('button')].find((el) =>
      el.textContent?.includes('AbortModal')
    ) as HTMLButtonElement;
    await act(async () => {
      cancelBtn2.click();
    });
    flow.applyChange();
    expect(modal.getValue('open')).toBe(true);

    // footer: false hides footer
    modal.setValue('footer', false);
    flow.applyChange();
    await act(async () => {});
    expect(document.body.querySelector('.ant-modal-footer')).toBeNull();

    // revealChild opens closed modal
    modal.setBinding('open', null);
    modal.setValue('open', false);
    flow.applyChange();
    await act(async () => {});
    await act(async () => {
      revealChild(modal, bodyText);
    });
    flow.applyChange();
    expect(modal.getValue('open')).toBe(true);
  });

  it('ui:drawer renders portal slots, emits onClose, and supports revealChild', async () => {
    const flow = new Flow();
    const drawer = flow.createBlock('drawer');
    drawer.setValue('#is', 'ui:drawer');
    drawer.setValue('#optional', ['onClose']);
    drawer.setValue('title', 'Side Drawer');
    drawer.setValue('extra', 'Drawer Extra');
    drawer.setValue('footer', 'Drawer Footer');
    drawer.setValue('content', 'Drawer Body');
    drawer.setValue('open', true);
    flow.applyChange();

    await root.waitRender(<TicloComp block={drawer} />);

    expect(document.body.textContent).toContain('Side Drawer');
    expect(document.body.textContent).toContain('Drawer Extra');
    expect(document.body.textContent).toContain('Drawer Footer');
    expect(document.body.textContent).toContain('Drawer Body');

    const closeBtn = document.body.querySelector('.ant-drawer-close') as HTMLButtonElement;
    await act(async () => {
      closeBtn.click();
    });
    flow.applyChange();
    expect(drawer.getValue('open')).toBe(false);
    expect((drawer.getValue('onClose') as UiEvent).type).toBe('close');

    await act(async () => {
      revealChild(drawer, drawer);
    });
    flow.applyChange();
    expect(drawer.getValue('open')).toBe(true);
  });

  it('ui:float-button, ui:float-button-group, and ui:back-top render, toggle, and emit click/open events', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const absContainer = flow.createBlock('abs');
    absContainer.setValue('#is', 'react:absolute');
    absContainer.setValue('#order', ['fb']);
    const fb = absContainer.createBlock('fb');
    fb.setValue('#is', 'ui:float-button');
    fb.setValue('#optional', ['onClick']);
    fb.setValue('content', 'FB');
    fb.setValue('shape', 'square');

    const grp = flow.createBlock('grp');
    grp.setValue('#is', 'ui:float-button-group');
    grp.setValue('shape', 'square');
    grp.setValue('trigger', 'click');
    grp.setValue('#order', ['childBtn']);
    const childBtn = grp.createBlock('childBtn');
    childBtn.setValue('#is', 'ui:float-button');
    childBtn.setValue('content', 'InnerFB');

    const backTop = flow.createBlock('bt');
    backTop.setValue('#is', 'ui:back-top');
    backTop.setValue('#optional', ['onClick']);
    backTop.setValue('visibilityHeight', 0);
    backTop.setValue('content', 'Top');

    flow.applyChange();

    await root.waitRender(
      <ComponentContext.Provider value={makeCtx(elementMap)}>
        <div>
          <TicloComp block={absContainer} />
          <TicloComp block={grp} />
          <TicloComp block={backTop} />
        </div>
      </ComponentContext.Provider>
    );

    const fbEl = elementMap.getElements(fb)[0] as HTMLElement;
    expect(fbEl).toBeTruthy();
    expect(fbEl.className).toContain('ticl-overlay');
    expect(getComputedStyle(fbEl).position).toBe('fixed');
    await act(async () => {
      fbEl.click();
    });
    flow.applyChange();
    expect((fb.getValue('onClick') as UiEvent).type).toBe('click');

    // FloatButton.Group trigger opens group
    const grpEl = elementMap.getElements(grp)[0] as HTMLElement;
    const triggerEl = grpEl.querySelector('.ant-float-btn') as HTMLElement;
    await act(async () => {
      triggerEl.click();
    });
    flow.applyChange();
    expect(grp.getValue('open')).toBe(true);

    // revealChild opens group
    grp.setValue('open', false);
    flow.applyChange();
    await act(async () => {
      revealChild(grp, childBtn);
    });
    flow.applyChange();
    expect(grp.getValue('open')).toBe(true);

    // BackTop renders when visibilityHeight is 0 and emits click
    const btEl = elementMap.getElements(backTop)[0] as HTMLElement;
    expect(btEl).toBeTruthy();
    await act(async () => {
      btEl.click();
    });
    flow.applyChange();
    expect((backTop.getValue('onClick') as UiEvent).type).toBe('click');
  });

  it('ui:watermark separates watermark content from #order children', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    const wm = flow.createBlock('wm');
    wm.setValue('#is', 'ui:watermark');
    wm.setValue('content', 'SECRET WATERMARK');
    wm.setValue('#order', ['body']);
    const body = wm.createBlock('body');
    body.setValue('#is', 'react:span');
    body.setValue('content', 'Protected Content');

    flow.applyChange();

    await root.waitRender(
      <ComponentContext.Provider value={makeCtx(elementMap)}>
        <TicloComp block={wm} />
      </ComponentContext.Provider>
    );

    const wmEl = elementMap.getElements(wm)[0] as HTMLElement;
    expect(wmEl).toBeTruthy();
    expect(wmEl.textContent).toContain('Protected Content');
    expect(wmEl.textContent).not.toContain('SECRET WATERMARK');
  });

  it('ui:carousel renders slides, dotPlacement, updates selectedIndex/activeKey/revealChild, and resolves string names', async () => {
    const carouselDesc = globalFunctions.getDesc('ui:carousel');
    expect(carouselDesc?.optional?.activeKey).toMatchObject({type: 'string', readonly: true});

    const flow = new Flow();
    const elementMap = new ElementMap();

    const carousel = flow.createBlock('carousel');
    carousel.setValue('#is', 'ui:carousel');
    carousel.setValue('#optional', ['activeKey', 'speed', 'afterChange']);
    carousel.setValue('dotPlacement', 'top');
    carousel.setValue('speed', 20);
    carousel.setValue('#order', ['s1', 's2', '1']);
    const s1 = carousel.createBlock('s1');
    s1.setValue('#is', 'react:div');
    s1.setValue('content', 'Slide One');
    const s2 = carousel.createBlock('s2');
    s2.setValue('#is', 'react:div');
    s2.setValue('content', 'Slide Two');
    const sNumeric = carousel.createBlock('1');
    sNumeric.setValue('#is', 'react:div');
    sNumeric.setValue('content', 'Slide Numeric');

    flow.applyChange();

    await root.waitRender(
      <ComponentContext.Provider value={makeCtx(elementMap)}>
        <TicloComp block={carousel} />
      </ComponentContext.Provider>
    );

    const carouselEl = elementMap.getElements(carousel)[0] as HTMLElement;
    expect(carouselEl).toBeTruthy();
    expect(carouselEl.textContent).toContain('Slide One');
    expect(carouselEl.textContent).toContain('Slide Two');
    expect(carouselEl.textContent).toContain('Slide Numeric');
    expect(carouselEl.querySelector('.slick-dots-top')).toBeTruthy();
    expect(carousel.getValue('activeKey')).toBe('s1');

    // String selectedIndex matches #order child name, including numeric string '1' (index 2, not 1)
    await act(async () => {
      carousel.updateValue('selectedIndex', '1');
      flow.applyChange();
    });
    const dots = carouselEl.querySelectorAll<HTMLButtonElement>('.slick-dots button');
    await vi.waitFor(() => expect(dots[2].parentElement.classList.contains('slick-active')).toBe(true));
    expect(carousel.getValue('activeKey')).toBe('1');

    // Unmatched string does not crash or change slide; revealChild switches to s2 and updates activeKey
    await act(async () => {
      carousel.updateValue('selectedIndex', 'missing');
      flow.applyChange();
    });
    expect(dots[2].parentElement.classList.contains('slick-active')).toBe(true);

    await act(async () => {
      revealChild(carousel, s2);
    });
    flow.applyChange();
    expect(carousel.getValue('selectedIndex')).toBe(1);
    expect(carousel.getValue('activeKey')).toBe('s2');
    await vi.waitFor(() => expect(dots[1].parentElement.classList.contains('slick-active')).toBe(true));
    await act(async () => dots[0].click());
    await vi.waitFor(() => expect(carousel.getValue('selectedIndex')).toBe(0));
    expect(carousel.getValue('activeKey')).toBe('s1');
    expect(flow.save().carousel).not.toHaveProperty('selectedIndex');

    flow.setValue('slide', 's2');
    carousel.setBinding('selectedIndex', '##.slide');
    await vi.waitFor(() => expect(dots[1].parentElement.classList.contains('slick-active')).toBe(true));
    expect(carousel.getValue('activeKey')).toBe('s2');
    const requestedSlide = carousel.waitNextValue(
      'afterChange',
      (event) => event instanceof UiEvent && event.data.selectedIndex === 0
    );
    await act(async () => dots[0].click());
    await requestedSlide;
    await vi.waitFor(() => expect(dots[1].parentElement.classList.contains('slick-active')).toBe(true));
    expect(carousel.getValue('selectedIndex')).toBe('s2');
    expect(carousel.getValue('activeKey')).toBe('s2');
  });

  it('ui:theme configures ConfigProvider token/algorithm/size/disabled/variant/direction/locale/renderEmpty/popupContainer/props and avoids unnecessary child renders', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();

    let renderCount = 0;
    let capturedToken: Record<string, unknown> = {};
    function Probe() {
      renderCount++;
      const {token} = antdTheme.useToken();
      capturedToken = token as unknown as Record<string, unknown>;
      const ctx = useContext(ComponentContext);
      expect(ctx).toBeTruthy();
      return <span className="probe-node">{String(token.colorPrimary)}</span>;
    }

    globalFunctions.addFactory(null, {name: 'theme-probe', tags: ['react-comp'], properties: []}, 'test', undefined, {
      meta: {[metaKey]: Probe},
    });

    const card = flow.createBlock('themed');
    card.setValue('#is', 'ui:card');

    const themeAddon = card.createBlock('#-theme');
    themeAddon.setValue('#is', 'ui:theme');
    themeAddon.setValue('#optional', ['popupContainer', 'renderEmpty', 'props']);
    themeAddon.setValue('algorithm', ['dark', 'compact']);
    themeAddon.setValue('colorPrimary', '#ff4d4f');
    themeAddon.setValue('borderRadius', 10);
    themeAddon.setValue('componentSize', 'small');
    themeAddon.setValue('componentDisabled', true);
    themeAddon.setValue('direction', 'rtl');
    themeAddon.setValue('locale', 'zh_CN');
    themeAddon.setValue('variant', 'filled');
    themeAddon.setValue('popupContainer', 'parent');
    themeAddon.setValue('renderEmpty', 'CustomEmptyText');
    themeAddon.setValue('props', {card: {variant: 'borderless'}});

    const tipAddon = card.createBlock('#-tip');
    tipAddon.setValue('#is', 'ui:tooltip');
    tipAddon.setValue('title', 'Themed Tip');

    card.setValue('#addon', ['#-theme', '#-tip']);
    card.setValue('#order', ['probe', 'btn', 'input', 'empty', 'select']);

    const probe = card.createBlock('probe');
    probe.setValue('#is', 'test:theme-probe');

    const btn = card.createBlock('btn');
    btn.setValue('#is', 'ui:button');
    btn.setValue('content', 'Btn');

    const input = card.createBlock('input');
    input.setValue('#is', 'ui:input');

    const empty = card.createBlock('empty');
    empty.setValue('#is', 'ui:empty');

    const select = card.createBlock('select');
    select.setValue('#is', 'ui:select');
    select.setValue('#optional', ['open']);
    select.setValue('disabled', false);
    select.setValue('options', []);

    flow.applyChange();

    await root.waitRender(
      <ComponentContext.Provider value={makeCtx(elementMap)}>
        <TicloComp block={card} />
      </ComponentContext.Provider>
    );

    const cardEl = elementMap.getElements(card)[0] as HTMLElement;
    expect(cardEl).toBeTruthy();
    // Dark algorithm transforms seed #ff4d4f -> #dc4446 and sets dark surface background
    expect(capturedToken.colorPrimary).toBe('#dc4446');
    expect(capturedToken.colorBgContainer).not.toBe('#ffffff');
    expect(capturedToken.borderRadius).toBe(10);
    expect(cardEl.className).toContain('ant-card-rtl');
    // ConfigProvider card: {variant: 'borderless'} omits ant-card-bordered
    expect(cardEl.className).not.toContain('ant-card-bordered');

    const innerBtn = root.div.querySelector('button') as HTMLButtonElement;
    expect(innerBtn.disabled).toBe(true);
    expect(innerBtn.className).toContain('ant-btn-sm');

    const inputEl = root.div.querySelector('.ant-input-affix-wrapper, .ant-input') as HTMLElement;
    expect(inputEl.className).toContain('ant-input-filled');

    // Empty consumes ConfigProvider zh_CN locale
    expect(root.div.textContent).toContain('暂无数据');

    // Popup container renders inside parent element when select opens, and consumes renderEmpty
    select.setValue('open', true);
    flow.applyChange();
    await act(async () => {});
    const selectDropdown = cardEl.querySelector('.ant-select-dropdown');
    expect(selectDropdown).toBeTruthy();
    expect(selectDropdown?.textContent).toContain('CustomEmptyText');

    // Custom locale registry API
    registerUiLocales({fr_CUSTOM: {locale: 'fr-custom'}});
    expect(getUiLocaleNames()).toContain('fr_CUSTOM');
    unregisterUiLocales(['fr_CUSTOM']);
    expect(getUiLocaleNames()).not.toContain('fr_CUSTOM');

    // Unrelated prop update on sibling block does not trigger unnecessary child re-render
    const rendersBeforeUnrelated = renderCount;
    btn.setValue('danger', true);
    flow.applyChange();
    await act(async () => {});
    expect(renderCount).toBe(rendersBeforeUnrelated);
  });

  it('ui:theme accepts JSON themeConfig with deep tokens/algorithms/components and merges explicit overrides without mutating input', async () => {
    const flow = new Flow();
    let capturedToken: Record<string, unknown> = {};
    function ConfigProbe() {
      const {token} = antdTheme.useToken();
      capturedToken = token as unknown as Record<string, unknown>;
      return <span className="cfg-probe">{String(token.colorPrimary)}</span>;
    }

    globalFunctions.addFactory(
      null,
      {name: 'theme-cfg-probe', tags: ['react-comp'], properties: []},
      'test',
      undefined,
      {meta: {[metaKey]: ConfigProbe}}
    );

    const rawInput = {
      algorithm: ['dark', 'compact'],
      token: {
        colorPrimary: '#722ed1',
        borderRadius: 4,
      },
      components: {
        Button: {
          algorithm: 'compact',
          borderRadius: 12,
        },
      },
    };
    const inputSnapshot = JSON.stringify(rawInput);

    const box = flow.createBlock('box');
    box.setValue('#is', 'react:div');

    const themeAddon = box.createBlock('#-theme');
    themeAddon.setValue('#is', 'ui:theme');
    themeAddon.setValue('themeConfig', rawInput);
    themeAddon.setValue('borderRadius', 14);

    box.setValue('#addon', ['#-theme']);
    box.setValue('#order', ['probe', 'btn']);
    const probe = box.createBlock('probe');
    probe.setValue('#is', 'test:theme-cfg-probe');
    const btn = box.createBlock('btn');
    btn.setValue('#is', 'ui:button');
    btn.setValue('content', 'Deep');

    flow.applyChange();

    await root.waitRender(<TicloComp block={box} />);

    // Input JSON must remain untouched (algorithm strings/components not mutated in place)
    expect(JSON.stringify(rawInput)).toBe(inputSnapshot);
    // Explicit borderRadius overrides themeConfig.token.borderRadius while preserving themeConfig.token.colorPrimary + dark algorithm
    expect(capturedToken.borderRadius).toBe(14);
    expect(capturedToken.colorBgContainer).not.toBe('#ffffff');
    expect(capturedToken.colorPrimary).not.toBe('#1677ff');

    // Explicit themeConfig removal/change still works cleanly
    themeAddon.setValue('algorithm', 'default');
    flow.applyChange();
    await act(async () => {});
    expect(capturedToken.colorPrimary).toBe('#722ed1');
  });

  it('custom worker returning ui:modal inherits react-overlay tag', () => {
    const workerFlow = new Flow();
    workerFlow.load({
      'modal': {'#is': 'ui:modal'},
      '#outputs': {'#is': '', '~#return': '##.modal'},
    });
    const saved = WorkerFunctionGen.applyChangeToFunc(workerFlow, 'test:modal-worker') as DataMap | null;
    const desc = saved?.['#desc'] as {tags?: string[]} | undefined;
    expect(desc?.tags).toContain('react-comp');
    expect(desc?.tags).toContain('react-overlay');
  });
});
