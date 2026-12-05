import {expect} from 'vitest';
import '../ManagedTable.ts';
import {Flow, Root} from '../../../block/Flow.ts';
import {Event} from '../../../block/Event.ts';

describe('ManagedTable', () => {
  it('loads data, applies update events, tracks dirty/lastAction, and resets', () => {
    const flow = new Flow();
    const tbl = flow.createBlock('mt');
    tbl._load({
      '#is': 'managed-table',
      '#optional': ['dirty', 'lastAction'],
      'data': [
        {key: '1', name: 'Alice', age: 32},
        {key: '2', name: 'Bob', age: 28},
      ],
    });

    Root.run();
    expect(tbl.getValue('#output')).toEqual([
      {key: '1', name: 'Alice', age: 32},
      {key: '2', name: 'Bob', age: 28},
    ]);
    expect(tbl.getValue('dirty')).toBe(false);

    tbl.updateValue('update', new Event('updateCell', {action: 'updateCell', rowKey: '1', column: 'age', value: 33}));
    Root.run();

    expect(tbl.getValue('#output')).toEqual([
      {key: '1', name: 'Alice', age: 33},
      {key: '2', name: 'Bob', age: 28},
    ]);
    expect(tbl.getValue('dirty')).toBe(true);
    expect(tbl.getValue('lastAction')).toEqual({
      action: 'updateCell',
      rowKey: '1',
      column: 'age',
      value: 33,
    });
    // saveToData is false -> original saved data untouched
    expect((tbl.getValue('data') as Array<Record<string, unknown>>)[0].age).toBe(32);

    tbl.updateValue('update', new Event('addRow', {action: 'addRow', row: {name: 'Charlie', age: 25}}));
    Root.run();
    const afterAdd = tbl.getValue('#output') as Array<Record<string, unknown>>;
    expect(afterAdd).toHaveLength(3);
    expect(afterAdd[2]).toEqual({key: 'row_1', name: 'Charlie', age: 25});

    tbl.updateValue('update', new Event('deleteRow', {action: 'deleteRow', rowKey: '2'}));
    Root.run();
    expect((tbl.getValue('#output') as Array<Record<string, unknown>>).map((r) => r.name)).toEqual([
      'Alice',
      'Charlie',
    ]);

    tbl.updateValue('reset', new Event('reset'));
    Root.run();
    expect(tbl.getValue('#output')).toEqual([
      {key: '1', name: 'Alice', age: 32},
      {key: '2', name: 'Bob', age: 28},
    ]);
    expect(tbl.getValue('dirty')).toBe(false);

    flow.destroy();
  });

  it('supports format option (auto, object, matrix) and custom rowKey', () => {
    const flow = new Flow();
    const tbl = flow.createBlock('mt');
    tbl._load({
      '#is': 'managed-table',
      'format': 'matrix',
      'rowKey': 'id',
      'data': [
        {id: 'a', label: 'First'},
        {id: 'b', label: 'Second'},
      ],
    });

    Root.run();
    expect(tbl.getValue('#output')).toEqual({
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
    expect(tbl.getValue('#output')).toEqual({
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
    expect(tbl.getValue('#output')).toEqual([
      {id: 'a', label: 'First'},
      {id: 'b', label: 'Updated'},
    ]);

    flow.destroy();
  });

  it('writes back to data when saveToData is true without feedback loops or overwriting bound data', () => {
    const flow = new Flow();
    flow.load({
      mt: {
        '#is': 'managed-table',
        '#optional': ['dirty'],
        'saveToData': true,
        'data': [{key: '1', name: 'Alice'}],
      },
    });
    const tbl = flow.getValue('mt') as ReturnType<Flow['createBlock']>;

    Root.run();
    tbl.updateValue(
      'update',
      new Event('updateCell', {action: 'updateCell', rowKey: '1', column: 'name', value: 'Alicia'})
    );
    Root.run();

    expect(tbl.getValue('#output')).toEqual([{key: '1', name: 'Alicia'}]);
    expect(tbl.getValue('data')).toEqual([{key: '1', name: 'Alicia'}]);
    expect(tbl.getValue('dirty')).toBe(false);
    expect((flow.save().mt as Record<string, unknown>).data).toEqual([{key: '1', name: 'Alicia'}]);
    flow.destroy();

    // When data is bound, saveToData must not overwrite the binding.
    const flow2 = new Flow();
    flow2.load({
      src: {
        '#is': 'create-object',
        '#extend': {rows: [{key: '1', name: 'Bound'}]},
      },
      mtBound: {
        '#is': 'managed-table',
        '#optional': ['dirty'],
        'saveToData': true,
        '~data': '##.src.#output.rows',
      },
    });
    const mtBound = flow2.getValue('mtBound') as ReturnType<Flow['createBlock']>;
    Root.run();
    expect(mtBound.getValue('#output')).toEqual([{key: '1', name: 'Bound'}]);

    mtBound.updateValue(
      'update',
      new Event('updateCell', {action: 'updateCell', rowKey: '1', column: 'name', value: 'Edited'})
    );
    Root.run();
    expect(mtBound.getValue('#output')).toEqual([{key: '1', name: 'Edited'}]);
    expect(mtBound.getProperty('data').isBound()).toBe(true);
    expect(mtBound.getValue('dirty')).toBe(true);

    flow2.destroy();
  });

  it('ignores void/stale events and resets when external data changes', () => {
    const flow = new Flow();
    const tbl = flow.createBlock('mt');
    tbl._load({
      '#is': 'managed-table',
      '#optional': ['dirty'],
      'data': [{key: '1', name: 'Initial'}],
    });
    Root.run();

    const staleEvent = new Event('updateCell', {action: 'updateCell', rowKey: '1', column: 'name', value: 'Stale'});
    Event._uid.next(); // advance tick so staleEvent becomes VOID
    tbl.updateValue('update', staleEvent);
    Root.run();
    expect(tbl.getValue('#output')).toEqual([{key: '1', name: 'Initial'}]);

    // Valid edit then external data replacement
    tbl.updateValue(
      'update',
      new Event('updateCell', {action: 'updateCell', rowKey: '1', column: 'name', value: 'Modified'})
    );
    Root.run();
    expect(tbl.getValue('dirty')).toBe(true);

    tbl.setValue('data', [{key: '2', name: 'Fresh'}]);
    Root.run();
    expect(tbl.getValue('#output')).toEqual([{key: '2', name: 'Fresh'}]);
    expect(tbl.getValue('dirty')).toBe(false);

    flow.destroy();
  });
});
