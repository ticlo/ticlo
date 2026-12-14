import {expect, vi} from 'vitest';
import '../IndexOf.ts';
import {ErrorEvent} from '../../../block/Event.ts';
import {Flow, Root} from '../../../block/Flow.ts';

describe('ArrayIndexOf', function () {
  it('finds element index with optional start offset', function () {
    const flow = new Flow();
    const objA = {id: 'a'};
    const objB = {id: 'b'};

    const arr = ['a', 'b', 'a', 'c'];
    const indexOfSpy = vi.spyOn(arr, 'indexOf');

    const aBlock = flow.createBlock('a');
    aBlock._load({
      '#is': 'array:index-of',
      'input': arr,
      'search': 'a',
    });

    Root.run();
    expect(aBlock.getValue('#output')).toBe(0);
    expect(indexOfSpy).toHaveBeenCalledTimes(1);

    aBlock.setValue('mode', '=');
    aBlock.setValue('start', 1);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(2);
    expect(indexOfSpy).toHaveBeenCalledTimes(2);
    indexOfSpy.mockRestore();

    aBlock.setValue('mode', undefined);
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

  it('supports inequality and numeric or object comparison modes', function () {
    const flow = new Flow();
    const aBlock = flow.createBlock('a');
    aBlock._load({
      '#is': 'array:index-of',
      'input': ['a', 'a', 'b', 'a'],
      'search': 'a',
      'mode': '!=',
    });

    Root.run();
    expect(aBlock.getValue('#output')).toBe(2);

    aBlock.setValue('start', 3);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(-1);

    aBlock.setValue('start', -2);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(2);

    aBlock.setValue('start', -100);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(2);

    aBlock.setValue('start', 1.9);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(2);

    aBlock.setValue('input', [undefined, undefined, 'x']);
    aBlock.setValue('search', undefined);
    aBlock.setValue('start', 0);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(2);

    // numeric comparisons ignore non-numbers and NaN
    aBlock.setValue('input', [true, false, '', [], null, undefined, {}, NaN, 1, 5, 10]);
    aBlock.setValue('search', 5);
    aBlock.setValue('mode', '>');
    Root.run();
    expect(aBlock.getValue('#output')).toBe(10);

    aBlock.setValue('mode', '>=');
    Root.run();
    expect(aBlock.getValue('#output')).toBe(9);

    aBlock.setValue('mode', '<');
    Root.run();
    expect(aBlock.getValue('#output')).toBe(8);

    aBlock.setValue('mode', '<=');
    Root.run();
    expect(aBlock.getValue('#output')).toBe(8);

    aBlock.setValue('search', NaN);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(-1);

    aBlock.setValue('search', null);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(-1);

    aBlock.setValue('search', undefined);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(-1);

    // Date objects
    const d1 = new Date('2026-01-01T00:00:00Z');
    const d2 = new Date('2026-06-01T00:00:00Z');
    const d3 = new Date('2026-12-01T00:00:00Z');
    aBlock.setValue('input', [null, d1, d3]);
    aBlock.setValue('search', d2);
    aBlock.setValue('mode', '>');
    Root.run();
    expect(aBlock.getValue('#output')).toBe(2);

    flow.destroy();
  });

  it('uses smartStrCompare for string ordering and converts only numbers to string', function () {
    const flow = new Flow();
    const aBlock = flow.createBlock('a');
    aBlock._load({
      '#is': 'array:index-of',
      'input': [true, false, null, undefined, {}, [], NaN, 'a2', 'a10'],
      'search': 'a9',
      'mode': '>',
    });

    Root.run();
    expect(aBlock.getValue('#output')).toBe(8);

    aBlock.setValue('mode', '<');
    Root.run();
    expect(aBlock.getValue('#output')).toBe(7);

    // negative numeric strings
    aBlock.setValue('input', ['-10', '-2']);
    aBlock.setValue('search', '-5');
    aBlock.setValue('mode', '<');
    Root.run();
    expect(aBlock.getValue('#output')).toBe(0);

    aBlock.setValue('mode', '>');
    Root.run();
    expect(aBlock.getValue('#output')).toBe(1);

    // numbers are converted to string; booleans/null/objects/NaN are ignored
    aBlock.setValue('input', [true, null, {}, NaN, 2, 10]);
    aBlock.setValue('search', '5');
    aBlock.setValue('mode', '>');
    Root.run();
    expect(aBlock.getValue('#output')).toBe(5);

    aBlock.setValue('mode', '<=');
    Root.run();
    expect(aBlock.getValue('#output')).toBe(4);

    aBlock.setValue('input', [10, '10']);
    aBlock.setValue('search', '10');
    aBlock.setValue('mode', '>=');
    Root.run();
    expect(aBlock.getValue('#output')).toBe(0);

    aBlock.setValue('start', 1);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(1);

    flow.destroy();
  });

  it('supports startsWith, endsWith, contains, regex, and invalid mode handling', function () {
    const flow = new Flow();
    const aBlock = flow.createBlock('a');
    aBlock._load({
      '#is': 'array:index-of',
      'input': [true, null, undefined, {}, [1], NaN, 1234, 'hello-12', 'world-34'],
      'search': '12',
      'mode': 'startsWith',
    });

    Root.run();
    expect(aBlock.getValue('#output')).toBe(6);

    aBlock.setValue('start', 7);
    aBlock.setValue('mode', 'contains');
    Root.run();
    expect(aBlock.getValue('#output')).toBe(7);

    aBlock.setValue('start', 0);
    aBlock.setValue('search', '34');
    aBlock.setValue('mode', 'endsWith');
    Root.run();
    expect(aBlock.getValue('#output')).toBe(6);

    aBlock.setValue('start', 7);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(8);

    // non-string search for string-only modes returns -1
    aBlock.setValue('start', 0);
    aBlock.setValue('search', 12);
    aBlock.setValue('mode', 'contains');
    Root.run();
    expect(aBlock.getValue('#output')).toBe(-1);

    // regex string and RegExp with /g flag
    aBlock.setValue('search', '^world-\\d+$');
    aBlock.setValue('mode', 'regex');
    Root.run();
    expect(aBlock.getValue('#output')).toBe(8);

    aBlock.setValue('search', /12\d+/g);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(6);

    // NaN is not converted to 'NaN'
    aBlock.setValue('input', [NaN, 'NaN']);
    aBlock.setValue('search', 'NaN');
    aBlock.setValue('mode', 'regex');
    Root.run();
    expect(aBlock.getValue('#output')).toBe(1);

    // invalid regex outputs undefined and emits ErrorEvent
    aBlock.setValue('search', '[');
    Root.run();
    expect(aBlock.getValue('#output')).toBeUndefined();
    expect(aBlock.getValue('#emit')).toBeInstanceOf(ErrorEvent);
    expect((aBlock.getValue('#emit') as ErrorEvent).type).toBe('invalidRegexp');

    // non-string / non-RegExp search in regex mode returns -1
    aBlock.setValue('search', 123);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(-1);

    // invalid mode outputs undefined
    aBlock.setValue('mode', 'unknown');
    aBlock.setValue('search', 'a');
    Root.run();
    expect(aBlock.getValue('#output')).toBeUndefined();

    flow.destroy();
  });
});
