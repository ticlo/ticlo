import {expect} from 'vitest';
import '../Replace.ts';
import {Flow, Root} from '../../../block/Flow.ts';

describe('Replace', function () {
  it('replaces string search text', function () {
    const flow = new Flow();

    const aBlock = flow.createBlock('a');
    aBlock._load({'#is': 'string:replace', 'input': 'a-b-a', 'search': 'a', 'replacement': 'x'});
    Root.run();
    expect(aBlock.getValue('#output')).toBe('x-b-x');

    aBlock.setValue('search', 1);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(undefined);
  });

  it('replaces regex matches', function () {
    const flow = new Flow();

    const aBlock = flow.createBlock('a');
    aBlock._load({'#is': 'string:replace-regex', 'input': 'a1 b22 c333', 'pattern': '\\d+', 'replacement': '#'});
    Root.run();
    expect(aBlock.getValue('#output')).toBe('a# b# c#');

    aBlock.setValue('flags', '');
    Root.run();
    expect(aBlock.getValue('#output')).toBe('a# b22 c333');

    aBlock.setValue('pattern', '[');
    Root.run();
    expect(aBlock.getValue('#output')).toBe(undefined);
  });
});
