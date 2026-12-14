import {expect} from 'vitest';
import '../IndexOf.ts';
import {Flow, Root} from '../../../block/Flow.ts';

describe('ArrayIndexOf', function () {
  it('finds element index with optional start offset', function () {
    const flow = new Flow();
    const objA = {id: 'a'};
    const objB = {id: 'b'};

    const aBlock = flow.createBlock('a');
    aBlock._load({
      '#is': 'array:index-of',
      'input': ['a', 'b', 'a', 'c'],
      'search': 'a',
    });

    Root.run();
    expect(aBlock.getValue('#output')).toBe(0);

    aBlock.setValue('start', 1);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(2);

    aBlock.setValue('start', -2);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(2);

    aBlock.setValue('start', 10);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(-1);

    aBlock.setValue('search', 'missing');
    aBlock.setValue('start', 0);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(-1);

    // strict equality (number vs string, object reference)
    aBlock.setValue('input', [1, '1', objA]);
    aBlock.setValue('search', '1');
    Root.run();
    expect(aBlock.getValue('#output')).toBe(1);

    aBlock.setValue('search', objA);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(2);

    aBlock.setValue('search', objB);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(-1);

    // undefined search matches undefined element and returns -1 when absent
    aBlock.setValue('search', undefined);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(-1);

    aBlock.setValue('input', ['x', undefined, 'y']);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(1);

    // empty array and non-number start
    aBlock.setValue('input', ['a', 'b']);
    aBlock.setValue('search', 'b');
    aBlock.setValue('start', 'invalid');
    Root.run();
    expect(aBlock.getValue('#output')).toBe(1);

    aBlock.setValue('input', []);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(-1);

    // non-array input outputs undefined
    aBlock.setValue('input', 'ab');
    Root.run();
    expect(aBlock.getValue('#output')).toBeUndefined();

    flow.destroy();
  });
});
