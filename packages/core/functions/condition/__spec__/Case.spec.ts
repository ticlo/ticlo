import {expect} from 'vitest';
import '../Case.ts';
import {ErrorEvent} from '../../../block/Event.ts';
import {Flow, Root} from '../../../block/Flow.ts';

describe('Case', function () {
  it('matches default and explicit equality cases with group or array input', function () {
    const flow = new Flow();
    const objA = {id: 'a'};
    const objB = {id: 'b'};

    const aBlock = flow.createBlock('a');
    aBlock._load({
      '#is': 'case',
      'input': 'b',
      'case0': 'a',
      'then0': 'first',
      'case1': 'b',
      'then1': 'second',
      'else': 'fallback',
    });

    Root.run();
    expect(aBlock.getValue('#output')).toBe('second');

    aBlock.setValue('mode', '=');
    aBlock.setValue('input', 'a');
    Root.run();
    expect(aBlock.getValue('#output')).toBe('first');

    // first matching branch wins
    aBlock.setValue('[]', 3);
    aBlock.setValue('case2', 'a');
    aBlock.setValue('then2', 'third');
    Root.run();
    expect(aBlock.getValue('#output')).toBe('first');

    aBlock.setValue('case0', 'x');
    Root.run();
    expect(aBlock.getValue('#output')).toBe('third');

    // fallback to else, or undefined when else is unset
    aBlock.setValue('input', 'missing');
    Root.run();
    expect(aBlock.getValue('#output')).toBe('fallback');

    aBlock.setValue('else', undefined);
    Root.run();
    expect(aBlock.getValue('#output')).toBeUndefined();

    // strict equality (number vs string, object reference)
    aBlock.setValue('else', 'fallback');
    aBlock.setValue('case0', 1);
    aBlock.setValue('then0', 'num');
    aBlock.setValue('case1', '1');
    aBlock.setValue('then1', 'str');
    aBlock.setValue('case2', objA);
    aBlock.setValue('then2', 'objA');
    aBlock.setValue('input', '1');
    Root.run();
    expect(aBlock.getValue('#output')).toBe('str');

    aBlock.setValue('input', objA);
    Root.run();
    expect(aBlock.getValue('#output')).toBe('objA');

    aBlock.setValue('input', objB);
    Root.run();
    expect(aBlock.getValue('#output')).toBe('fallback');

    // [] length 0 goes directly to else
    aBlock.setValue('[]', 0);
    aBlock.setValue('input', '1');
    Root.run();
    expect(aBlock.getValue('#output')).toBe('fallback');

    // native array bound to [] skips non-object/null entries
    aBlock.setValue('[]', [null, 'invalid', {case: 'a', then: 1}, {case: 'b', then: 2}]);
    aBlock.setValue('input', 'b');
    Root.run();
    expect(aBlock.getValue('#output')).toBe(2);

    aBlock.setValue('input', 'c');
    Root.run();
    expect(aBlock.getValue('#output')).toBe('fallback');

    flow.destroy();
  });

  it('supports != and numeric or object comparison modes', function () {
    const flow = new Flow();
    const aBlock = flow.createBlock('a');
    aBlock._load({
      '#is': 'case',
      'input': 'a',
      'mode': '!=',
      'case0': 'a',
      'then0': 'not-a-0',
      'case1': 'b',
      'then1': 'not-b',
      'else': 'fallback',
    });

    Root.run();
    expect(aBlock.getValue('#output')).toBe('not-b');

    aBlock.setValue('case1', 'a');
    Root.run();
    expect(aBlock.getValue('#output')).toBe('fallback');

    // numeric tiering (75 >= 90 false, >= 80 false, >= 70 true -> 'C')
    aBlock.setValue('[]', 3);
    aBlock.setValue('mode', '>=');
    aBlock.setValue('input', 75);
    aBlock.setValue('case0', 90);
    aBlock.setValue('then0', 'A');
    aBlock.setValue('case1', 80);
    aBlock.setValue('then1', 'B');
    aBlock.setValue('case2', 70);
    aBlock.setValue('then2', 'C');
    Root.run();
    expect(aBlock.getValue('#output')).toBe('C');

    aBlock.setValue('mode', '<');
    aBlock.setValue('case0', 50);
    aBlock.setValue('case1', 80);
    Root.run();
    expect(aBlock.getValue('#output')).toBe('B');

    // non-number cases and NaN input are ignored
    aBlock.setValue('case0', null);
    aBlock.setValue('case1', true);
    aBlock.setValue('case2', 100);
    Root.run();
    expect(aBlock.getValue('#output')).toBe('C');

    aBlock.setValue('input', NaN);
    Root.run();
    expect(aBlock.getValue('#output')).toBe('fallback');

    // Date objects
    const d1 = new Date('2026-01-01T00:00:00Z');
    const d2 = new Date('2026-06-01T00:00:00Z');
    const d3 = new Date('2026-12-01T00:00:00Z');
    aBlock.setValue('mode', '>');
    aBlock.setValue('input', d2);
    aBlock.setValue('case0', d3);
    aBlock.setValue('case1', null);
    aBlock.setValue('case2', d1);
    Root.run();
    expect(aBlock.getValue('#output')).toBe('C');

    flow.destroy();
  });

  it('uses smartStrCompare for string ordering and converts only numbers to string', function () {
    const flow = new Flow();
    const aBlock = flow.createBlock('a');
    aBlock._load({
      '#is': 'case',
      'input': 'a10',
      'mode': '>',
      'case0': 'a20',
      'then0': 'gt-a20',
      'case1': 'a9',
      'then1': 'gt-a9',
      'else': 'fallback',
    });

    Root.run();
    expect(aBlock.getValue('#output')).toBe('gt-a9');

    aBlock.setValue('input', '-10');
    aBlock.setValue('mode', '<');
    aBlock.setValue('case0', '-20');
    aBlock.setValue('then0', 'lt-neg20');
    aBlock.setValue('case1', '-2');
    aBlock.setValue('then1', 'lt-neg2');
    Root.run();
    expect(aBlock.getValue('#output')).toBe('lt-neg2');

    // number input converted to string when compared against string case
    aBlock.setValue('input', 10);
    aBlock.setValue('mode', '>');
    aBlock.setValue('case0', '20');
    aBlock.setValue('case1', '5');
    Root.run();
    expect(aBlock.getValue('#output')).toBe('lt-neg2');

    // non-string, non-number inputs fall through to else
    for (const ignored of [true, false, null, undefined, {}, [], NaN]) {
      aBlock.setValue('input', ignored);
      Root.run();
      expect(aBlock.getValue('#output')).toBe('fallback');
    }

    flow.destroy();
  });

  it('supports startsWith, endsWith, contains, regex, and invalid mode handling', function () {
    const flow = new Flow();
    const aBlock = flow.createBlock('a');
    aBlock._load({
      '#is': 'case',
      'input': 'hello-world',
      'mode': 'startsWith',
      'case0': 123,
      'then0': 'num-case',
      'case1': 'hello',
      'then1': 'starts-hello',
      'else': 'fallback',
    });

    Root.run();
    expect(aBlock.getValue('#output')).toBe('starts-hello');

    aBlock.setValue('mode', 'endsWith');
    aBlock.setValue('case1', 'world');
    aBlock.setValue('then1', 'ends-world');
    Root.run();
    expect(aBlock.getValue('#output')).toBe('ends-world');

    aBlock.setValue('mode', 'contains');
    aBlock.setValue('case1', 'lo-wo');
    aBlock.setValue('then1', 'has-lo-wo');
    Root.run();
    expect(aBlock.getValue('#output')).toBe('has-lo-wo');

    // number input works with string modes; non-string/non-number input goes to else
    aBlock.setValue('input', 12345);
    aBlock.setValue('mode', 'startsWith');
    aBlock.setValue('case1', '123');
    Root.run();
    expect(aBlock.getValue('#output')).toBe('has-lo-wo');

    aBlock.setValue('input', true);
    Root.run();
    expect(aBlock.getValue('#output')).toBe('fallback');

    // regex mode short-circuits before later invalid regex case
    aBlock.setValue('input', 'item-42');
    aBlock.setValue('mode', 'regex');
    aBlock.setValue('case0', '^item-\\d+$');
    aBlock.setValue('then0', 'matched-item');
    aBlock.setValue('case1', '[');
    aBlock.setValue('then1', 'never');
    Root.run();
    expect(aBlock.getValue('#output')).toBe('matched-item');

    // stateful /g RegExp matches consistently across repeated runs
    aBlock.setValue('case0', /\d+/g);
    aBlock.setValue('then0', 'has-digits');
    Root.run();
    expect(aBlock.getValue('#output')).toBe('has-digits');
    aBlock.setValue('input', 'item-99');
    Root.run();
    expect(aBlock.getValue('#output')).toBe('has-digits');

    // invalid regex reached emits ErrorEvent and outputs undefined
    aBlock.setValue('input', 'no-digits');
    Root.run();
    expect(aBlock.getValue('#output')).toBeUndefined();
    expect(aBlock.getValue('#emit')).toBeInstanceOf(ErrorEvent);
    expect((aBlock.getValue('#emit') as ErrorEvent).type).toBe('invalidRegexp');

    // native array bound to [] with regex error
    aBlock.setValue('[]', [{case: '[', then: 'bad'}]);
    aBlock.setValue('input', 'abc');
    Root.run();
    expect(aBlock.getValue('#output')).toBeUndefined();
    expect(aBlock.getValue('#emit')).toBeInstanceOf(ErrorEvent);
    expect((aBlock.getValue('#emit') as ErrorEvent).type).toBe('invalidRegexp');

    // invalid mode outputs undefined
    aBlock.setValue('mode', 'unknown');
    Root.run();
    expect(aBlock.getValue('#output')).toBeUndefined();

    flow.destroy();
  });
});
