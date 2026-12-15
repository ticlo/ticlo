import {expect} from 'vitest';
import '../IndexOf.ts';
import {Flow, Root} from '../../../block/Flow.ts';

describe('StringIndexOf', function () {
  it('finds substring index with optional start offset', function () {
    const flow = new Flow();

    const aBlock = flow.createBlock('a');
    aBlock._load({
      '#is': 'string:index-of',
      'input': 'abcbc',
      'search': 'bc',
    });

    Root.run();
    expect(aBlock.getValue('#output')).toBe(1);

    aBlock.setValue('start', 2);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(3);

    aBlock.setValue('start', -5);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(1);

    aBlock.setValue('start', 10);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(-1);

    aBlock.setValue('search', 'xyz');
    aBlock.setValue('start', 0);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(-1);

    aBlock.setValue('search', '');
    aBlock.setValue('start', 2);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(2);

    aBlock.setValue('search', 'bc');
    aBlock.setValue('start', 'invalid');
    Root.run();
    expect(aBlock.getValue('#output')).toBe(1);

    aBlock.setValue('search', null);
    Root.run();
    expect(aBlock.getValue('#output')).toBeUndefined();

    aBlock.setValue('search', 'bc');
    aBlock.setValue('input', 123);
    Root.run();
    expect(aBlock.getValue('#output')).toBeUndefined();

    flow.destroy();
  });
});
