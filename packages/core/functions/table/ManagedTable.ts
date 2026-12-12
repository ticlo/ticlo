import {BaseFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {type Block} from '../../block/Block.ts';
import {BlockIO} from '../../block/BlockProperty.ts';
import {Event, EventType} from '../../block/Event.ts';
import {
  applyTableEdit,
  convertTableFormat,
  isTableEditAction,
  type ManagedTableFormat,
  type TableEditAction,
} from '../../util/Table.ts';

const managedTableFormats = ['auto', 'object', 'matrix'] as const;

export class ManagedTableFunction extends BaseFunction<Block> {
  private _writingBack = false;
  private _dataOrFormatChanged = true;
  private _pendingActions: TableEditAction[] = [];
  private _nextRowSeq = 1;

  private _writeData(next: unknown): void {
    const dataProp = this._data.getProperty('data', true);
    if (!dataProp) return;
    this._writingBack = true;
    try {
      if (dataProp.isBound()) {
        dataProp.updateValue(next);
      } else {
        dataProp.setValue(next);
      }
    } finally {
      this._writingBack = false;
    }
  }

  inputChanged(input: BlockIO, val: unknown): boolean {
    switch (input._name) {
      case 'data': {
        if (this._writingBack) return false;
        this._dataOrFormatChanged = true;
        return true;
      }
      case 'format': {
        this._dataOrFormatChanged = true;
        return true;
      }
      case 'update': {
        if (Event.check(val) === EventType.TRIGGER) {
          const payload = val instanceof Event ? val.data : val;
          if (isTableEditAction(payload)) {
            this._pendingActions.push(payload);
            return true;
          }
        }
        return false;
      }
      case 'rowKey':
      default:
        return false;
    }
  }

  run() {
    const rawFormat = this._data.getValue('format');
    const format: ManagedTableFormat = rawFormat === 'object' || rawFormat === 'matrix' ? rawFormat : 'auto';
    const rawRowKey = this._data.getValue('rowKey');
    const rowKey = typeof rawRowKey === 'string' && rawRowKey ? rawRowKey : 'key';

    let current = this._data.getValue('data');

    if (this._dataOrFormatChanged) {
      this._dataOrFormatChanged = false;
      if (format === 'object' || format === 'matrix') {
        const converted = convertTableFormat(current, format);
        if (!Object.is(converted, current)) {
          current = converted;
          this._writeData(current);
        }
      }
    }

    if (this._pendingActions.length > 0) {
      const actions = this._pendingActions.splice(0);
      let anyChanged = false;
      let lastAppliedAction: TableEditAction | undefined;
      for (const action of actions) {
        const result = applyTableEdit(current, action, {
          rowKey,
          format,
          generateKey: () => `row_${this._nextRowSeq++}`,
        });
        if (result.changed) {
          current = result.table;
          anyChanged = true;
          lastAppliedAction = action;
        }
      }

      if (anyChanged) {
        this._writeData(current);
        this._data.output(lastAppliedAction, 'lastAction');
      }
    }
  }

  cleanup(): void {
    this._dataOrFormatChanged = true;
    this._pendingActions.length = 0;
    this._data.output(undefined, 'lastAction');
  }
}

globalFunctions.addFactory(ManagedTableFunction, {
  id: 'table:managed',
  name: 'managed',
  category: 'table',
  icon: 'antd:table',
  color: '1bb',
  mode: 'onLoad',
  priority: 1,
  properties: [
    {name: 'data', type: 'table', pinned: true},
    {name: 'format', type: 'select', options: managedTableFormats, default: 'auto'},
    {name: 'rowKey', type: 'string', default: 'key'},
    {name: 'update', type: 'event', pinned: true},
  ],
  optional: {
    lastAction: {name: 'lastAction', type: 'object', readonly: true},
  },
});
