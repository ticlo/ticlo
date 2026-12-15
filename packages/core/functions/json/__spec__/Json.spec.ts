import {expect} from 'vitest';
import '../Json.ts';
import {Flow, Root} from '../../../block/Flow.ts';
import {ErrorEvent} from '../../../block/Event.ts';

describe('Json', function () {
  it('stringifies values with optional indent', function () {
    const flow = new Flow();
    const aBlock = flow.createBlock('a');
    aBlock._load({
      '#is': 'json:stringify',
      'input': {a: 1, b: [true, null]},
    });

    Root.run();
    expect(aBlock.getValue('#output')).toBe('{"a":1,"b":[true,null]}');

    aBlock.setValue('indent', 2);
    Root.run();
    expect(aBlock.getValue('#output')).toBe('{\n  "a": 1,\n  "b": [\n    true,\n    null\n  ]\n}');

    aBlock.setValue('indent', 0);
    Root.run();
    expect(aBlock.getValue('#output')).toBe('{"a":1,"b":[true,null]}');

    aBlock.setValue('indent', -2);
    Root.run();
    expect(aBlock.getValue('#output')).toBe('{"a":1,"b":[true,null]}');

    aBlock.setValue('indent', 'invalid');
    Root.run();
    expect(aBlock.getValue('#output')).toBe('{"a":1,"b":[true,null]}');

    aBlock.setValue('input', null);
    Root.run();
    expect(aBlock.getValue('#output')).toBe('null');

    aBlock.setValue('input', undefined);
    Root.run();
    expect(aBlock.getValue('#output')).toBeUndefined();

    const circular: any = {};
    circular.self = circular;
    aBlock.setValue('input', circular);
    Root.run();
    expect(aBlock.getValue('#output')).toBeUndefined();
    expect(aBlock.getValue('#emit')).toBeInstanceOf(ErrorEvent);
    expect((aBlock.getValue('#emit') as ErrorEvent).type).toBe('invalidJson');

    flow.destroy();
  });

  it('parses JSON strings and rejects invalid input', function () {
    const flow = new Flow();
    const aBlock = flow.createBlock('a');
    aBlock._load({
      '#is': 'json:parse',
      'input': '{"a":1,"b":[true,null]}',
    });

    Root.run();
    expect(aBlock.getValue('#output')).toEqual({a: 1, b: [true, null]});

    aBlock.setValue('input', '123');
    Root.run();
    expect(aBlock.getValue('#output')).toBe(123);

    aBlock.setValue('input', 'null');
    Root.run();
    expect(aBlock.getValue('#output')).toBeNull();

    aBlock.setValue('input', '{invalid}');
    Root.run();
    expect(aBlock.getValue('#output')).toBeUndefined();
    expect(aBlock.getValue('#emit')).toBeInstanceOf(ErrorEvent);
    expect((aBlock.getValue('#emit') as ErrorEvent).type).toBe('invalidJson');

    aBlock.setValue('input', 42);
    Root.run();
    expect(aBlock.getValue('#output')).toBeUndefined();

    flow.destroy();
  });
});
