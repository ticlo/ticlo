import {expect} from 'vitest';
import '../Filter.ts';
import {ErrorEvent} from '../../../block/Event.ts';
import {Flow, Root} from '../../../block/Flow.ts';

describe('ArrayFilter', function () {
  it('filters by object identity, undefined entries, and Date ordering', function () {
    const flow = new Flow();
    const objA = {id: 'a'};
    const objB = {id: 'b'};

    const aBlock = flow.createBlock('a');
    aBlock._load({
      '#is': 'array:filter',
      'input': [1, '1', objA, '1', objB],
      'search': objA,
    });

    Root.run();
    expect(aBlock.getValue('#output')).toEqual([objA]);

    aBlock.setValue('search', {id: 'a'});
    Root.run();
    expect(aBlock.getValue('#output')).toEqual([]);

    aBlock.setValue('input', ['x', undefined, 'y', undefined]);
    aBlock.setValue('search', undefined);
    Root.run();
    expect(aBlock.getValue('#output')).toEqual([undefined, undefined]);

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

  it('supports stateful /g RegExp and emits invalidRegexp ErrorEvent', function () {
    const flow = new Flow();
    const aBlock = flow.createBlock('a');
    aBlock._load({
      '#is': 'array:filter',
      'input': [NaN, 'NaN', 'item-1', 'item-2', 'other', 101],
      'search': /\d+/g,
      'mode': 'regex',
    });

    Root.run();
    expect(aBlock.getValue('#output')).toEqual(['item-1', 'item-2', 101]);

    aBlock.setValue('search', '[');
    Root.run();
    expect(aBlock.getValue('#output')).toBeUndefined();
    expect(aBlock.getValue('#emit')).toBeInstanceOf(ErrorEvent);
    expect((aBlock.getValue('#emit') as ErrorEvent).type).toBe('invalidRegexp');

    flow.destroy();
  });
});
