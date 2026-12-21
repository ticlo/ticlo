import {DateTime} from 'luxon';
import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {getInputsArray} from '../../block/FunctonData.ts';
import {resolveZone, toDateTime} from '../../util/DateTime.ts';
import {
  type MatrixColumnDesc,
  type TableKey,
  buildTableFromMatrix,
  isUnsafeKey,
  openValidTable,
} from '../../util/Table.ts';
import {
  AGGREGATE_METHODS,
  type AggregateMethod,
  aggregateRows,
  inferredAggregateColumnType,
  isAggregateMethod,
} from './AggregateHelper.ts';

export const TABLE_ROLLUP_INTERVALS = [
  '15s',
  '30s',
  '1m',
  '5m',
  '10m',
  '15m',
  '30m',
  '1h',
  '2h',
  '3h',
  '4h',
  '6h',
  '8h',
  '12h',
  '1d',
  '1w',
  '2w',
  '1M',
  '3M',
  '6M',
  '1y',
] as const;

const OUTPUT_DATE_FORMATS = ['auto', 'iso', 'timestamp', 'dateTime'] as const;
const RULE_FIELDS = ['column', 'method', 'as'] as const;
const MAX_GAP_BUCKETS = 100_000;

interface IntervalSpec {
  unit: 'second' | 'minute' | 'hour' | 'day' | 'week' | 'month' | 'year';
  amount: number;
}

const INTERVAL_SPECS: Record<string, IntervalSpec> = {
  '15s': {unit: 'second', amount: 15},
  '30s': {unit: 'second', amount: 30},
  '1m': {unit: 'minute', amount: 1},
  '5m': {unit: 'minute', amount: 5},
  '10m': {unit: 'minute', amount: 10},
  '15m': {unit: 'minute', amount: 15},
  '30m': {unit: 'minute', amount: 30},
  '1h': {unit: 'hour', amount: 1},
  '2h': {unit: 'hour', amount: 2},
  '3h': {unit: 'hour', amount: 3},
  '4h': {unit: 'hour', amount: 4},
  '6h': {unit: 'hour', amount: 6},
  '8h': {unit: 'hour', amount: 8},
  '12h': {unit: 'hour', amount: 12},
  '1d': {unit: 'day', amount: 1},
  '1w': {unit: 'week', amount: 1},
  '2w': {unit: 'week', amount: 2},
  '1M': {unit: 'month', amount: 1},
  '3M': {unit: 'month', amount: 3},
  '6M': {unit: 'month', amount: 6},
  '1n': {unit: 'month', amount: 1},
  '3n': {unit: 'month', amount: 3},
  '6n': {unit: 'month', amount: 6},
  '1y': {unit: 'year', amount: 1},
};

function alignToBucket(dt: DateTime, spec: IntervalSpec): DateTime {
  switch (spec.unit) {
    case 'second': {
      const s = Math.floor(dt.second / spec.amount) * spec.amount;
      return dt.set({second: s, millisecond: 0});
    }
    case 'minute': {
      const m = Math.floor(dt.minute / spec.amount) * spec.amount;
      return dt.set({minute: m, second: 0, millisecond: 0});
    }
    case 'hour': {
      const h = Math.floor(dt.hour / spec.amount) * spec.amount;
      return dt.set({hour: h, minute: 0, second: 0, millisecond: 0});
    }
    case 'day':
      return dt.startOf('day');
    case 'week': {
      const start = dt.startOf('week');
      if (spec.amount === 2) {
        const weekIndex = Math.floor(start.weekNumber / 2) * 2;
        return start.set({weekNumber: Math.max(1, weekIndex)}).startOf('week');
      }
      return start;
    }
    case 'month': {
      const monthIdx = Math.floor((dt.month - 1) / spec.amount) * spec.amount + 1;
      return dt.set({month: monthIdx, day: 1}).startOf('day');
    }
    case 'year':
      return dt.startOf('year');
  }
}

function advanceBucket(dt: DateTime, spec: IntervalSpec): DateTime {
  switch (spec.unit) {
    case 'second':
      return dt.plus({seconds: spec.amount});
    case 'minute':
      return dt.plus({minutes: spec.amount});
    case 'hour':
      return dt.plus({hours: spec.amount});
    case 'day':
      return dt.plus({days: spec.amount});
    case 'week':
      return dt.plus({weeks: spec.amount});
    case 'month':
      return dt.plus({months: spec.amount});
    case 'year':
      return dt.plus({years: spec.amount});
  }
}

