import {expect} from 'vitest';
import {TestFunctionRunner} from './TestFunction.ts';
import {Flow, Root} from '../Flow.ts';

describe('Disabled Block', function () {
  it('disable flow', function () {
    const flow = new Flow();
    const flowProp = flow.getProperty('sub', true);

    const subFlow = new Flow(flow, null, flowProp);
    flowProp.setValue(subFlow);

    subFlow.setValue('#disabled', true);

    const block = subFlow.createBlock('obj');
    block.setValue('#mode', 'onLoad');
    block.setValue('#-log', 'obj');
    block.setValue('#is', 'test-runner');

    Root.run();
    expect(TestFunctionRunner.logs).toEqual([]);

    subFlow.setValue('#disabled', false);

    Root.run();
    expect(TestFunctionRunner.popLogs()).toEqual(['obj']);

    flow.setValue('#disabled', true);
    block.setValue('#call', {});

    Root.run();
    expect(TestFunctionRunner.logs).toEqual([]);

    flow.setValue('#disabled', false);
    Root.run();
    expect(TestFunctionRunner.popLogs()).toEqual(['obj']);

    flow.destroy();
  });
});
