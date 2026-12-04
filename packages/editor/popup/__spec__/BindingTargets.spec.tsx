import React, {useState} from 'react';
import {simulate} from 'simulate-event';
import {Root} from '@ticlo/core';
import {makeLocalConnection, destroyLastLocalConnection} from '@ticlo/core/connect/LocalConnection.ts';
import {shouldHappen} from '@ticlo/core/util/test-util.ts';
import {initEditor, BlockStage, PropertyList} from '../../index.ts';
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
      item.click();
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
});