type DetectedDateKind = 'iso' | 'timestamp' | 'dateTime' | 'date';

function detectDateKind(raw: unknown): DetectedDateKind {
  if (typeof raw === 'number') return 'timestamp';
  if (DateTime.isDateTime(raw)) return 'dateTime';
  if (raw instanceof Date) return 'date';
  return 'iso';
}

function formatBucketDate(dt: DateTime, kind: DetectedDateKind): unknown {
  switch (kind) {
    case 'timestamp':
      return dt.toMillis();
    case 'dateTime':
      return dt;
    case 'date':
      return dt.toJSDate();
    case 'iso':
      return dt.toISO();
  }
}

interface CompiledRollupRule {
  key: TableKey | undefined;
  method: AggregateMethod;
  desc: MatrixColumnDesc;
}

/** Pure function that aggregates time-series table rows into fixed calendar/duration buckets. */
export class TableRollupFunction extends PureFunction {
  run(): void {
    const adapter = openValidTable(this._data.getValue('input'));
    if (!adapter) {
      this._data.output(undefined);
      return;
    }

    const rawDateCol = this._data.getValue('dateColumn');
    const dateColumn = typeof rawDateCol === 'string' && rawDateCol !== '' ? rawDateCol : 'ts';
    if (isUnsafeKey(dateColumn)) {
      this._data.output(undefined);
      return;
    }

    const rawInterval = this._data.getValue('interval');
    const interval = rawInterval === undefined ? '1h' : rawInterval;
    const spec =
      typeof interval === 'string' && Object.hasOwn(INTERVAL_SPECS, interval) ? INTERVAL_SPECS[interval] : null;
    if (!spec) {
      this._data.output(undefined);
      return;
    }

    const rawDefaultMethod = this._data.getValue('defaultMethod');
    const defaultMethod = rawDefaultMethod === undefined ? 'average' : rawDefaultMethod;
    if (!isAggregateMethod(defaultMethod)) {
      this._data.output(undefined);
      return;
    }

    const rawRules = getInputsArray(this._data, '', 0, RULE_FIELDS);
    const rules: CompiledRollupRule[] = [];
    for (let i = 0; i < rawRules.length; ++i) {
      const rule = rawRules[i];
      if (!rule || typeof rule !== 'object') continue;
      const column = rule.column;
      if (typeof column !== 'string' || column === '') continue;

      const rawMethod = rule.method;
      const method = rawMethod === undefined ? defaultMethod : rawMethod;
      if (!isAggregateMethod(method)) {
        this._data.output(undefined);
        return;
      }

      const rawAs = rule.as;
      const outName = typeof rawAs === 'string' && rawAs !== '' && !isUnsafeKey(rawAs) ? rawAs : column;
      const srcDesc = adapter.columnByName.get(column)?.desc;
      rules.push({
        key: adapter.colKey(column),
        method,
        desc: {name: outName, type: inferredAggregateColumnType(method, srcDesc?.type)},
      });
    }

    if (rules.length === 0) {
      for (const col of adapter.columns) {
        if (col.name === dateColumn || isUnsafeKey(col.name)) continue;
        rules.push({
          key: adapter.colKey(col.name),
          method: defaultMethod,
          desc: {name: col.name, type: inferredAggregateColumnType(defaultMethod, col.desc?.type)},
        });
      }
    }

    const zone = resolveZone(this._data.getValue('timezone'));
    const rawOutFmt = this._data.getValue('outputDateFormat');
    const fillGaps = Boolean(this._data.getValue('fillGaps'));
    const useNestedData = Boolean(this._data.getValue('nestedData'));
    const rawSep = this._data.getValue('separator');
    const separator = typeof rawSep === 'string' ? rawSep : ',';

    const dateKey = adapter.colKey(dateColumn);
    const rows = adapter.rows;
    const buckets = new Map<number, {dt: DateTime; rows: unknown[]}>();
    let detectedKind: DetectedDateKind | undefined;

    for (let i = 0; i < rows.length; ++i) {
      const row = rows[i];
      const rawDate = adapter.readCell(row, dateKey);
      if (rawDate === null || rawDate === undefined || rawDate === '') continue;
      const dt = toDateTime(rawDate, zone);
      if (!dt.isValid) continue;
      if (detectedKind === undefined) {
        detectedKind = detectDateKind(rawDate);
      }
      const bucketDt = alignToBucket(dt, spec);
      const ms = bucketDt.toMillis();
      let bucket = buckets.get(ms);
      if (!bucket) {
        bucket = {dt: bucketDt, rows: []};
        buckets.set(ms, bucket);
      }
      bucket.rows.push(row);
    }

    const dateKind: DetectedDateKind =
      rawOutFmt === 'iso' || rawOutFmt === 'timestamp' || rawOutFmt === 'dateTime'
        ? rawOutFmt
        : (detectedKind ?? 'iso');

    const dateColDesc = adapter.columnByName.get(dateColumn)?.desc;
    const outCols: MatrixColumnDesc[] = [
      dateColDesc
        ? {...dateColDesc, name: dateColumn}
        : {name: dateColumn, type: dateKind === 'timestamp' ? 'number' : 'date'},
    ];
    for (const rule of rules) {
      outCols.push(rule.desc);
    }
    if (useNestedData) {
      outCols.push({name: 'nestedData', type: 'table'});
    }

    const sortedEntries = Array.from(buckets.entries()).sort((a, b) => a[0] - b[0]);
    const finalBuckets: {dt: DateTime; rows: unknown[]}[] = [];

    if (fillGaps && sortedEntries.length >= 2) {
      let cur = sortedEntries[0][1].dt;
      const endMs = sortedEntries[sortedEntries.length - 1][0];
      let guard = 0;
      while (cur.toMillis() <= endMs && guard < MAX_GAP_BUCKETS) {
        const ms = cur.toMillis();
        const existing = buckets.get(ms);
        finalBuckets.push(existing ?? {dt: cur, rows: []});
        cur = advanceBucket(cur, spec);
        guard += 1;
      }
    } else {
      for (const [, entry] of sortedEntries) {
        finalBuckets.push(entry);
      }
    }

    const rLen = rules.length;
    const outRows = new Array<unknown[]>(finalBuckets.length);
    for (let i = 0; i < finalBuckets.length; ++i) {
      const bucket = finalBuckets[i];
      const outRow = new Array<unknown>(outCols.length);
      outRow[0] = formatBucketDate(bucket.dt, dateKind);
      for (let j = 0; j < rLen; ++j) {
        const rule = rules[j];
        outRow[1 + j] = aggregateRows(bucket.rows, adapter, rule.key, rule.method, separator);
      }
      if (useNestedData) {
        outRow[1 + rLen] = adapter.wrap(bucket.rows);
      }
      outRows[i] = outRow;
    }

    this._data.output(buildTableFromMatrix(outCols, outRows, adapter.format));
  }
}

