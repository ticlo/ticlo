import {expect} from 'vitest';
import '../Split.ts';
import {Block} from '../../../block/Block.ts';
import {Flow, Root} from '../../../block/Flow.ts';

describe('Split', function () {
  it('basic split', function () {
    const flow = new Flow();

    const aBlock = flow.createBlock('a');
    aBlock.setValue('#is', 'string:split');
    expect(aBlock.getValue('#output')).not.toBeDefined();

    aBlock.setValue('input', 'a,b, c');
    Root.run();
    expect(aBlock.getValue('#output')).toEqual(['a', 'b', ' c']);

    aBlock.setValue('separator', ',');
    Root.run();
    expect(aBlock.getValue('#output')).toEqual(['a', 'b', ' c']);

    Root.run();
    expect(aBlock.getValue('#output')).toEqual(['a', 'b', ' c']);

    aBlock.setValue('regExp', true);
    Root.run();
    expect(aBlock.getValue('#output')).toEqual(['a', 'b', ' c']);

    aBlock.setValue('separator', ', ?');
    Root.run();
    expect(aBlock.getValue('#output')).toEqual(['a', 'b', 'c']);
  });
});
