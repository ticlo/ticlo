import {expect} from 'vitest';
import {Block} from '../Block.ts';
import {Flow, Root} from '../Flow.ts';
import type {DataMap} from '../../util/DataTypes.ts';
import {WorkerFunctionGen} from '../../worker/WorkerFunctionGen.ts';

describe('ContextProperty', function () {
  it('tracks late global values and releases the context mirror after the last worker is removed', function () {
    const globalBlock: Block = Root.instance.getValue('#global') as Block;
    expect(globalBlock).toBeInstanceOf(Block);

    const flow = new Flow();
    const aBlock = flow.createBlock('a');

    aBlock.setValue('#is', '+ContextProperty::class1');

    const flowData: DataMap = {
      '#is': '',
      '~v': '^top.v',
    };
    WorkerFunctionGen.registerType(flowData, {name: 'class1'}, '+ContextProperty');

    Root.run();

    const impl: Flow = aBlock.getValue('#worker') as Flow;
    expect(impl).toBeInstanceOf(Flow);
    // v not ready yet
    expect(impl.getValue('v')).not.toBeDefined();

    const top = globalBlock.createBlock('^top');
    top.setValue('v', 123);
    expect(impl.getValue('v')).toBe(123);

    globalBlock._liveUpdate({}); // clear global object
    expect(impl.getValue('v')).toBe(undefined);

    // context property is in use
    expect(flow._props.has('^top')).toBe(true);

    flow.deleteValue('a');
    // context property is no longer in use
    expect(flow._props.has('^top')).toBe(false);
  });
});