globalFunctions.addFactory(TableRollupFunction, {
  id: 'table:rollup',
  name: 'rollup',
  category: 'table',
  icon: 'svg:table-frame  10+2:Σ',
  priority: 1,
  recipient: 'input',
  properties: [
    {name: 'input', type: 'table', pinned: true},
    {name: 'dateColumn', type: 'string', default: 'ts', pinned: true},
    {name: 'interval', type: 'select', options: TABLE_ROLLUP_INTERVALS, default: '1h', pinned: true},
    {name: 'defaultMethod', type: 'select', options: AGGREGATE_METHODS, default: 'average', pinned: true},
    {
      name: '',
      type: 'group',
      defaultLen: 0,
      properties: [
        {name: 'column', type: 'string', pinned: true},
        {name: 'method', type: 'select', options: AGGREGATE_METHODS, default: 'average', pinned: true},
        {name: 'as', type: 'string'},
      ],
    },
    {name: '#output', type: 'table', readonly: true, pinned: true},
  ],
  optional: {
    timezone: {name: 'timezone', type: 'string', default: 'auto'},
    outputDateFormat: {name: 'outputDateFormat', type: 'select', options: OUTPUT_DATE_FORMATS, default: 'auto'},
    fillGaps: {name: 'fillGaps', type: 'toggle', default: false},
    nestedData: {name: 'nestedData', type: 'toggle', default: false},
    separator: {name: 'separator', type: 'string', default: ','},
  },
});
