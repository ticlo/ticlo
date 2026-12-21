import {expect, vi} from 'vitest';
import '../IndexOf.ts';
import {ErrorEvent} from '../../../block/Event.ts';
import {Flow, Root} from '../../../block/Flow.ts';

describe('ArrayIndexOf', function () {
  it('uses native Array.indexOf fast-path, object identity, undefined entries, and Date comparison', function () {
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

    aBlock.setValue('start', 0);
    aBlock.setValue('input', [1, '1', objA]);
    aBlock.setValue('search', objA);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(2);

    aBlock.setValue('search', objB);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(-1);

    aBlock.setValue('search', undefined);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(-1);

    aBlock.setValue('input', ['x', undefined, 'y']);
    Root.run();
    expect(aBlock.getValue('#output')).toBe(1);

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

  it('handles stateful /g RegExp and emits invalidRegexp ErrorEvent', function () {
    const flow = new Flow();
    const aBlock = flow.createBlock('a');
    aBlock._load({
      '#is': 'array:index-of',
      'input': [true, null, undefined, {}, [1], NaN, 1234, 'hello-12', 'world-34'],
      'search': /12\d+/g,
      'mode': 'regex',
    });

    Root.run();
    expect(aBlock.getValue('#output')).toBe(6);

    aBlock.setValue('search', '[');
    Root.run();
    expect(aBlock.getValue('#output')).toBeUndefined();
    expect(aBlock.getValue('#emit')).toBeInstanceOf(ErrorEvent);
    expect((aBlock.getValue('#emit') as ErrorEvent).type).toBe('invalidRegexp');

    flow.destroy();
  });
});
