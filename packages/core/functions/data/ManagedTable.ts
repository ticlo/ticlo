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
  private _initialized = false;
  private _current: unknown;
  private _writingBack = false;
  private _dataChanged = false;
  private _formatChanged = false;
  private _resetRequested = false;
  private _pendingActions: TableEditAction[] = [];
  private _nextRowSeq = 1;

  inputChanged(input: BlockIO, val: unknown): boolean {
    switch (input._name) {
      case 'data': {
        if (this._writingBack) return false;
        this._dataChanged = true;
        return true;
      }
      case 'format': {
        this._formatChanged = true;
        return true;
      }
      case 'reset': {
        if (Event.check(val) === EventType.TRIGGER) {
          this._resetRequested = true;
          return true;
        }
        return false;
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
      case 'saveToData':
      default:
        return false;
    }
  }

  run() {
    const rawFormat = this._data.getValue('format');
    const format: ManagedTableFormat = rawFormat === 'object' || rawFormat === 'matrix' ? rawFormat : 'auto';
    const rawRowKey = this._data.getValue('rowKey');
    const rowKey = typeof rawRowKey === 'string' && rawRowKey ? rawRowKey : 'key';
    const saveToData = Boolean(this._data.getValue('saveToData'));

    if (!this._initialized || this._dataChanged || this._resetRequested) {
      const rawData = this._data.getValue('data');
      if (format === 'object' || format === 'matrix') {
        this._current = convertTableFormat(rawData, format);
      } else {
        this._current = rawData === undefined ? [] : rawData;
      }
      this._initialized = true;
      this._dataChanged = false;
      this._resetRequested = false;
      this._formatChanged = false;
      this._data.output(this._current);
      this._data.output(false, 'dirty');
    } else if (this._formatChanged) {
      this._formatChanged = false;
      if (format === 'object' || format === 'matrix') {
        this._current = convertTableFormat(this._current, format);
      }
      this._data.output(this._current);
    }

    if (this._pendingActions.length > 0) {
      const actions = this._pendingActions.splice(0);
      let anyChanged = false;
      let lastAppliedAction: TableEditAction | undefined;
      for (const action of actions) {
        const result = applyTableEdit(this._current, action, {
          rowKey,
          format,
          generateKey: () => `row_${this._nextRowSeq++}`,
        });
        if (result.changed) {
          this._current = result.table;
          anyChanged = true;
          lastAppliedAction = action;
        }
      }

      if (anyChanged) {
        this._data.output(this._current);
        this._data.output(lastAppliedAction, 'lastAction');
        if (saveToData) {
          const dataProp = this._data.getProperty('data', true);
          if (dataProp && !dataProp.isBound()) {
            this._writingBack = true;
            try {
              dataProp.setValue(this._current);
            } finally {
              this._writingBack = false;
            }
            this._data.output(false, 'dirty');
          } else {
            this._data.output(true, 'dirty');
          }
        } else {
          this._data.output(true, 'dirty');
        }
      }
    }
  }

  cleanup(): void {
    this._initialized = false;
    this._current = undefined;
    this._dataChanged = false;
    this._formatChanged = false;
    this._resetRequested = false;
    this._pendingActions.length = 0;
    this._data.output(undefined);
    this._data.output(undefined, 'dirty');
    this._data.output(undefined, 'lastAction');
  }
}

globalFunctions.addFactory(ManagedTableFunction, {
  name: 'managed-table',
  icon: 'antd:table',
  mode: 'onLoad',
  priority: 1,
  properties: [
    {name: 'data', type: 'table', pinned: true},
    {name: 'format', type: 'select', options: managedTableFormats, default: 'auto'},
    {name: 'rowKey', type: 'string', default: 'key'},
    {name: 'saveToData', type: 'toggle', default: false},
    {name: 'update', type: 'event', pinned: true},
    {name: 'reset', type: 'event'},
    {name: '#output', type: 'table', readonly: true, pinned: true},
  ],
  optional: {
    dirty: {name: 'dirty', type: 'toggle', readonly: true},
    lastAction: {name: 'lastAction', type: 'object', readonly: true},
  },
  category: 'data',
  color: '1bb',
});
