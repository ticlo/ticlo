import {expect} from 'vitest';
import '../Filter.ts';
import {ErrorEvent} from '../../../block/Event.ts';
import {Flow, Root} from '../../../block/Flow.ts';

describe('ArrayFilter', function () {
  it('filters elements with default and explicit equality mode', function () {
    const flow = new Flow();
    const objA = {id: 'a'};
    const objB = {id: 'b'};

    const aBlock = flow.createBlock('a');
    aBlock._load({
      '#is': 'array:filter',
      'input': ['a', 'b', 'a', 'c'],
      'search': 'a',
    });

    Root.run();
    expect(aBlock.getValue('#output')).toEqual(['a', 'a']);

    aBlock.setValue('mode', '=');
    Root.run();
    expect(aBlock.getValue('#output')).toEqual(['a', 'a']);

    // strict equality (number vs string, object reference)
    aBlock.setValue('input', [1, '1', objA, '1', objB]);
    aBlock.setValue('search', '1');
    Root.run();
    expect(aBlock.getValue('#output')).toEqual(['1', '1']);

    aBlock.setValue('search', objA);
    Root.run();
    expect(aBlock.getValue('#output')).toEqual([objA]);

    aBlock.setValue('search', {id: 'a'});
    Root.run();
    expect(aBlock.getValue('#output')).toEqual([]);

    // undefined search matches undefined elements
    aBlock.setValue('input', ['x', undefined, 'y', undefined]);
    aBlock.setValue('search', undefined);
    Root.run();
    expect(aBlock.getValue('#output')).toEqual([undefined, undefined]);

    // empty array and non-array input
    aBlock.setValue('input', []);
    Root.run();
    expect(aBlock.getValue('#output')).toEqual([]);

    aBlock.setValue('input', 'not-an-array');
    Root.run();
    expect(aBlock.getValue('#output')).toBeUndefined();

    flow.destroy();
  });

  it('supports != and numeric or object comparison modes', function () {
    const flow = new Flow();
    const aBlock = flow.createBlock('a');
    aBlock._load({
      '#is': 'array:filter',
      'input': ['a', 'b', 'a', 'c'],
      'search': 'a',
      'mode': '!=',
    });

    Root.run();
    expect(aBlock.getValue('#output')).toEqual(['b', 'c']);

    // numeric comparisons ignore non-numbers and NaN
    aBlock.setValue('input', [true, false, '', [], null, undefined, {}, NaN, 1, 5, 10]);
    aBlock.setValue('search', 5);
    aBlock.setValue('mode', '>');
    Root.run();
    expect(aBlock.getValue('#output')).toEqual([10]);

    aBlock.setValue('mode', '>=');
    Root.run();
    expect(aBlock.getValue('#output')).toEqual([5, 10]);

    aBlock.setValue('mode', '<');
    Root.run();
    expect(aBlock.getValue('#output')).toEqual([1]);

    aBlock.setValue('mode', '<=');
    Root.run();
    expect(aBlock.getValue('#output')).toEqual([1, 5]);

    aBlock.setValue('search', NaN);
    Root.run();
    expect(aBlock.getValue('#output')).toEqual([]);

    aBlock.setValue('search', null);
    Root.run();
    expect(aBlock.getValue('#output')).toEqual([]);

    // Date objects
    const d1 = new Date('2026-01-01T00:00:00Z');
    const d2 = new Date('2026-06-01T00:00:00Z');
    const d3 = new Date('2026-12-01T00:00:00Z');
    aBlock.setValue('input', [null, d1, d2, d3]);
    aBlock.setValue('search', d2);
    aBlock.setValue('mode', '>=');
    Root.run();
    expect(aBlock.getValue('#output')).toEqual([d2, d3]);

    flow.destroy();
  });

  it('uses smartStrCompare for string ordering and converts only numbers to string', function () {
    const flow = new Flow();
    const aBlock = flow.createBlock('a');
    aBlock._load({
      '#is': 'array:filter',
      'input': [true, false, null, undefined, {}, [], NaN, 'a2', 'a9', 'a10', 2, 10],
      'search': 'a9',
      'mode': '>=',
    });

    Root.run();
    expect(aBlock.getValue('#output')).toEqual(['a9', 'a10']);

    aBlock.setValue('search', '5');
    aBlock.setValue('mode', '>');
    Root.run();
    expect(aBlock.getValue('#output')).toEqual(['a2', 'a9', 'a10', 10]);

    aBlock.setValue('mode', '<');
    Root.run();
    expect(aBlock.getValue('#output')).toEqual([2]);

    aBlock.setValue('input', ['-10', '-5', '-2']);
    aBlock.setValue('search', '-5');
    aBlock.setValue('mode', '<=');
    Root.run();
    expect(aBlock.getValue('#output')).toEqual(['-10', '-5']);

    flow.destroy();
  });

  it('supports startsWith, endsWith, contains, regex, and invalid mode handling', function () {
    const flow = new Flow();
    const aBlock = flow.createBlock('a');
    aBlock._load({
      '#is': 'array:filter',
      'input': [true, null, undefined, {}, [1], NaN, 123, 129, '12a', 'x12', 'a12b'],
      'search': '12',
      'mode': 'startsWith',
    });

    Root.run();
    expect(aBlock.getValue('#output')).toEqual([123, 129, '12a']);

    aBlock.setValue('mode', 'endsWith');
    Root.run();
    expect(aBlock.getValue('#output')).toEqual(['x12']);

    aBlock.setValue('mode', 'contains');
    Root.run();
    expect(aBlock.getValue('#output')).toEqual([123, 129, '12a', 'x12', 'a12b']);

    // non-string search returns empty array
    aBlock.setValue('search', 12);
    Root.run();
    expect(aBlock.getValue('#output')).toEqual([]);

    // regex string and stateful /g RegExp (consecutive matches must not skip)
    aBlock.setValue('input', [NaN, 'NaN', 'item-1', 'item-2', 'other', 101]);
    aBlock.setValue('search', '^item-\\d+$');
    aBlock.setValue('mode', 'regex');
    Root.run();
    expect(aBlock.getValue('#output')).toEqual(['item-1', 'item-2']);

    aBlock.setValue('search', /\d+/g);
    Root.run();
    expect(aBlock.getValue('#output')).toEqual(['item-1', 'item-2', 101]);

    // invalid regex outputs undefined and emits ErrorEvent
    aBlock.setValue('search', '[');
    Root.run();
    expect(aBlock.getValue('#output')).toBeUndefined();
    expect(aBlock.getValue('#emit')).toBeInstanceOf(ErrorEvent);
    expect((aBlock.getValue('#emit') as ErrorEvent).type).toBe('invalidRegexp');

    // non-string / non-RegExp search in regex mode returns empty array
    aBlock.setValue('search', 101);
    Root.run();
    expect(aBlock.getValue('#output')).toEqual([]);

    // invalid mode outputs undefined
    aBlock.setValue('mode', 'unknown');
    aBlock.setValue('search', 'a');
    Root.run();
    expect(aBlock.getValue('#output')).toBeUndefined();

    flow.destroy();
  });
});
