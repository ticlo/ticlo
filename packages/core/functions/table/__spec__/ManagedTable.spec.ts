import {expect} from 'vitest';
import '../ManagedTable.ts';
import {Flow, Root} from '../../../block/Flow.ts';
import {Event} from '../../../block/Event.ts';

describe('table:managed', () => {
  it('writes edits directly to data, persists in flow.save(), and updates lastAction without using #output', () => {
    const flow = new Flow();
    flow.load({
      mt: {
        '#is': 'table:managed',
        '#optional': ['lastAction'],
        'data': [
          {key: '1', name: 'Alice', age: 32},
          {key: '2', name: 'Bob', age: 28},
        ],
      },
    });
    const tbl = flow.getValue('mt') as ReturnType<Flow['createBlock']>;

    Root.run();
    expect(tbl.getValue('#output')).toBeUndefined();
    expect(tbl.getValue('data')).toEqual([
      {key: '1', name: 'Alice', age: 32},
      {key: '2', name: 'Bob', age: 28},
    ]);

    tbl.updateValue('update', new Event('updateCell', {action: 'updateCell', rowKey: '1', column: 'age', value: 33}));
    Root.run();

    expect(tbl.getValue('#output')).toBeUndefined();
    expect(tbl.getValue('data')).toEqual([
      {key: '1', name: 'Alice', age: 33},
      {key: '2', name: 'Bob', age: 28},
    ]);
    expect(tbl.getValue('lastAction')).toEqual({
      action: 'updateCell',
      rowKey: '1',
      column: 'age',
      value: 33,
    });
    expect((flow.save().mt as Record<string, unknown>).data).toEqual([
      {key: '1', name: 'Alice', age: 33},
      {key: '2', name: 'Bob', age: 28},
    ]);

    tbl.updateValue('update', new Event('addRow', {action: 'addRow', row: {name: 'Charlie', age: 25}}));
    Root.run();
    const afterAdd = tbl.getValue('data') as Array<Record<string, unknown>>;
    expect(afterAdd).toHaveLength(3);
    expect(afterAdd[2]).toEqual({key: 'row_1', name: 'Charlie', age: 25});

    tbl.updateValue('update', new Event('deleteRow', {action: 'deleteRow', rowKey: '2'}));
    Root.run();
    expect((tbl.getValue('data') as Array<Record<string, unknown>>).map((r) => r.name)).toEqual(['Alice', 'Charlie']);

    flow.destroy();
  });

  it('converts data format in place (auto, object, matrix) and supports custom rowKey', () => {
    const flow = new Flow();
    flow.load({
      mt: {
        '#is': 'table:managed',
        'format': 'matrix',
        'rowKey': 'id',
        'data': [
          {id: 'a', label: 'First'},
          {id: 'b', label: 'Second'},
        ],
      },
    });
    const tbl = flow.getValue('mt') as ReturnType<Flow['createBlock']>;

    Root.run();
    expect(tbl.getValue('data')).toEqual({
      columns: [
        {name: 'id', type: 'any'},
        {name: 'label', type: 'any'},
      ],
      rows: [
        ['a', 'First'],
        ['b', 'Second'],
      ],
    });

    tbl.updateValue('update', new Event('updateRow', {action: 'updateRow', rowKey: 'b', values: {label: 'Updated'}}));
    Root.run();
    expect(tbl.getValue('data')).toEqual({
      columns: [
        {name: 'id', type: 'any'},
        {name: 'label', type: 'any'},
      ],
      rows: [
        ['a', 'First'],
        ['b', 'Updated'],
      ],
    });

    tbl.setValue('format', 'object');
    Root.run();
    expect(tbl.getValue('data')).toEqual([
      {id: 'a', label: 'First'},
      {id: 'b', label: 'Updated'},
    ]);

    flow.destroy();
  });

  it('preserves binding when data is bound and updates runtime value without feedback loops', () => {
    const flow = new Flow();
    flow.load({
      src: {
        '#is': 'create-object',
        '#extend': {rows: [{key: '1', name: 'Bound'}]},
      },
      mtBound: {
        '#is': 'table:managed',
        '~data': '##.src.#output.rows',
      },
    });
    const mtBound = flow.getValue('mtBound') as ReturnType<Flow['createBlock']>;
    Root.run();
    expect(mtBound.getValue('data')).toEqual([{key: '1', name: 'Bound'}]);

    mtBound.updateValue(
      'update',
      new Event('updateCell', {action: 'updateCell', rowKey: '1', column: 'name', value: 'Edited'})
    );
    Root.run();
    expect(mtBound.getValue('data')).toEqual([{key: '1', name: 'Edited'}]);
    expect(mtBound.getProperty('data').isBound()).toBe(true);

    flow.destroy();
  });

  it('ignores void/stale events and preserves data across disable/cleanup', () => {
    const flow = new Flow();
    flow.load({
      mt: {
        '#is': 'table:managed',
        '#optional': ['lastAction'],
        'data': [{key: '1', name: 'Initial'}],
      },
    });
    const tbl = flow.getValue('mt') as ReturnType<Flow['createBlock']>;
    Root.run();

    const staleEvent = new Event('updateCell', {action: 'updateCell', rowKey: '1', column: 'name', value: 'Stale'});
    Event._uid.next(); // advance tick so staleEvent becomes VOID
    tbl.updateValue('update', staleEvent);
    Root.run();
    expect(tbl.getValue('data')).toEqual([{key: '1', name: 'Initial'}]);

    tbl.updateValue(
      'update',
      new Event('updateCell', {action: 'updateCell', rowKey: '1', column: 'name', value: 'Modified'})
    );
    Root.run();
    expect(tbl.getValue('data')).toEqual([{key: '1', name: 'Modified'}]);
    expect(tbl.getValue('lastAction')).toEqual({
      action: 'updateCell',
      rowKey: '1',
      column: 'name',
      value: 'Modified',
    });

    // Disabling runs cleanup() -> clears lastAction while keeping data intact.
    tbl.setValue('#disabled', true);
    expect(tbl.getValue('data')).toEqual([{key: '1', name: 'Modified'}]);
    expect(tbl.getValue('lastAction')).toBeUndefined();

    flow.destroy();
  });
});
