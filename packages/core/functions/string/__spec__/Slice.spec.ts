import {expect} from 'vitest';
import '../Slice.ts';
import {Flow, Root} from '../../../block/Flow.ts';

describe('Slice', function () {
  it('slices string input', function () {
    const flow = new Flow();

    const aBlock = flow.createBlock('a');
    aBlock.setValue('#is', 'string:slice');
    expect(aBlock.getValue('#output')).not.toBeDefined();

    aBlock.setValue('input', 'abcdef');
    Root.run();
    expect(aBlock.getValue('#output')).toBe('abcdef');

    aBlock.setValue('start', 2);
    Root.run();
    expect(aBlock.getValue('#output')).toBe('cdef');

    aBlock.setValue('end', 4);
    Root.run();
    expect(aBlock.getValue('#output')).toBe('cd');

    aBlock.setValue('start', -3);
    aBlock.setValue('end', -1);
    Root.run();
    expect(aBlock.getValue('#output')).toBe('de');

    aBlock.setValue('input', 123);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(undefined);
  });

  it('substrs string input', function () {
    const flow = new Flow();

    const aBlock = flow.createBlock('a');
    aBlock.setValue('#is', 'string:substr');
    aBlock.setValue('input', 'abcdef');
    aBlock.setValue('start', 2);
    aBlock.setValue('length', 3);
    Root.run();
    expect(aBlock.getValue('#output')).toBe('cde');

    aBlock.setValue('start', -3);
    aBlock.setValue('length', 2);
    Root.run();
    expect(aBlock.getValue('#output')).toBe('de');

    aBlock.setValue('length', undefined);
    Root.run();
    expect(aBlock.getValue('#output')).toBe('def');

    aBlock.setValue('input', 123);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(undefined);
  });
});
