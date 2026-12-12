import {expect} from 'vitest';
import '../CreateArray.ts';
import {Flow, Root} from '../../../block/Flow.ts';

describe('CreateArray', function () {
  it('uses default length 1', function () {
    const flow = new Flow();

    const aBlock = flow.createBlock('a');
    aBlock._load({'#is': 'create-array'});
    Root.run();
    expect(aBlock.getValue('#output')).toEqual([undefined]);

    aBlock.setValue('0', 'a');
    Root.run();
    expect(aBlock.getValue('#output')).toEqual(['a']);
  });

  it('collects custom length and updates on resize', function () {
    const flow = new Flow();

    const aBlock = flow.createBlock('a');
    aBlock._load({
      '#is': 'create-array',
      '[]': 3,
      '0': 'x',
      '1': 2,
      '2': true,
    });

    Root.run();
    expect(aBlock.getValue('#output')).toEqual(['x', 2, true]);

    aBlock.setValue('[]', 2);
    Root.run();
    expect(aBlock.getValue('#output')).toEqual(['x', 2]);
  });

  it('passes through when [] is set to an array', function () {
    const flow = new Flow();

    const aBlock = flow.createBlock('a');
    const source = [10, 20, 30];
    aBlock._load({
      '#is': 'create-array',
      '[]': source,
      '0': 'ignored',
    });

    Root.run();
    expect(aBlock.getValue('#output')).toEqual([10, 20, 30]);
  });
});
