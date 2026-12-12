import {expect, vi} from 'vitest';
import {simulate} from 'simulate-event';
import React from 'react';
import {blankFuncDesc, Root, type PropDesc} from '@ticlo/core';
import {destroyLastLocalConnection, makeLocalConnection} from '@ticlo/core/connect/LocalConnection.ts';
import {shouldHappen} from '@ticlo/core/util/test-util.ts';
import {initEditor} from '../../../index.ts';
import {EventEditor} from '../EventEditor.tsx';
import {loadTemplate, removeLastTemplate} from '../../../util/test-util.ts';
import '@ticlo/ui';

describe('EventEditor', function () {
  beforeEach(async function () {
    await initEditor();
  });

  afterEach(function () {
    removeLastTemplate();
    destroyLastLocalConnection();
  });

  it('calls callFunction for #call event properties', async function () {
    const flow = Root.instance.addFlow('EventEditorCallTest', {
      a: {'#is': 'add', '#mode': 'onCall', '0': 1, '1': 2},
    });
    const [, conn] = makeLocalConnection(Root.instance);
    const callSpy = vi.spyOn(conn, 'callFunction');
    const desc: PropDesc = {name: '#call', type: 'event'};

    try {
      const [, div] = loadTemplate(
        <EventEditor
          conn={conn}
          keys={['EventEditorCallTest.a']}
          name="#call"
          value={undefined}
          funcDesc={blankFuncDesc}
          desc={desc}
          onChange={() => {}}
        />,
        'editor'
      );

      await shouldHappen(() => div.querySelector('button'));
      simulate(div.querySelector('button'), 'click');

      expect(callSpy).toHaveBeenCalledWith('EventEditorCallTest.a');
      await shouldHappen(() => flow.queryValue('a.#output') === 3);
    } finally {
      Root.instance.deleteValue('EventEditorCallTest');
    }
  });

  it('updates non-#call event properties without clearing bindings or mutating saved open state', async function () {
    const flow = Root.instance.addFlow('EventEditorTriggerTest', {
      btn: {'#is': 'ui:button'},
      modal: {'#is': 'ui:modal', '~show': '##.btn.onClick'},
    });
    const [, conn] = makeLocalConnection(Root.instance);
    const updateSpy = vi.spyOn(conn, 'updateValue');
    const callSpy = vi.spyOn(conn, 'callFunction');
    const showDesc: PropDesc = {name: 'show', type: 'event'};
    const hideDesc: PropDesc = {name: 'hide', type: 'event'};

    try {
      const [, showDiv] = loadTemplate(
        <EventEditor
          conn={conn}
          keys={['EventEditorTriggerTest.modal']}
          name="show"
          value={undefined}
          funcDesc={blankFuncDesc}
          desc={showDesc}
          locked={true}
          onChange={() => {}}
        />,
        'editor'
      );

      await shouldHappen(() => showDiv.querySelector('button'));
      simulate(showDiv.querySelector('button'), 'click');

      expect(callSpy).not.toHaveBeenCalled();
      expect(updateSpy).toHaveBeenCalledWith('EventEditorTriggerTest.modal.show', {}, true);
      await shouldHappen(() => flow.queryValue('modal.open') === true);
      expect(flow.queryProperty('modal.show')?._bindingPath).toBe('##.btn.onClick');
      expect((flow.save().modal as Record<string, unknown>).open).toBeUndefined();

      removeLastTemplate();

      const [, hideDiv] = loadTemplate(
        <EventEditor
          conn={conn}
          keys={['EventEditorTriggerTest.modal']}
          name="hide"
          value={undefined}
          funcDesc={blankFuncDesc}
          desc={hideDesc}
          onChange={() => {}}
        />,
        'editor'
      );

      await shouldHappen(() => hideDiv.querySelector('button'));
      simulate(hideDiv.querySelector('button'), 'click');

      expect(updateSpy).toHaveBeenCalledWith('EventEditorTriggerTest.modal.hide', {}, true);
      await shouldHappen(() => flow.queryValue('modal.open') === false);
      expect((flow.save().modal as Record<string, unknown>).open).toBeUndefined();
    } finally {
      Root.instance.deleteValue('EventEditorTriggerTest');
    }
  });
});
