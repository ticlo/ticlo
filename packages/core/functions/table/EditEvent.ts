import {BaseFunction} from '../../block/BlockFunction.ts';
import {type Block} from '../../block/Block.ts';
import {Event, NO_EMIT} from '../../block/Event.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {isPlainRecord} from '../../util/Table.ts';

const tableEditActionNames = ['updateCell', 'updateRow', 'addRow', 'deleteRow', 'replaceAll'] as const;
type TableEditActionName = (typeof tableEditActionNames)[number];

export class TableEditEventFunction extends BaseFunction<Block> {
  run() {
    const rawAction = this._data.getValue('action');
    const action: TableEditActionName =
      typeof rawAction === 'string' && (tableEditActionNames as readonly string[]).includes(rawAction)
        ? (rawAction as TableEditActionName)
        : rawAction === undefined
          ? 'updateCell'
          : ('' as TableEditActionName);

    if (!action) {
      return NO_EMIT;
    }

    const rawRowKey = this._data.getValue('rowKey');
    const rowKey =
      (typeof rawRowKey === 'string' && rawRowKey !== '') ||
      (typeof rawRowKey === 'number' && Number.isFinite(rawRowKey))
        ? rawRowKey
        : undefined;

    const rawRowIndex = this._data.getValue('rowIndex');
    const rowIndex = typeof rawRowIndex === 'number' && Number.isInteger(rawRowIndex) ? rawRowIndex : undefined;

    let payload: Record<string, unknown>;
    switch (action) {
      case 'updateCell': {
        const rawCol = this._data.getValue('column');
        payload = {
          action: 'updateCell',
          ...(rowKey !== undefined ? {rowKey} : undefined),
          ...(rowIndex !== undefined ? {rowIndex} : undefined),
          ...(typeof rawCol === 'string' && rawCol !== '' ? {column: rawCol} : undefined),
          value: this._data.getValue('value'),
        };
        break;
      }
      case 'updateRow': {
        const rawValues = this._data.getValue('values');
        if (!isPlainRecord(rawValues)) {
          return NO_EMIT;
        }
        payload = {
          action: 'updateRow',
          ...(rowKey !== undefined ? {rowKey} : undefined),
          ...(rowIndex !== undefined ? {rowIndex} : undefined),
          values: {...rawValues},
        };
        break;
      }
      case 'addRow': {
        const rawRow = this._data.getValue('row');
        const row = isPlainRecord(rawRow) ? {...rawRow} : Array.isArray(rawRow) ? rawRow.slice() : undefined;
        const rawPosition = this._data.getValue('position');
        const position = rawPosition === 'start' || rawPosition === 'end' ? rawPosition : undefined;
        const rawIndex = this._data.getValue('index');
        const index = typeof rawIndex === 'number' && Number.isFinite(rawIndex) ? rawIndex : undefined;
        payload = {
          action: 'addRow',
          ...(row !== undefined ? {row} : undefined),
          ...(position !== undefined ? {position} : undefined),
          ...(index !== undefined ? {index} : undefined),
        };
        break;
      }
      case 'deleteRow': {
        payload = {
          action: 'deleteRow',
          ...(rowKey !== undefined ? {rowKey} : undefined),
          ...(rowIndex !== undefined ? {rowIndex} : undefined),
        };
        break;
      }
      case 'replaceAll': {
        payload = {
          action: 'replaceAll',
          data: this._data.getValue('data'),
        };
        break;
      }
    }

    this._data.output(new Event(action, payload));
  }

  cleanup(): void {
    this._data.output(undefined);
  }
}

globalFunctions.addFactory(TableEditEventFunction, {
  id: 'table:edit-event',
  name: 'edit-event',
  category: 'table',
  icon: 'svg:table-frame  12+2:e',
  color: '1bb',
  mode: 'onCall',
  priority: 1,
  properties: [
    {name: 'action', type: 'select', options: tableEditActionNames, default: 'updateCell', pinned: true},
    {name: 'rowKey', type: 'any', types: ['string', 'number']},
    {name: 'column', type: 'string'},
    {name: 'value', type: 'any'},
    {name: 'values', type: 'object'},
    {name: 'row', type: 'any', types: ['object', 'array']},
    {name: '#output', type: 'event', readonly: true, pinned: true},
  ],
  optional: {
    rowIndex: {name: 'rowIndex', type: 'number', step: 1},
    position: {name: 'position', type: 'select', options: ['end', 'start']},
    index: {name: 'index', type: 'number', step: 1},
    data: {name: 'data', type: 'table'},
  },
});
