import {expect} from 'vitest';
import '../Counter.ts';
import {Flow, Root} from '../../../block/Flow.ts';
import {DoneEvent, ErrorEvent, Event} from '../../../block/Event.ts';

describe('Counter', () => {
  it('outputs initial 0 on load without incrementing', () => {
    const flow = new Flow();
    const counter = flow.createBlock('counter');
    counter._load({
      '#is': 'counter',
    });
    counter.getProperty('#emit', true);

    Root.run();
    expect(counter.getValue('#output')).toBe(0);
    expect(counter.getValue('#emit')).toBeInstanceOf(DoneEvent);

    flow.destroy();
  });

  it('increments by 1 on #call when step is undefined and emits #emit', () => {
    const flow = new Flow();
    const counter = flow.createBlock('counter');
    counter._load({
      '#is': 'counter',
    });
    counter.getProperty('#emit', true);

    Root.run();
    expect(counter.getValue('#output')).toBe(0);
    const loadEmit = counter.getValue('#emit');
    expect(loadEmit).toBeInstanceOf(DoneEvent);

    counter.updateValue('#call', {});
    Root.run();
    expect(counter.getValue('#output')).toBe(1);
    const callEmit = counter.getValue('#emit');
    expect(callEmit).toBeInstanceOf(DoneEvent);
    expect(callEmit).not.toBe(loadEmit);

    counter.updateValue('#call', new Event('click'));
    Root.run();
    expect(counter.getValue('#output')).toBe(2);

    flow.destroy();
  });

  it('supports custom step (positive, 0, negative, float) and falls back to 1 when cleared', () => {
    const flow = new Flow();
    const counter = flow.createBlock('counter');
    counter._load({
      '#is': 'counter',
      'step': 5,
    });

    Root.run();
    expect(counter.getValue('#output')).toBe(0);

    counter.updateValue('#call', {});
    Root.run();
    expect(counter.getValue('#output')).toBe(5);

    counter.setValue('step', 0);
    counter.updateValue('#call', {});
    Root.run();
    expect(counter.getValue('#output')).toBe(5);

    counter.setValue('step', -2);
    counter.updateValue('#call', {});
    Root.run();
    expect(counter.getValue('#output')).toBe(3);

    counter.setValue('step', 0.5);
    counter.updateValue('#call', {});
    Root.run();
    expect(counter.getValue('#output')).toBe(3.5);

    counter.setValue('step', undefined);
    counter.updateValue('#call', {});
    Root.run();
    expect(counter.getValue('#output')).toBe(4.5);

    flow.destroy();
  });

  it('wraps output when modulo > 1 and ignores modulo <= 1', () => {
    const flow = new Flow();
    const counter = flow.createBlock('counter');
    counter._load({
      '#is': 'counter',
      'modulo': 3,
    });

    Root.run();
    expect(counter.getValue('#output')).toBe(0);

    const results: unknown[] = [];
    for (let i = 0; i < 4; i++) {
      counter.updateValue('#call', {});
      Root.run();
      results.push(counter.getValue('#output'));
    }
    expect(results).toEqual([1, 2, 0, 1]);

    // Negative step wraps cleanly into [0, modulo)
    counter.updateValue('reset', {});
    Root.run();
    counter.setValue('step', -1);
    const negResults: unknown[] = [];
    for (let i = 0; i < 4; i++) {
      counter.updateValue('#call', {});
      Root.run();
      negResults.push(counter.getValue('#output'));
    }
    expect(negResults).toEqual([2, 1, 0, 2]);

    // modulo <= 1 (0, 1, -2, undefined) does not apply modulo
    counter.updateValue('reset', {});
    Root.run();
    counter.setValue('step', 1);
    for (const mod of [0, 1, -2, undefined]) {
      counter.setValue('modulo', mod);
      counter.updateValue('#call', {});
      Root.run();
    }
    expect(counter.getValue('#output')).toBe(4);

    flow.destroy();
  });

  it('resets to 0 on reset trigger and emits #emit while ignoring non-triggers', () => {
    const flow = new Flow();
    const counter = flow.createBlock('counter');
    counter._load({
      '#is': 'counter',
    });
    counter.getProperty('#emit', true);

    Root.run();
    counter.updateValue('#call', {});
    Root.run();
    expect(counter.getValue('#output')).toBe(1);
    const prevEmit = counter.getValue('#emit');
    expect(prevEmit).toBeInstanceOf(DoneEvent);

    // Non-triggers do not reset
    for (const nonTrigger of [false, null, undefined]) {
      counter.updateValue('reset', nonTrigger);
      Root.run();
      expect(counter.getValue('#output')).toBe(1);
    }

    // Stale Event from an earlier loop does not reset
    const staleEvent = new Event('old');
    Event._uid.next();
    counter.updateValue('reset', staleEvent);
    Root.run();
    expect(counter.getValue('#output')).toBe(1);

    // Valid Event trigger resets to 0 and emits a fresh DoneEvent
    counter.updateValue('reset', new Event('reset'));
    Root.run();
    expect(counter.getValue('#output')).toBe(0);
    const resetEmit = counter.getValue('#emit');
    expect(resetEmit).toBeInstanceOf(DoneEvent);
    expect(resetEmit).not.toBe(prevEmit);

    // Plain {} trigger also resets
    counter.updateValue('#call', {});
    Root.run();
    expect(counter.getValue('#output')).toBe(1);
    counter.updateValue('reset', {});
    Root.run();
    expect(counter.getValue('#output')).toBe(0);

    flow.destroy();
  });

  it('handles same-tick #call and reset in order', () => {
    const flow = new Flow();
    const counter = flow.createBlock('counter');
    counter._load({
      '#is': 'counter',
      'step': 2,
    });
    Root.run();

    // #call then reset -> 0
    counter.updateValue('#call', {});
    counter.updateValue('reset', {});
    Root.run();
    expect(counter.getValue('#output')).toBe(0);

    // Increment to 2 first, then reset followed by #call -> 2 (not 4)
    counter.updateValue('#call', {});
    Root.run();
    expect(counter.getValue('#output')).toBe(2);

    counter.updateValue('reset', {});
    counter.updateValue('#call', {});
    Root.run();
    expect(counter.getValue('#output')).toBe(2);

    flow.destroy();
  });

  it('increments and resets synchronously in #sync mode', () => {
    const flow = new Flow();
    const counter = flow.createBlock('counter');
    counter._load({
      '#is': 'counter',
      '#sync': true,
    });
    counter.getProperty('#emit', true);

    Root.run();
    expect(counter.getValue('#output')).toBe(0);
    const loadEmit = counter.getValue('#emit');

    counter.updateValue('#call', {});
    expect(counter.getValue('#output')).toBe(1);
    expect(counter._queued).toBe(false);
    const callEmit = counter.getValue('#emit');
    expect(callEmit).toBeInstanceOf(DoneEvent);
    expect(callEmit).not.toBe(loadEmit);

    counter.updateValue('#call', {});
    expect(counter.getValue('#output')).toBe(2);

    counter.updateValue('reset', {});
    expect(counter.getValue('#output')).toBe(0);
    expect(counter._queued).toBe(false);
    const resetEmit = counter.getValue('#emit');
    expect(resetEmit).toBeInstanceOf(DoneEvent);
    expect(resetEmit).not.toBe(callEmit);

    flow.destroy();
  });

  it('clears #output when disabled and re-initializes to 0 when re-enabled', () => {
    const flow = new Flow();
    const counter = flow.createBlock('counter');
    counter._load({
      '#is': 'counter',
    });
    Root.run();
    counter.updateValue('#call', new Event('click'));
    Root.run();
    expect(counter.getValue('#output')).toBe(1);

    counter.setValue('#disabled', true);
    expect(counter.getValue('#output')).toBeUndefined();

    counter.setValue('#disabled', undefined);
    Root.run();
    expect(counter.getValue('#output')).toBe(0);

    flow.destroy();
  });

  it('does not increment when parameters change or run() executes without #call, and forwards ErrorEvent on #call', () => {
    const flow = new Flow();
    const counter = flow.createBlock('counter');
    counter._load({
      '#is': 'counter',
    });
    Root.run();
    expect(counter.getValue('#output')).toBe(0);

    counter.setValue('step', 3);
    counter.setValue('modulo', 5);
    expect(counter._queued).toBe(false);
    Root.run();
    expect(counter.getValue('#output')).toBe(0);

    // Switching #mode triggers onLoad re-queue without #call; output must not increment
    counter.setValue('#mode', 'onCall');
    counter.setValue('#mode', 'onLoad');
    Root.run();
    expect(counter.getValue('#output')).toBe(0);

    counter.updateValue('#call', new ErrorEvent('boom'));
    Root.run();
    expect(counter.getValue('#output')).toBe(0);
    expect(counter.getValue('#emit')).toBeInstanceOf(ErrorEvent);

    flow.destroy();
  });
});
