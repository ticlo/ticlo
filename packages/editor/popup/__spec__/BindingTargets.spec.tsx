import React, {useState} from 'react';
import {userEvent} from 'vitest/browser';
import {simulate} from 'simulate-event';
import {Root} from '@ticlo/core';
import {makeLocalConnection, destroyLastLocalConnection} from '@ticlo/core/connect/LocalConnection.ts';
import {shouldHappen} from '@ticlo/core/util/test-util.ts';
import {initEditor, BlockStage, PropertyList} from '../../index.ts';
import {EditPolicyProvider} from '../../component/EditPolicyContext.tsx';
import {TicloApp} from '../../component/TicloApp.tsx';
import {loadTemplate, removeLastTemplate} from '../../util/test-util.ts';

describe('Binding Targets menu', () => {
  const path = 'BindingTargetsTest';
  afterEach(() => {
    removeLastTemplate();
    destroyLastLocalConnection();
    Root.instance.deleteValue(path);
  });

  it('loads targets on demand, selects a visible sibling, and opens the layer containing an addon footer', async () => {
    await initEditor();
    Root.instance.addFlow(path, {
      source: {'#is': '', '#custom': [{name: 'value', type: 'number'}], 'value': 42},
      sibling: {'#is': 'add', '~0': '##.source.value', '#label': 'Total'},
      layer: {
        '#is': '',
        'host': {'#is': 'add', '#addon': ['#-log'], '#-log': {'#is': 'log', '~input': '#flow.source.value'}},
      },
    });
    const [, conn] = makeLocalConnection(Root.instance);
    const query = vi.spyOn(conn, 'getBindingTargets');
    const onSelect = vi.fn();
    const open = vi.fn();
    function App() {
      const [layer, setLayer] = useState(path);
      return (
        <TicloApp
          value={{
            editFlow: (next) => {
              open(next);
              setLayer(next);
            },
          }}
        >
          <BlockStage key={layer} conn={conn} basePath={layer} onSelect={onSelect} />
          <PropertyList conn={conn} paths={[`${path}.source`]} />
        </TicloApp>
      );
    }
    const [, div] = loadTemplate(<App />, 'editor');
    const source = await shouldHappen(() =>
      [...div.querySelectorAll('.ticl-e-property-name.drag-initiator')].find((el) => el.textContent === 'value')
    );
    async function targets() {
      simulate(source, 'contextmenu', {button: 2});
      const item = await shouldHappen(() =>
        [
          ...document.querySelectorAll<HTMLElement>(
            '.ticl-e-dropdown:not(.ticl-e-dropdown-hidden) .ticl-e-dropdown-menu-item'
          ),
        ].find((el) => el.textContent === 'Binding Targets')
      );
      await userEvent.click(item);
      return shouldHappen(
        () => document.querySelectorAll<HTMLButtonElement>('.ticl-e-binding-target button').length === 2
      );
    }
    expect(query).not.toHaveBeenCalled();
    await targets();
    const row = (field: string) =>
      document.querySelector<HTMLElement>(`.ticl-e-binding-target[title="${path}.${field}"]`);
    await shouldHappen(() => row('sibling.0')?.textContent.includes('Total.0'));
    row('sibling.0').querySelector('button').click();
    await shouldHappen(() => onSelect.mock.lastCall?.[0][0] === `${path}.sibling`);
    expect(open).not.toHaveBeenCalled();
    await targets();
    row('layer.host.#-log.input').querySelector('button').click();
    await shouldHappen(() => div.querySelector('.ticl-e-block-addon-selected[data-addon="#-log"]'));
    expect(onSelect.mock.lastCall[0]).toEqual([`${path}.layer.host.#-log`]);
    expect(open.mock.calls).toEqual([[`${path}.layer`]]);
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('navigates to binding source, unbinds from input suffix, and respects readonly policy', async () => {
    await initEditor();
    Root.instance.addFlow(path, {
      source: {'#is': '', '#custom': [{name: 'value', type: 'number'}], 'value': 42},
      sibling: {'#is': 'add', '~0': '##.source.value'},
      layer: {
        '#is': '',
        'host': {'#is': 'add', '#addon': ['#-log'], '#-log': {'#is': 'log', '~message': '#flow.source.value'}},
      },
    });
    const [, conn] = makeLocalConnection(Root.instance);
    const querySource = vi.spyOn(conn, 'getBindingSource');
    const onSelect = vi.fn();
    const open = vi.fn();
    let setTarget: (next: string[]) => void;
    let setLayerView: (next: string) => void;
    let setReadonly: (readonly: boolean) => void;
    function App() {
      const [layer, setLayer] = useState(path);
      const [selected, setSelected] = useState([`${path}.sibling`]);
      const [readonly, updateReadonly] = useState(false);
      setTarget = setSelected;
      setLayerView = setLayer;
      setReadonly = updateReadonly;
      const activeConn = readonly ? conn.withPolicy({readonly: true}) : conn;
      return (
        <TicloApp
          value={{
            editFlow: (next) => {
              open(next);
              setLayer(next);
            },
          }}
        >
          <EditPolicyProvider conn={activeConn}>
            <BlockStage key={layer} conn={activeConn} basePath={layer} onSelect={onSelect} />
            <PropertyList conn={activeConn} paths={selected} />
          </EditPolicyProvider>
        </TicloApp>
      );
    }
    const [, div] = loadTemplate(<App />, 'editor');
    const openPropMenu = async (propName: string): Promise<HTMLElement> => {
      const prop = await shouldHappen(() =>
        [...div.querySelectorAll('.ticl-e-property-name.drag-initiator')].find((el) => el.textContent === propName)
      );
      simulate(prop, 'contextmenu', {button: 2});
      return shouldHappen(() => document.querySelector<HTMLElement>('.ticl-e-dropdown:not(.ticl-e-dropdown-hidden)'));
    };

    let menu = await openPropMenu('0');
    const searchBtn = () => menu.querySelector<HTMLButtonElement>('.anticon-search')?.closest('button');
    const deleteBtn = () =>
      menu.querySelector<HTMLButtonElement>('.ant-input-clear-icon:not(.ant-input-clear-icon-hidden)');
    const bindingInput = () => menu.querySelector<HTMLInputElement>('input.ant-input');

    expect(searchBtn()).toBeTruthy();
    expect(deleteBtn()).toBeTruthy();
    expect(bindingInput().value).toBe('##.source.value');
    expect(querySource).not.toHaveBeenCalled();

    searchBtn().click();
    await shouldHappen(() => onSelect.mock.lastCall?.[0][0] === `${path}.source`);
    expect(querySource).toHaveBeenCalledWith(`${path}.sibling.0`);
    expect(open).not.toHaveBeenCalled();
    await shouldHappen(() => !document.querySelector('.ticl-e-dropdown:not(.ticl-e-dropdown-hidden)'));

    setLayerView(`${path}.layer`);
    setTarget([`${path}.layer.host.#-log`]);
    menu = await openPropMenu('message');
    await shouldHappen(() => bindingInput()?.value === '#flow.source.value');
    searchBtn().click();
    await shouldHappen(() => open.mock.lastCall?.[0] === path);
    await shouldHappen(() => onSelect.mock.lastCall?.[0][0] === `${path}.source`);

    setTarget([`${path}.sibling`]);
    menu = await openPropMenu('0');
    await shouldHappen(() => bindingInput()?.value === '##.source.value');
    deleteBtn().click();
    await shouldHappen(() => !Root.instance.queryProperty(`${path}.sibling.0`)?._bindingPath);
    await shouldHappen(() => bindingInput().value === '' && !deleteBtn() && !searchBtn());

    const input = bindingInput();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '##.source.value');
    input.dispatchEvent(new Event('input', {bubbles: true}));
    simulate(input, 'keydown', {key: 'Enter', code: 'Enter'});
    await shouldHappen(() => Root.instance.queryProperty(`${path}.sibling.0`)?._bindingPath === '##.source.value');
    await shouldHappen(() => Boolean(deleteBtn()) && Boolean(searchBtn()));

    document.body.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}));
    await shouldHappen(() => !document.querySelector('.ticl-e-dropdown:not(.ticl-e-dropdown-hidden)'));
    setReadonly(true);
    onSelect.mockClear();
    menu = await openPropMenu('0');
    await shouldHappen(() => bindingInput()?.disabled);
    expect(deleteBtn()).toBeFalsy();
    expect(searchBtn()).toBeTruthy();
    expect(searchBtn().disabled).toBe(false);
    searchBtn().click();
    await shouldHappen(() => onSelect.mock.lastCall?.[0][0] === `${path}.source`);
  });
});
