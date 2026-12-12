import {expect, vi} from 'vitest';
import {page, userEvent} from 'vitest/browser';
import React from 'react';
import {DragState} from 'rc-dock';
import {Block, Root, type FunctionDesc, type PropDesc, type PropGroupDesc} from '@ticlo/core';
import {destroyLastLocalConnection, makeLocalConnection} from '@ticlo/core/connect/LocalConnection.ts';
import {shouldHappen} from '@ticlo/core/util/test-util.ts';
import '../../../core/functions/math/Arithmetic.ts';
import '../../../ui/index.ts';
import {initEditor} from '../../index.ts';
import {PropertyEditor} from '../PropertyEditor.tsx';
import {PropertyList} from '../PropertyList.tsx';
import {EditPolicyProvider} from '../../component/EditPolicyContext.tsx';
import {loadTemplate, removeLastTemplate} from '../../util/test-util.ts';

function getPropertyRow(div: HTMLElement, ...labels: string[]): HTMLElement | null {
  for (const row of div.querySelectorAll<HTMLElement>('.ticl-e-property')) {
    const nameEl = row.querySelector(':scope > .ticl-e-property-name');
    const text = nameEl?.textContent;
    if (text && labels.includes(text)) return row;
  }
  return null;
}

describe('PropertyEditor Block Slots', function () {
  beforeEach(async function () {
    await initEditor();
  });

  afterEach(function () {
    removeLastTemplate();
    destroyLastLocalConnection();
    Root.instance.deleteValue('BlockSlotTest');
  });

  it('creates a direct child block on block slot drop, displays child function, and uses gray solid expand icon', async function () {
    const flow = Root.instance.addFlow('BlockSlotTest', {
      btn: {'#is': 'ui:button'},
    });
    const [, conn] = makeLocalConnection(Root.instance);
    const btnDesc = (await shouldHappen(() => conn.watchDesc('ui:button'))) as FunctionDesc;
    const uiIconDesc = (await shouldHappen(() => conn.watchDesc('ui:icon'))) as FunctionDesc;
    await shouldHappen(() => conn.watchDesc('ui:tag'));
    await shouldHappen(() => conn.watchDesc('add'));
    const iconProp = btnDesc.properties.find(
      (p: PropDesc | PropGroupDesc): p is PropDesc => 'name' in p && p.name === 'icon'
    );

    let editor: PropertyEditor;
    const [, div] = loadTemplate(
      <PropertyEditor
        ref={(v) => {
          editor = v;
        }}
        conn={conn}
        paths={['BlockSlotTest.btn']}
        name="icon"
        funcDesc={btnDesc}
        propDesc={iconProp}
      />,
      'editor'
    );

    const iconRow = (await shouldHappen(() => div.querySelector('.ticl-e-property'))) as HTMLElement;
    await shouldHappen(() => iconRow.querySelector('.ticl-e-type-editor'));
    expect(iconRow.querySelector('.ticl-e-tree-arr-expand')).toBeNull();

    // Drop on icon PropertyEditor with ui:icon blockData creates direct child Block at btn.icon.
    const drag = new DragState(null, {dragType: 'left'} as any, true);
    try {
      drag.setData({blockData: {'#is': 'ui:icon', 'name': 'star'}, functionDesc: uiIconDesc}, conn.getBaseConn());
      editor.onDragOver(drag);
      expect(drag.rejected).toBe(false);
      editor.onDrop(drag);
    } finally {
      drag.setData({}, conn.getBaseConn());
    }

    await shouldHappen(() => flow.queryValue('btn.icon') instanceof Block);
    expect(flow.queryValue('btn.~icon')).toBeUndefined();
    expect(flow.queryValue('btn.icon.#is')).toBe('ui:icon');
    expect(flow.queryValue('btn.icon.name')).toBe('star');

    // Auto-expanded with gray solid child arrow and child PropertyList hiding #is.
    const expandIcon = await shouldHappen(() =>
      iconRow.querySelector(':scope > .ticl-e-tree-arr-expand.ticl-e-tree-arr-child')
    );
    expect(expandIcon).not.toBeNull();
    const childList = await shouldHappen(() =>
      iconRow.querySelector(':scope > .ticl-e-property-list.ticl-e-property-list-child')
    );
    expect(childList).not.toBeNull();
    expect(getPropertyRow(childList as HTMLElement, '#is', 'Function')).toBeNull();
    expect(
      childList.querySelector(':scope > .ticl-e-property > .ticl-e-property-value .ticl-e-type-editor')
    ).toBeNull();
    expect(getPropertyRow(childList as HTMLElement, 'name', 'Name')).not.toBeNull();

    // Parent row displays the child block's function id in BlockEditor -> FunctionEditor.
    const funcEditor = (await shouldHappen(() =>
      iconRow.querySelector(':scope > .ticl-e-property-value .ticl-e-type-editor')
    )) as HTMLElement;
    const funcInput = (await shouldHappen(() => funcEditor.querySelector('input'))) as HTMLInputElement;
    expect(funcInput.value).toBe('ui:icon');
    const funcLocator = page.elementLocator(funcEditor).getByRole('textbox').first();

    // Non-matching function change via BlockEditor is ignored.
    await userEvent.fill(funcLocator, 'add');
    await userEvent.keyboard('{Enter}');
    expect(flow.queryValue('btn.icon.#is')).toBe('ui:icon');

    // Changing function via BlockEditor updates btn.icon.#is.
    await userEvent.fill(funcLocator, 'ui:tag');
    await userEvent.keyboard('{Enter}');
    await shouldHappen(() => flow.queryValue('btn.icon.#is') === 'ui:tag');
    await shouldHappen(() => {
      const list = iconRow.querySelector(':scope > .ticl-e-property-list.ticl-e-property-list-child') as HTMLElement;
      return list && getPropertyRow(list, 'closable', 'Closable') != null;
    });

    // Clearing via BlockEditor deletes the direct child block and collapses child list.
    await userEvent.fill(funcLocator, '');
    await userEvent.keyboard('{Enter}');
    await shouldHappen(() => flow.queryValue('btn.icon') === undefined);
    await shouldHappen(() => !iconRow.querySelector(':scope > .ticl-e-property-list'));
  });

  it('distinguishes child block slots from binding blocks on any-with-block properties and enforces EditPolicy', async function () {
    const flow = Root.instance.addFlow('BlockSlotTest', {
      card: {'#is': 'ui:card', 'title': 'Hello'},
    });
    const [, baseConn] = makeLocalConnection(Root.instance);
    const cardDesc = (await shouldHappen(() => baseConn.watchDesc('ui:card'))) as FunctionDesc;
    const uiTagDesc = (await shouldHappen(() => baseConn.watchDesc('ui:tag'))) as FunctionDesc;
    const uiIconDesc = (await shouldHappen(() => baseConn.watchDesc('ui:icon'))) as FunctionDesc;
    const addDesc = (await shouldHappen(() => baseConn.watchDesc('add'))) as FunctionDesc;
    const titleProp = cardDesc.properties.find(
      (p: PropDesc | PropGroupDesc): p is PropDesc => 'name' in p && p.name === 'title'
    );
    const extraProp = cardDesc.properties.find(
      (p: PropDesc | PropGroupDesc): p is PropDesc => 'name' in p && p.name === 'extra'
    );

    let titleEditor: PropertyEditor;
    let extraEditor: PropertyEditor;
    const [, div] = loadTemplate(
      <div>
        <PropertyEditor
          ref={(v) => {
            titleEditor = v;
          }}
          conn={baseConn}
          paths={['BlockSlotTest.card']}
          name="title"
          funcDesc={cardDesc}
          propDesc={titleProp}
        />
        <PropertyEditor
          ref={(v) => {
            extraEditor = v;
          }}
          conn={baseConn}
          paths={['BlockSlotTest.card']}
          name="extra"
          funcDesc={cardDesc}
          propDesc={extraProp}
        />
      </div>,
      'editor'
    );

    const titleRow = await shouldHappen(() => getPropertyRow(div, 'title', 'Title'));
    await shouldHappen(() => titleRow.querySelector('textarea'));

    // Dragging a logic function with #output (add) creates a binding block ~title with blue hollow arrow.
    const addDrag = new DragState(null, {dragType: 'left'} as any, true);
    try {
      addDrag.setData({blockData: {'#is': 'add'}, functionDesc: addDesc}, baseConn.getBaseConn());
      titleEditor.onDragOver(addDrag);
      expect(addDrag.rejected).toBe(false);
      titleEditor.onDrop(addDrag);
    } finally {
      addDrag.setData({}, baseConn.getBaseConn());
    }

    await shouldHappen(() => flow.queryValue('card.~title') instanceof Block);
    await shouldHappen(() => {
      const arrow = titleRow.querySelector(':scope > .ticl-e-tree-arr-expand');
      return arrow != null && !arrow.classList.contains('ticl-e-tree-arr-child');
    });
    const subList = (await shouldHappen(() => titleRow.querySelector(':scope > .ticl-e-property-list'))) as HTMLElement;
    expect(subList.classList.contains('ticl-e-property-list-child')).toBe(false);
    await shouldHappen(() => getPropertyRow(subList, '#is', 'Function') != null);

    // Dragging a matching react-comp (ui:tag) onto extra creates a direct child block at card.extra
    // and switches DynamicEditor to BlockEditor.
    const extraRow = (await shouldHappen(() => getPropertyRow(div, 'extra', 'Extra'))) as HTMLElement;
    const tagDrag = new DragState(null, {dragType: 'left'} as any, true);
    try {
      tagDrag.setData(
        {blockData: {'#is': 'ui:tag', 'content': 'New'}, functionDesc: uiTagDesc},
        baseConn.getBaseConn()
      );
      extraEditor.onDragOver(tagDrag);
      expect(tagDrag.rejected).toBe(false);
      extraEditor.onDrop(tagDrag);
    } finally {
      tagDrag.setData({}, baseConn.getBaseConn());
    }

    await shouldHappen(() => flow.queryValue('card.extra') instanceof Block);
    expect(flow.queryValue('card.~extra')).toBeUndefined();
    await shouldHappen(() => extraRow.querySelector(':scope > .ticl-e-tree-arr-expand.ticl-e-tree-arr-child'));
    await shouldHappen(() => extraRow.querySelector(':scope > .ticl-e-property-value .ticl-e-type-editor'));

    // EditPolicy denying createBlock rejects blockData drop on slot.
    removeLastTemplate();
    flow.createBlock('btn').setValue('#is', 'ui:button');
    const btnDesc = (await shouldHappen(() => baseConn.watchDesc('ui:button'))) as FunctionDesc;
    const iconProp = btnDesc.properties.find(
      (p: PropDesc | PropGroupDesc): p is PropDesc => 'name' in p && p.name === 'icon'
    );
    const denyConn = baseConn.withPolicy({allowCreateBlock: false});
    const addBlockSpy = vi.spyOn(denyConn, 'addBlock');
    let denyEditor: PropertyEditor;
    loadTemplate(
      <EditPolicyProvider conn={denyConn}>
        <PropertyEditor
          ref={(v) => {
            denyEditor = v;
          }}
          conn={denyConn}
          paths={['BlockSlotTest.btn']}
          name="icon"
          funcDesc={btnDesc}
          propDesc={iconProp}
        />
      </EditPolicyProvider>,
      'editor'
    );
    await shouldHappen(() => denyEditor != null);
    const denyDrag = new DragState(null, {dragType: 'left'} as any, true);
    try {
      denyDrag.setData({blockData: {'#is': 'ui:icon'}, functionDesc: uiIconDesc}, denyConn.getBaseConn());
      denyEditor.onDragOver(denyDrag);
      expect(denyDrag.rejected).toBe(true);
      expect(addBlockSpy).not.toHaveBeenCalled();
    } finally {
      denyDrag.setData({}, denyConn.getBaseConn());
      addBlockSpy.mockRestore();
    }
  });

  it('uses react:create-array for ui:card actions and defaults item slots to react-comp BlockEditor', async function () {
    const flow = Root.instance.addFlow('BlockSlotTest', {
      card: {
        '#is': 'ui:card',
        '#optional': ['actions'],
      },
      arr: {
        '#is': 'react:create-array',
      },
    });
    const [, conn] = makeLocalConnection(Root.instance);
    const cardDesc = (await shouldHappen(() => conn.watchDesc('ui:card'))) as FunctionDesc;
    const actionsProp = cardDesc.optional?.actions;
    expect(actionsProp).toMatchObject({
      name: 'actions',
      type: 'array',
      create: 'react:create-array',
      disableObjectTools: true,
    });

    // Clicking the create button on ui:card actions creates ~actions with react:create-array.
    const [, div] = loadTemplate(<PropertyList conn={conn} paths={['BlockSlotTest.card']} />, 'editor');
    const createBtn = await shouldHappen(() =>
      Array.from(div.querySelectorAll('button')).find((b) => b.textContent?.includes('create-array'))
    );
    await userEvent.click(page.elementLocator(createBtn));
    await shouldHappen(() => flow.queryValue('card.~actions.#is') === 'react:create-array');

    // react:create-array group item 0 defaults to BlockEditor restricted to react-comp tags.
    removeLastTemplate();
    const [, arrDiv] = loadTemplate(<PropertyList conn={conn} paths={['BlockSlotTest.arr']} />, 'editor');
    const itemRow = (await shouldHappen(() => getPropertyRow(arrDiv, '0', 'Children 0'))) as HTMLElement;
    const typeInput = await shouldHappen(() => itemRow.querySelector<HTMLInputElement>('.ticl-e-type-editor input'));
    expect(typeInput).toBeInstanceOf(HTMLInputElement);
    await userEvent.click(page.elementLocator(typeInput));
    await userEvent.fill(page.elementLocator(typeInput), 'ui:icon');
    await userEvent.keyboard('{Enter}');
    await shouldHappen(() => (flow.queryValue('arr.0') as Block)?.getValue('#is') === 'ui:icon');
  });
});
