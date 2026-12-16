import {expect} from 'vitest';
import '../Case.ts';
import {ErrorEvent} from '../../../block/Event.ts';
import {Flow, Root} from '../../../block/Flow.ts';

describe('Case', function () {
  it('matches object reference identity and Date comparisons', function () {
    const flow = new Flow();
    const objA = {id: 'a'};
    const objB = {id: 'b'};

    const aBlock = flow.createBlock('a');
    aBlock._load({
      '#is': 'case',
      'input': objA,
      'case0': objA,
      'then0': 'objA',
      'else': 'fallback',
    });

    Root.run();
    expect(aBlock.getValue('#output')).toBe('objA');

    aBlock.setValue('input', objB);
    Root.run();
    expect(aBlock.getValue('#output')).toBe('fallback');

    const d1 = new Date('2026-01-01T00:00:00Z');
    const d2 = new Date('2026-06-01T00:00:00Z');
    const d3 = new Date('2026-12-01T00:00:00Z');
    aBlock.setValue('mode', '>');
    aBlock.setValue('input', d2);
    aBlock.setValue('[]', 3);
    aBlock.setValue('case0', d3);
    aBlock.setValue('then0', 'A');
    aBlock.setValue('case1', null);
    aBlock.setValue('then1', 'B');
    aBlock.setValue('case2', d1);
    aBlock.setValue('then2', 'C');
    Root.run();
    expect(aBlock.getValue('#output')).toBe('C');

    flow.destroy();
  });

  it('handles stateful /g RegExp and emits invalidRegexp ErrorEvent', function () {
    const flow = new Flow();
    const aBlock = flow.createBlock('a');
    aBlock._load({
      '#is': 'case',
      'input': 'item-42',
      'mode': 'regex',
      'case0': /\d+/g,
      'then0': 'has-digits',
      'case1': '[',
      'then1': 'never',
      'else': 'fallback',
    });

    Root.run();
    expect(aBlock.getValue('#output')).toBe('has-digits');
    aBlock.setValue('input', 'item-99');
    Root.run();
    expect(aBlock.getValue('#output')).toBe('has-digits');

    aBlock.setValue('input', 'no-digits');
    Root.run();
    expect(aBlock.getValue('#output')).toBeUndefined();
    expect(aBlock.getValue('#emit')).toBeInstanceOf(ErrorEvent);
    expect((aBlock.getValue('#emit') as ErrorEvent).type).toBe('invalidRegexp');

    aBlock.setValue('[]', [{case: '[', then: 'bad'}]);
    aBlock.setValue('input', 'abc');
    Root.run();
    expect(aBlock.getValue('#output')).toBeUndefined();
    expect(aBlock.getValue('#emit')).toBeInstanceOf(ErrorEvent);
    expect((aBlock.getValue('#emit') as ErrorEvent).type).toBe('invalidRegexp');

    flow.destroy();
  });
});
