import React from 'react';
import {userEvent} from 'vitest/browser';
import {ErrorEvent, Flow, Root, WAIT, WarningEvent} from '@ticlo/core';
import type {Block} from '@ticlo/core';
import {ConstTypeConfig} from '@ticlo/core/block/BlockConfigs.ts';
import {makeLocalConnection, destroyLastLocalConnection} from '@ticlo/core/connect/LocalConnection.ts';
import {shouldHappen, waitTick} from '@ticlo/core/util/test-util.ts';
import {BlockStage} from '../BlockStage.tsx';
import {BlockView} from '../Block.tsx';
import {initEditor} from '../../index.ts';
import {loadTemplate, removeLastTemplate} from '../../util/test-util.ts';

describe('Block runtime status', () => {
  let flow: Flow;
  beforeEach(async () => {
    await initEditor();
  });
  afterEach(() => {
    removeLastTemplate();
    destroyLastLocalConnection();
    Root.instance.deleteValue('BlockStatusTest');
    Root.instance.deleteValue('BlockTestStatusCase');
    vi.restoreAllMocks();
  });

  it('shows transported diagnostics and wait state on the right block without rerendering block bodies', async () => {
    flow = Root.instance.addFlow('BlockStatusTest', {
      first: {'#is': '', '@b-xyw': [50, 50, 200]},
      second: {'#is': '', '@b-xyw': [350, 50, 0]},
    });
    const first = flow.getValue('first') as Block;
    const second = flow.getValue('second') as Block;
    const failure = new ErrorEvent(undefined, new Error('bad SQL'));
    second.emit(failure);
    first.emit(failure);
    second.emit(new ErrorEvent('timeout', 'second error'));
    const [, conn] = makeLocalConnection(Root.instance, true);
    const [, div] = loadTemplate(<BlockStage conn={conn} basePath="BlockStatusTest" />, 'editor');
    await shouldHappen(() => div.querySelectorAll('.ticl-e-block-error').length === 2);
    const block = div.querySelector('.ticl-e-block:not(.ticl-e-block-min)');
    const render = vi.spyOn(BlockView.prototype, 'renderImpl');
    await userEvent.click(block.querySelector('.ticl-e-block-error'));
    await shouldHappen(() => document.querySelector('.ticl-e-block-error-message')?.textContent === 'bad SQL');
    expect(document.querySelector('.ant-popover-title')?.textContent).toBe('Error');
    expect(document.querySelector('.ticl-e-block-error-message')?.parentElement?.textContent).toContain(
      'BlockStatusTest.second'
    );
    await userEvent.click(document.querySelector('.ticl-e-block-error-message'));
    expect(div.querySelector('.ticl-e-block-selected')).toBeNull();
    first.emit(WAIT);
    await shouldHappen(() => block.querySelector('.ticl-e-block-wait'));
    expect(block.querySelector('.ticl-e-block-error')).toBeNull();
    first.emit(new WarningEvent(WarningEvent.OutOfSync));
    await shouldHappen(() => block.querySelector('.ticl-e-block-warning'));
    expect(block.querySelector('.ticl-e-block-wait')).not.toBeNull();
    await userEvent.click(block.querySelector('.ticl-e-block-warning'));
    await shouldHappen(() =>
      Array.from(document.querySelectorAll('.ant-popover-title')).some((title) => title.textContent === 'Out of sync')
    );
    first.emitOnly(new ErrorEvent('validation', 'still waiting'));
    await shouldHappen(() => block.querySelector('.ticl-e-block-error'));
    expect(block.querySelector('.ticl-e-block-wait')).not.toBeNull();
    expect(block.querySelector('.ticl-e-block-warning')).toBeNull();
    first.emit(undefined);
    await shouldHappen(() => !block.querySelector('.ticl-e-block-status'));
    expect(div.querySelectorAll('.ticl-e-block-error').length).toBe(1);
    await waitTick(20);
    render.mockClear();
    first.emit(new ErrorEvent('validation', 'invalid input'));
    await shouldHappen(() => block.querySelector('.ticl-e-block-error'));
    expect(render).not.toHaveBeenCalled();
  });

  it('shows aggregated @b-test status badges only inside flow:test-case flows', async () => {
    class MockTestCaseFlow extends Flow {
      _createConfig(field: string) {
        if (field === '#is') return new (ConstTypeConfig('flow:test-case'))(this, field);
        return super._createConfig(field);
      }
    }
    const testFlow = Root.instance.addFlow(
      'BlockTestStatusCase',
      {
        '#is': '',
        'variant': {'#is': '', '@b-xyw': [50, 50, 200]},
      },
      {createFlow: (_p, prop) => new MockTestCaseFlow(prop._block, null, prop)}
    );
    const variant = testFlow.getValue('variant') as Block;
    variant.getProperty('@b-test').updateValue({state: 'running', passed: 1, total: 2});

    const [, conn] = makeLocalConnection(Root.instance, true);
    const [, div] = loadTemplate(<BlockStage conn={conn} basePath="BlockTestStatusCase" />, 'editor');

    await shouldHappen(() => div.querySelector('.ticl-e-block-test.ticl-e-test-running'));
    expect(div.querySelector('.ticl-e-test-count')?.textContent).toBe('1/2');

    variant.getProperty('@b-test').updateValue({state: 'failed', passed: 1, total: 2});
    await shouldHappen(() => div.querySelector('.ticl-e-block-test.ticl-e-test-failed'));

    variant.getProperty('@b-test').updateValue({state: 'passed', passed: 2, total: 2});
    await shouldHappen(() => div.querySelector('.ticl-e-block-test.ticl-e-test-passed'));
    expect(div.querySelector('.ticl-e-test-count')?.textContent).toBe('2/2');

    variant.deleteValue('@b-test');
    await shouldHappen(() => !div.querySelector('.ticl-e-block-status'));
  });
});
