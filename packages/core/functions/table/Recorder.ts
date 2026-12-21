import type {Block} from '../../block/Block.ts';
import {BaseFunction} from '../../block/BlockFunction.ts';
import {BlockIO} from '../../block/BlockProperty.ts';
import {Event, EventType} from '../../block/Event.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {getInputsArray} from '../../block/FunctonData.ts';
import {type MatrixColumnDesc, buildTableFromMatrix, isEmptyCellValue, isUnsafeKey} from '../../util/Table.ts';
import {toHistoryEpochMs} from '../history/HistoryClient.ts';

const RECORDER_FORMATS = ['matrix', 'object'] as const;
const RECORDER_FIELDS = ['name', 'value'] as const;

interface RecordedRow {
  ts: number;
  values: Record<string, unknown>;
}

/** Stateful function that records changing named values into a bounded ring-buffer table. */
export class TableRecorderFunction extends BaseFunction<Block> {
  private _records: RecordedRow[] = [];
  private _pendingValueChange = false;
  private _pendingReset = false;
  private _needsEmit = true;

  initInputs(): void {
    const enabled = this._data.getValue('enabled') !== false;
    if (!enabled) return;
    const ignoreEmpty = Boolean(this._data.getValue('ignoreEmpty'));
    const rawEntries = getInputsArray(this._data, '', 1, RECORDER_FIELDS);
    for (let i = 0; i < rawEntries.length; ++i) {
      const val = rawEntries[i]?.value;
      if (val !== undefined && (!ignoreEmpty || !isEmptyCellValue(val))) {
        this._pendingValueChange = true;
        break;
      }
    }
  }

  inputChanged(input: BlockIO, val: unknown): boolean {
    const name = input._name;
    if (name === 'reset') {
      if (Event.check(val) === EventType.TRIGGER) {
        this._pendingReset = true;
        return true;
      }
      return false;
    }
    if (name === 'time' || name === 'ignoreEmpty') {
      return false;
    }
    if (
      name === 'enabled' ||
      name === 'format' ||
      name === 'maxRows' ||
      name === 'timeWindow' ||
      name === 'timestampColumn' ||
      name === '[]' ||
      name.startsWith('name')
    ) {
      this._needsEmit = true;
      return true;
    }
    if (name.startsWith('value')) {
      const enabled = this._data.getValue('enabled') !== false;
      const ignoreEmpty = Boolean(this._data.getValue('ignoreEmpty'));
      if (enabled && val !== undefined && (!ignoreEmpty || !isEmptyCellValue(val))) {
        this._pendingValueChange = true;
        return true;
      }
      return false;
    }
    return false;
  }

  run(): void {
    if (this._pendingReset) {
      this._pendingReset = false;
      this._pendingValueChange = false;
      this._records.length = 0;
      this._needsEmit = true;
    }

    const enabled = this._data.getValue('enabled') !== false;
    const rawFormat = this._data.getValue('format');
    const targetFormat = rawFormat === 'object' ? 'object' : 'matrix';
    const rawTsCol = this._data.getValue('timestampColumn');
    const tsColName = typeof rawTsCol === 'string' && rawTsCol !== '' && !isUnsafeKey(rawTsCol) ? rawTsCol : 'ts';

    const rawMaxRows = this._data.getValue('maxRows');
    const maxRows =
      typeof rawMaxRows === 'number' && Number.isFinite(rawMaxRows) && rawMaxRows > 0 ? Math.trunc(rawMaxRows) : 0;

    const rawWindowSec = this._data.getValue('timeWindow');
    const timeWindowMs =
      typeof rawWindowSec === 'number' && Number.isFinite(rawWindowSec) && rawWindowSec > 0 ? rawWindowSec * 1000 : 0;

    const rawEntries = getInputsArray(this._data, '', 1, RECORDER_FIELDS);
    const colNames: string[] = [];
    const snapshot: Record<string, unknown> = {};
    const seenNames = new Set<string>();

    for (let i = 0; i < rawEntries.length; ++i) {
      const entry = rawEntries[i];
      if (!entry || typeof entry !== 'object') continue;
      const colName = entry.name;
      if (typeof colName !== 'string' || colName === '' || isUnsafeKey(colName) || colName === tsColName) {
        continue;
      }
      if (!seenNames.has(colName)) {
        seenNames.add(colName);
        colNames.push(colName);
      }
      snapshot[colName] = entry.value;
    }

    const rawTime = this._data.getValue('time');
    const nowTs = rawTime !== undefined ? (toHistoryEpochMs(rawTime) ?? Date.now()) : Date.now();

    if (this._pendingValueChange) {
      this._pendingValueChange = false;
      if (enabled && colNames.length > 0) {
        this._records.push({ts: nowTs, values: snapshot});
        this._needsEmit = true;
      }
    }

    let pruned = false;
    if (maxRows > 0 && this._records.length > maxRows) {
      this._records.splice(0, this._records.length - maxRows);
      pruned = true;
    }
    if (timeWindowMs > 0 && this._records.length > 0) {
      const refTs = Math.max(nowTs, this._records[this._records.length - 1].ts);
      const cutoff = refTs - timeWindowMs;
      let dropCount = 0;
      while (dropCount < this._records.length && this._records[dropCount].ts < cutoff) {
        dropCount += 1;
      }
      if (dropCount > 0) {
        this._records.splice(0, dropCount);
        pruned = true;
      }
    }

    if (this._needsEmit || pruned) {
      this._needsEmit = false;
      const outCols: MatrixColumnDesc[] = [
        {name: tsColName, type: 'number'},
        ...colNames.map((name): MatrixColumnDesc => ({name, type: 'any'})),
      ];
      const outRows = new Array<unknown[]>(this._records.length);
      for (let i = 0; i < this._records.length; ++i) {
        const rec = this._records[i];
        const row = new Array<unknown>(1 + colNames.length);
        row[0] = rec.ts;
        for (let j = 0; j < colNames.length; ++j) {
          row[1 + j] = rec.values[colNames[j]];
        }
        outRows[i] = row;
      }
      this._data.output(buildTableFromMatrix(outCols, outRows, targetFormat));
    }
  }

  cleanup(): void {
    this._records.length = 0;
    this._pendingValueChange = false;
    this._pendingReset = false;
    this._needsEmit = true;
    this._data.output(undefined);
  }
}

globalFunctions.addFactory(TableRecorderFunction, {
  id: 'table:recorder',
  name: 'recorder',
  category: 'table',
  icon: 'svg:table-frame  11+1:●',
  mode: 'onLoad',
  priority: 1,
  properties: [
    {name: 'enabled', type: 'toggle', default: true, pinned: true},
    {name: 'format', type: 'select', options: RECORDER_FORMATS, default: 'matrix'},
    {name: 'maxRows', type: 'number', min: 0, step: 1, default: 100, pinned: true},
    {name: 'timeWindow', type: 'number', min: 0, default: 0},
    {
      name: '',
      type: 'group',
      defaultLen: 1,
      properties: [
        {name: 'name', type: 'string', pinned: true},
        {name: 'value', type: 'any', pinned: true},
      ],
    },
    {name: '#output', type: 'table', readonly: true, pinned: true},
  ],
  optional: {
    ignoreEmpty: {name: 'ignoreEmpty', type: 'toggle', default: false},
    timestampColumn: {name: 'timestampColumn', type: 'string', default: 'ts'},
    reset: {name: 'reset', type: 'event'},
    time: {name: 'time', type: 'any', types: ['date', 'number', 'string']},
  },
});
