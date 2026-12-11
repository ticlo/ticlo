import {expect, vi} from 'vitest';
import {simulate} from 'simulate-event';
import React from 'react';
import {removeLastTemplate, loadTemplate, querySingle, expandDocumentBody} from '../../../util/test-util.ts';
import {initEditor} from '../../../index.ts';
import {WorkerEditor} from '../WorkerEditor.tsx';
import {TicloLayoutContextType} from '../../../component/LayoutContext.ts';
import {shouldHappen} from '@ticlo/core/util/test-util.ts';
import type {PropDesc} from '@ticlo/core';
import {blankFuncDesc} from '@ticlo/core';
import {makeLocalConnection, destroyLastLocalConnection} from '@ticlo/core/connect/LocalConnection.ts';
import {Root} from '@ticlo/core';
import {FlowEditor} from '@ticlo/core/worker/FlowEditor.ts';
import {WorkerFunctionGen} from '@ticlo/core/worker/WorkerFunctionGen.ts';
import {Library} from '@ticlo/core/block/Library.ts';

describe('WorkerEditor', function () {
  beforeEach(async function () {
    expandDocumentBody();
    await initEditor();
  });

  afterEach(function () {
    removeLastTemplate();
  });

  it('expand type editor', async function () {
    WorkerFunctionGen.registerType({'#is': ''}, {name: 'class1'}, '+WorkerEditor');

    const [server, client] = makeLocalConnection(Root.instance, true);

    let value: string = null;
    const onChange = (v: string) => {
      value = v;
    };
    const desc: PropDesc = {name: '', type: 'type'};
    const [component, div] = loadTemplate(
      <WorkerEditor value="" conn={client} funcDesc={blankFuncDesc} desc={desc} onChange={onChange} />,
      'editor'
    );

    await shouldHappen(() => div.querySelector('.anticon-down'));
    simulate(div.querySelector('.anticon-down'), 'click');

    await shouldHappen(() => querySingle("//div.ticl-e-tree-type/span[text()='+WorkerEditor']", document.body));

    window.onerror = function (e) {};
    simulate(
      querySingle("//div.ticl-e-tree-type/span[text()='+WorkerEditor']/../div.ticl-e-tree-arr", document.body),
      'click'
    );

    await shouldHappen(() => querySingle("//div.ticl-e-func-view/span[text()='class1']", document.body));

    simulate(querySingle("//div.ticl-e-func-view/span[text()='class1']/..", document.body), 'click');

    await shouldHappen(() => value === '+WorkerEditor::class1');

    client.destroy();

    Library.delete('+WorkerEditor::class1');
  });

  it('awaits conn.editWorker and prefers editWorker over editFlow before opening', async function () {
    const flowPath = 'WorkerEditorEditFlow';
    const flow = Root.instance.addFlow(flowPath, {
      host: {'#is': 'worker', 'use': ':my-worker'},
    });
    WorkerFunctionGen.registerType(
      {'#is': '', '#main': {'#is': 'add'}},
      {id: ':my-worker', name: 'my-worker'},
      undefined,
      flow.getFuncModule()
    );
    const [, client] = makeLocalConnection(Root.instance, true);
    const desc: PropDesc = {name: 'use', type: 'worker'};

    let seenEditorReady = false;
    const editWorker = vi.fn((path: string) => {
      const editorFlow = Root.instance.queryValue(path);
      seenEditorReady = editorFlow instanceof FlowEditor && editorFlow.queryValue('#main.#is') === 'add';
    });
    const editFlow = vi.fn();

    try {
      const [, div] = loadTemplate(
        <TicloLayoutContextType.Provider value={{editWorker, editFlow}}>
          <WorkerEditor
            value=":my-worker"
            keys={[`${flowPath}.host`]}
            conn={client}
            funcDesc={blankFuncDesc}
            desc={desc}
            onChange={() => {}}
          />
        </TicloLayoutContextType.Provider>,
        'editor'
      );

      const editBtn = await shouldHappen(() => div.querySelector<HTMLButtonElement>('button:has(.anticon-edit)'));
      simulate(editBtn, 'click');

      await shouldHappen(() => editWorker.mock.calls.length === 1);
      expect(editFlow).not.toHaveBeenCalled();
      expect(editWorker.mock.calls[0][0]).toBe(`${flowPath}.host.#edit-use`);
      expect(seenEditorReady).toBe(true);

      removeLastTemplate();

      // Falls back to editFlow when editWorker is not provided.
      const [, divFallback] = loadTemplate(
        <TicloLayoutContextType.Provider value={{editFlow}}>
          <WorkerEditor
            value=":my-worker"
            keys={[`${flowPath}.host`]}
            conn={client}
            funcDesc={blankFuncDesc}
            desc={desc}
            onChange={() => {}}
          />
        </TicloLayoutContextType.Provider>,
        'editor'
      );

      const fallbackBtn = await shouldHappen(() =>
        divFallback.querySelector<HTMLButtonElement>('button:has(.anticon-edit)')
      );
      simulate(fallbackBtn, 'click');

      await shouldHappen(() => editFlow.mock.calls.length === 1);
      expect(editFlow.mock.calls[0][0]).toBe(`${flowPath}.host.#edit-use`);
    } finally {
      removeLastTemplate();
      destroyLastLocalConnection();
      Root.instance.deleteValue(flowPath);
    }
  });
});
