import {expect} from 'vitest';
import {applyTableEdit, convertTableFormat, isTableEditAction, openTable, type MatrixTable} from '../Table.ts';

describe('Table adapter and edit helpers', () => {
  it('opens object, matrix, array, and empty tables with column-key mapping', () => {
    const objRows = [
      {key: '1', name: 'Alice', age: 32},
      {key: '2', name: 'Bob', age: 28},
    ];
    const objAdapter = openTable(objRows);
    expect(objAdapter.format).toBe('object');
    expect(objAdapter.rows).toBe(objRows);
    expect(objAdapter.colKey('name')).toBe('name');
    expect(objAdapter.colKey('__proto__')).toBeUndefined();
    expect(objAdapter.colKey('')).toBeUndefined();
    expect(objAdapter.readCell(objRows[0], objAdapter.colKey('name'))).toBe('Alice');
    expect(objAdapter.readByName(objRows[1], 'age')).toBe(28);
    expect(objAdapter.readByName(objRows[0], '__proto__')).toBeUndefined();

    const matrix = {
      columns: [
        {name: 'id', type: 'number' as const},
        {name: 'title', type: 'string' as const},
        {name: 'done', type: 'toggle' as const},
      ],
      rows: [
        [101, 'Write spec', true],
        [102, 'Run tests', false],
      ],
    };
    const matAdapter = openTable(matrix);
    expect(matAdapter.format).toBe('matrix');
    expect(matAdapter.rows).toBe(matrix.rows);
    expect(matAdapter.colKey('id')).toBe(0);
    expect(matAdapter.colKey('title')).toBe(1);
    expect(matAdapter.colKey('missing')).toBeUndefined();
    expect(matAdapter.readCell(matrix.rows[0], matAdapter.colKey('title'))).toBe('Write spec');
    expect(matAdapter.readCell(matrix.rows[0], undefined)).toBeUndefined();
    expect(matAdapter.toRowObject(matrix.rows[1])).toEqual({id: 102, title: 'Run tests', done: false});

    const arrAdapter = openTable([
      ['a', 1],
      ['b', 2],
    ]);
    expect(arrAdapter.format).toBe('array');
    expect(arrAdapter.colKey('1')).toBe(1);
    expect(arrAdapter.readByName(['a', 1], '1')).toBe(1);

    const emptyMatrix = openTable([], {format: 'matrix'});
    expect(emptyMatrix.format).toBe('matrix');
    expect(emptyMatrix.wrap([[1]])).toEqual({columns: [], rows: [[1]]});
  });

  it('clones and patches single rows with structural sharing', () => {
    const row1 = {key: '1', name: 'Alice', age: 32};
    const row2 = {key: '2', name: 'Bob', age: 28};
    const origObj = [row1, row2];

    const resObj = applyTableEdit(origObj, {
      action: 'updateCell',
      rowKey: '2',
      rowIndex: 0, // intentionally mismatched index to verify rowKey takes precedence
      column: 'age',
      value: 29,
    });
    expect(resObj.changed).toBe(true);
    const nextObj = resObj.table as typeof origObj;
    expect(nextObj).not.toBe(origObj);
    expect(nextObj[0]).toBe(row1); // untouched row preserves reference
    expect(nextObj[1]).toEqual({key: '2', name: 'Bob', age: 29});
    expect(row2.age).toBe(28); // original row not mutated

    const matRow1 = [1, 'Alice', 32];
    const matRow2 = [2, 'Bob', 28];
    const origMatrix = {
      columns: [
        {name: 'id', type: 'number' as const},
        {name: 'name', type: 'string' as const},
        {name: 'age', type: 'number' as const},
      ],
      rows: [matRow1, matRow2],
    };
    const resMatrix = applyTableEdit(
      origMatrix,
      {
        action: 'updateRow',
        rowKey: 2,
        values: {name: 'Bobby', age: 30, unknownCol: 'ignored'},
      },
      {rowKey: 'id'}
    );
    expect(resMatrix.changed).toBe(true);
    const nextMatrix = resMatrix.table as typeof origMatrix;
    expect(nextMatrix.rows[0]).toBe(matRow1);
    expect(nextMatrix.rows[1]).toEqual([2, 'Bobby', 30]);
    expect(matRow2).toEqual([2, 'Bob', 28]);
  });

  it('supports addRow with unique key generation, deleteRow, and replaceAll', () => {
    const orig = [{key: 'row_1', name: 'Alice'}];
    const added = applyTableEdit(orig, {action: 'addRow', row: {name: 'Bob'}});
    expect(added.changed).toBe(true);
    const addedRows = added.table as Array<Record<string, unknown>>;
    expect(addedRows).toHaveLength(2);
    expect(addedRows[1].key).toBe('row_2');
    expect(addedRows[1].name).toBe('Bob');

    const addedStart = applyTableEdit(addedRows, {
      action: 'addRow',
      row: {key: 'first', name: 'Zero'},
      position: 'start',
    });
    expect((addedStart.table as Array<Record<string, unknown>>)[0]).toEqual({key: 'first', name: 'Zero'});

    const deleted = applyTableEdit(addedStart.table, {action: 'deleteRow', rowKey: 'row_2'});
    expect(deleted.changed).toBe(true);
    expect((deleted.table as Array<Record<string, unknown>>).map((r) => r.key)).toEqual(['first', 'row_1']);

    // Add row to empty matrix infers columns
    const emptyMat: MatrixTable = {columns: [], rows: []};
    const addedMat = applyTableEdit(emptyMat, {action: 'addRow', row: {name: 'First', score: 10}});
    expect(addedMat.changed).toBe(true);
    expect(addedMat.table).toEqual({
      columns: [
        {name: 'key', type: 'string'},
        {name: 'name', type: 'any'},
        {name: 'score', type: 'any'},
      ],
      rows: [['row_1', 'First', 10]],
    });

    const replaced = applyTableEdit(orig, {action: 'replaceAll', data: [{key: 'x', name: 'X'}]}, {format: 'matrix'});
    expect(replaced.changed).toBe(true);
    expect(replaced.table).toEqual({
      columns: [
        {name: 'key', type: 'any'},
        {name: 'name', type: 'any'},
      ],
      rows: [['x', 'X']],
    });
  });

  it('returns changed: false for no-ops and unknown targets, and converts formats cleanly', () => {
    const data = [{key: '1', name: 'Alice'}];
    expect(applyTableEdit(data, {action: 'updateCell', rowKey: '1', column: 'name', value: 'Alice'}).changed).toBe(
      false
    );
    expect(applyTableEdit(data, {action: 'updateCell', rowKey: 'missing', column: 'name', value: 'Bob'}).changed).toBe(
      false
    );
    expect(applyTableEdit(data, {action: 'deleteRow', rowKey: 'missing'}).changed).toBe(false);
    expect(applyTableEdit(data, {action: 'updateRow', rowKey: '1', values: {name: 'Alice'}}).changed).toBe(false);

    const matrix = convertTableFormat(data, 'matrix');
    expect(matrix).toEqual({
      columns: [
        {name: 'key', type: 'any'},
        {name: 'name', type: 'any'},
      ],
      rows: [['1', 'Alice']],
    });
    expect(convertTableFormat(matrix, 'object')).toEqual(data);
    expect(convertTableFormat(undefined, 'matrix')).toEqual({columns: [], rows: []});
    expect(convertTableFormat(undefined, 'object')).toEqual([]);

    expect(isTableEditAction({action: 'updateCell', column: 'name', value: 'x'})).toBe(true);
    expect(isTableEditAction({action: 'updateCell', column: '', value: 'x'})).toBe(false);
    expect(isTableEditAction({action: 'updateRow', values: {a: 1}})).toBe(true);
    expect(isTableEditAction({action: 'updateRow', values: 'bad'})).toBe(false);
    expect(isTableEditAction({action: 'invalid'})).toBe(false);
  });
});
