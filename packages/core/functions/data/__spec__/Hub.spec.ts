import {expect} from 'vitest';
import '../Hub.ts';
import '../../table/ManagedTable.ts';
import {Flow, Root} from '../../../block/Flow.ts';
import {Event} from '../../../block/Event.ts';

describe('Hub', () => {
  it('outputs default on first run regardless of property change order (onLoad)', () => {
    const flow = new Flow();
    const hub = flow.createBlock('hub');
    hub._load({
      '#is': 'hub',
      'default': 'init-val',
      '0': 'first-input',
      '1': 'second-input',
    });

    // Even if 0 and 1 are updated before the very first Root.run(), first run outputs default.
    hub.setValue('0', 'early-0');
    hub.setValue('1', 'early-1');

    Root.run();
    expect(hub.getValue('#output')).toBe('init-val');

    flow.destroy();
  });

  it('outputs the last changed property in queued mode and coalesces same-tick changes', () => {
    const flow = new Flow();
    const hub = flow.createBlock('hub');
    hub._load({
      '#is': 'hub',
      'default': 'def',
      '0': 'a',
      '1': 'b',
    });

    Root.run();
    expect(hub.getValue('#output')).toBe('def');

    hub.setValue('0', 'a1');
    Root.run();
    expect(hub.getValue('#output')).toBe('a1');

    // Multiple changes in the same tick coalesce to the last changed property.
    hub.setValue('0', 'a2');
    hub.setValue('1', 'b2');
    Root.run();
    expect(hub.getValue('#output')).toBe('b2');

    // Changing default after first run also outputs default.
    hub.setValue('default', 'def2');
    Root.run();
    expect(hub.getValue('#output')).toBe('def2');

    flow.destroy();
  });

  it('supports variable-length group inputs and ignores [] and out-of-range indices', () => {
    const flow = new Flow();
    const hub = flow.createBlock('hub');
    hub._load({
      '#is': 'hub',
      '[]': 3,
      'default': 'def',
      '0': 'v0',
      '1': 'v1',
      '2': 'v2',
    });

    Root.run();
    expect(hub.getValue('#output')).toBe('def');

    hub.setValue('2', 'v2-updated');
    Root.run();
    expect(hub.getValue('#output')).toBe('v2-updated');

    // Changing [] or out-of-range index 3 does not overwrite output.
    hub.setValue('3', 'out-of-range');
    hub.setValue('[]', 3);
    Root.run();
    expect(hub.getValue('#output')).toBe('v2-updated');

    // Expanding [] allows index 3.
    hub.setValue('[]', 4);
    Root.run();
    expect(hub.getValue('#output')).toBe('v2-updated');

    hub.setValue('3', 'now-in-range');
    Root.run();
    expect(hub.getValue('#output')).toBe('now-in-range');

    flow.destroy();
  });

  it('forwards changes immediately without queueing in #sync mode after first run, and merges events into table:managed', () => {
    const flow = new Flow();
    const hub = flow.createBlock('hub');
    hub._load({
      '#is': 'hub',
      '#sync': true,
      'default': 'def',
      '0': 'a',
      '1': 'b',
    });

    // Before first run, #sync does NOT emit early changes immediately; first run still outputs default.
    hub.setValue('0', 'early');
    expect(hub.getValue('#output')).toBeUndefined();

    Root.run();
    expect(hub.getValue('#output')).toBe('def');

    // After first run, #sync outputs immediately without queueing or waiting for Root.run().
    hub.updateValue('0', 'sync-0');
    expect(hub._queued).toBe(false);
    expect(hub.getValue('#output')).toBe('sync-0');

    hub.updateValue('1', 'sync-1');
    expect(hub._queued).toBe(false);
    expect(hub.getValue('#output')).toBe('sync-1');

    hub.updateValue('default', 'sync-def');
    expect(hub._queued).toBe(false);
    expect(hub.getValue('#output')).toBe('sync-def');
    flow.destroy();

    // End-to-end event merging into table:managed in the same tick.
    const tableFlow = new Flow();
    tableFlow.load({
      hub: {
        '#is': 'hub',
        '#sync': true,
      },
      mt: {
        '#is': 'table:managed',
        'data': [{key: '1', name: 'Alice', age: 30}],
        '~update': '##.hub.#output',
      },
    });
    const eventHub = tableFlow.getValue('hub') as ReturnType<Flow['createBlock']>;
    const mt = tableFlow.getValue('mt') as ReturnType<Flow['createBlock']>;

    Root.run();
    expect(eventHub.getValue('#output')).toBeUndefined();

    // Two distinct events arriving on hub.0 and hub.1 in the same tick are both forwarded synchronously.
    eventHub.updateValue('0', new Event('addRow', {action: 'addRow', row: {key: '2', name: 'Bob', age: 25}}));
    eventHub.updateValue('1', new Event('updateCell', {action: 'updateCell', rowKey: '1', column: 'age', value: 31}));
    Root.run();

    expect(mt.getValue('data')).toEqual([
      {key: '1', name: 'Alice', age: 31},
      {key: '2', name: 'Bob', age: 25},
    ]);
    tableFlow.destroy();
  });

  it('respects #mode onCall and resets first-run state on disable/re-enable', () => {
    const flow = new Flow();
    flow.load({
      hub: {
        '#is': 'hub',
        '#mode': 'onCall',
        '#sync': true,
        'default': 'def',
        '0': 'x',
        '1': 'y',
      },
      onLoadHub: {
        '#is': 'hub',
        '#sync': true,
        'default': 'def-reset',
        '0': 'v0',
      },
    });
    const hub = flow.getValue('hub') as ReturnType<Flow['createBlock']>;
    const onLoadHub = flow.getValue('onLoadHub') as ReturnType<Flow['createBlock']>;

    Root.run();
    expect(hub.getValue('#output')).toBeUndefined();
    expect(onLoadHub.getValue('#output')).toBe('def-reset');

    // First explicit #call outputs default even after 0 changed.
    hub.setValue('0', 'x1');
    hub.updateValue('#call', new Event('call'));
    expect(hub.getValue('#output')).toBe('def');

    // In onCall mode, _runOnChange is false -> input changes record _lastChanged without immediate output until #call.
    hub.setValue('1', 'y1');
    expect(hub.getValue('#output')).toBe('def');
    hub.updateValue('#call', new Event('call'));
    expect(hub.getValue('#output')).toBe('y1');

    // Disabling calls cleanup() and resets first-run state.
    onLoadHub.updateValue('0', 'v0-changed');
    expect(onLoadHub.getValue('#output')).toBe('v0-changed');

    onLoadHub.setValue('#disabled', true);
    expect(onLoadHub.getValue('#output')).toBeUndefined();

    onLoadHub.setValue('#disabled', false);
    onLoadHub.setValue('0', 'after-reenable');
    Root.run();
    expect(onLoadHub.getValue('#output')).toBe('def-reset');

    flow.destroy();
  });
});
