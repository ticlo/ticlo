import {expect} from 'vitest';
import '../EditEvent.ts';
import '../ManagedTable.ts';
import '../../event/Hub.ts';
import {Flow, Root} from '../../../block/Flow.ts';
import {Event} from '../../../block/Event.ts';

describe('table:edit-event', () => {
  it('emits sanitized events for all 5 actions only on #call and omits unset optional fields', () => {
    const flow = new Flow();
    flow.load({
      ev: {
        '#is': 'table:edit-event',
        'action': 'updateCell',
        'column': 'name',
        'value': 'Alice',
      },
    });
    const ev = flow.getValue('ev') as ReturnType<Flow['createBlock']>;

    // mode: 'onCall' -> does not emit on load or input change
    Root.run();
    expect(ev.getValue('#output')).toBeUndefined();

    ev.setValue('value', 'Alicia');
    Root.run();
    expect(ev.getValue('#output')).toBeUndefined();

    // updateCell with omitted rowKey/rowIndex
    ev.updateValue('#call', new Event('call'));
    Root.run();
    const cellEvt = ev.getValue('#output') as Event;
    expect(cellEvt).toBeInstanceOf(Event);
    expect(cellEvt.type).toBe('updateCell');
    expect(cellEvt.data).toEqual({
      action: 'updateCell',
      column: 'name',
      value: 'Alicia',
    });
    expect('rowKey' in cellEvt.data).toBe(false);
    expect('rowIndex' in cellEvt.data).toBe(false);

    // updateRow requires plain object values; non-object returns NO_EMIT
    ev.setValue('action', 'updateRow');
    ev.setValue('values', 'not-an-object');
    ev.updateValue('#call', new Event('call'));
    Root.run();
    expect(ev.getValue('#output')).toBe(cellEvt);

    ev.setValue('rowKey', 'k1');
    ev.setValue('values', {name: 'Bob', age: 30});
    ev.updateValue('#call', new Event('call'));
    Root.run();
    const rowEvt = ev.getValue('#output') as Event;
    expect(rowEvt.type).toBe('updateRow');
    expect(rowEvt.data).toEqual({
      action: 'updateRow',
      rowKey: 'k1',
      values: {name: 'Bob', age: 30},
    });

    // addRow with position and index
    ev.setValue('action', 'addRow');
    ev.setValue('row', {name: 'Charlie'});
    ev.setValue('position', 'start');
    ev.setValue('index', 1);
    ev.updateValue('#call', new Event('call'));
    Root.run();
    const addEvt = ev.getValue('#output') as Event;
    expect(addEvt.type).toBe('addRow');
    expect(addEvt.data).toEqual({
      action: 'addRow',
      row: {name: 'Charlie'},
      position: 'start',
      index: 1,
    });

    // deleteRow
    ev.setValue('action', 'deleteRow');
    ev.setValue('rowKey', 42);
    ev.setValue('rowIndex', 2);
    ev.updateValue('#call', new Event('call'));
    Root.run();
    const delEvt = ev.getValue('#output') as Event;
    expect(delEvt.type).toBe('deleteRow');
    expect(delEvt.data).toEqual({
      action: 'deleteRow',
      rowKey: 42,
      rowIndex: 2,
    });

    // replaceAll
    ev.setValue('action', 'replaceAll');
    ev.setValue('data', [{key: '9', name: 'Replaced'}]);
    ev.updateValue('#call', new Event('call'));
    Root.run();
    const repEvt = ev.getValue('#output') as Event;
    expect(repEvt.type).toBe('replaceAll');
    expect(repEvt.data).toEqual({
      action: 'replaceAll',
      data: [{key: '9', name: 'Replaced'}],
    });

    // cleanup clears #output
    ev.setValue('#disabled', true);
    expect(ev.getValue('#output')).toBeUndefined();

    flow.destroy();
  });

  it('produces fresh distinct Event instances on repeated identical #call triggers into table:managed via hub', () => {
    const flow = new Flow();
    flow.load({
      addEv: {
        '#is': 'table:edit-event',
        'action': 'addRow',
        'row': {name: 'New Row'},
      },
      hub: {
        '#is': 'event:hub',
        '#sync': true,
        '~0': '##.addEv.#output',
      },
      mt: {
        '#is': 'table:managed',
        'data': [{key: '1', name: 'Initial'}],
        '~update': '##.hub.#output',
      },
    });
    const addEv = flow.getValue('addEv') as ReturnType<Flow['createBlock']>;
    const mt = flow.getValue('mt') as ReturnType<Flow['createBlock']>;

    Root.run();
    expect(mt.getValue('data')).toHaveLength(1);

    // First click
    addEv.updateValue('#call', new Event('click'));
    Root.run();
    const firstOut = addEv.getValue('#output') as Event;
    expect(mt.getValue('data')).toEqual([
      {key: '1', name: 'Initial'},
      {key: 'row_1', name: 'New Row'},
    ]);

    // Second click with identical inputs -> produces a new Event and adds another row
    addEv.updateValue('#call', new Event('click'));
    Root.run();
    const secondOut = addEv.getValue('#output') as Event;
    expect(secondOut).not.toBe(firstOut);
    expect(mt.getValue('data')).toEqual([
      {key: '1', name: 'Initial'},
      {key: 'row_1', name: 'New Row'},
      {key: 'row_2', name: 'New Row'},
    ]);

    flow.destroy();
  });
});
