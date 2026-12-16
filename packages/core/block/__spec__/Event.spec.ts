import {expect} from 'vitest';
import {Root} from '../Flow.ts';
import {Event, EventType} from '../Event.ts';

describe('Event', function () {
  it('expires ordinary events when Root advances the loop id', function () {
    const event = new Event('click');
    expect(event.loopId).toBe(Event.uid);
    expect(Event.check(event)).toBe(EventType.TRIGGER);
    Root.run();
    expect(event.loopId).not.toBe(Event.uid);
    expect(Event.check(event)).toBe(EventType.VOID);
  });
});
