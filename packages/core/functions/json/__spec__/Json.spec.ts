import {expect} from 'vitest';
import '../Json.ts';
import {Flow, Root} from '../../../block/Flow.ts';
import {ErrorEvent} from '../../../block/Event.ts';

describe('Json', function () {
  it('rejects circular objects on stringify with ErrorEvent', function () {
    const flow = new Flow();
    const aBlock = flow.createBlock('a');
    const circular: any = {};
    circular.self = circular;
    aBlock._load({'#is': 'json:stringify', 'input': circular});

    Root.run();
    expect(aBlock.getValue('#output')).toBeUndefined();
    expect(aBlock.getValue('#emit')).toBeInstanceOf(ErrorEvent);
    expect((aBlock.getValue('#emit') as ErrorEvent).type).toBe('invalidJson');

    flow.destroy();
  });

  it('emits an ErrorEvent instance for invalid JSON syntax', function () {
    const flow = new Flow();
    const aBlock = flow.createBlock('a');
    aBlock._load({'#is': 'json:parse', 'input': '{invalid}'});

    Root.run();
    expect(aBlock.getValue('#emit')).toBeInstanceOf(ErrorEvent);

    flow.destroy();
  });
});
