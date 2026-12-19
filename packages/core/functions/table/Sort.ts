import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {getInputsArray} from '../../block/FunctonData.ts';
import {smartStrCompare} from '../../util/String.ts';
import {type TableKey, openValidTable} from '../../util/Table.ts';

const SORT_ORDERS = ['asc', 'desc'] as const;
const SORT_MODES = ['auto', 'number', 'string', 'natural'] as const;
const SORT_FIELDS = ['column', 'order', 'mode'] as const;

type SortMode = (typeof SORT_MODES)[number];

interface CompiledSortKey {
  key: TableKey | undefined;
  dir: 1 | -1;
  mode: SortMode;
}

function isEmptySortValue(value: unknown): boolean {
  return value == null || (typeof value === 'number' && Number.isNaN(value));
}

function toFiniteNumber(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : Number.NaN;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') return Number.NaN;
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : Number.NaN;
  }
  return Number.NaN;
}

function isDateLike(value: unknown): value is Date | {toMillis: () => number} {
  if (value instanceof Date) return true;
  return typeof value === 'object' && value !== null && typeof (value as {toMillis?: unknown}).toMillis === 'function';
}

function toTimestamp(value: Date | {toMillis: () => number}): number {
  return value instanceof Date ? value.getTime() : value.toMillis();
}

function compareValues(a: unknown, b: unknown, mode: SortMode, dir: 1 | -1): number {
  const aEmpty = isEmptySortValue(a);
  const bEmpty = isEmptySortValue(b);
  if (aEmpty || bEmpty) {
    if (aEmpty && bEmpty) return 0;
    return aEmpty ? 1 : -1;
  }

  switch (mode) {
    case 'number': {
      const na = toFiniteNumber(a);
      const nb = toFiniteNumber(b);
      const aInvalid = Number.isNaN(na);
      const bInvalid = Number.isNaN(nb);
      if (aInvalid || bInvalid) {
        if (aInvalid && bInvalid) return 0;
        return aInvalid ? 1 : -1;
      }
      return na < nb ? -dir : na > nb ? dir : 0;
    }
    case 'string': {
      const sa = String(a);
      const sb = String(b);
      return sa < sb ? -dir : sa > sb ? dir : 0;
    }
    case 'natural': {
      return smartStrCompare(String(a), String(b)) * dir;
    }
    case 'auto': {
      if (typeof a === 'number' && typeof b === 'number') {
        return a < b ? -dir : a > b ? dir : 0;
      }
      if (typeof a === 'boolean' && typeof b === 'boolean') {
        return a === b ? 0 : a ? dir : -dir;
      }
      if (isDateLike(a) && isDateLike(b)) {
        const ta = toTimestamp(a);
        const tb = toTimestamp(b);
        const aInvalid = Number.isNaN(ta);
        const bInvalid = Number.isNaN(tb);
        if (aInvalid || bInvalid) {
          if (aInvalid && bInvalid) return 0;
          return aInvalid ? 1 : -1;
        }
        return ta < tb ? -dir : ta > tb ? dir : 0;
      }
      return smartStrCompare(String(a), String(b)) * dir;
    }
  }
}

/** Pure function that stably sorts table rows by one or more columns. */
export class TableSortFunction extends PureFunction {
  run(): void {
    const input = this._data.getValue('input');
    const adapter = openValidTable(input);
    if (!adapter) {
      this._data.output(undefined);
      return;
    }

    const rawSpecs = getInputsArray(this._data, '', 1, SORT_FIELDS);
    const specs: CompiledSortKey[] = [];
    for (let i = 0; i < rawSpecs.length; ++i) {
      const spec = rawSpecs[i];
      if (!spec || typeof spec !== 'object') continue;
      const column = spec.column;
      if (typeof column !== 'string' || column === '') continue;
      const dir: 1 | -1 = spec.order === 'desc' ? -1 : 1;
      const rawMode = spec.mode;
      const mode: SortMode = rawMode === 'number' || rawMode === 'string' || rawMode === 'natural' ? rawMode : 'auto';
      specs.push({key: adapter.colKey(column), dir, mode});
    }

    if (specs.length === 0) {
      this._data.output(input);
      return;
    }

    const nextRows = adapter.rows.slice();
    if (specs.length === 1) {
      const {key, dir, mode} = specs[0];
      nextRows.sort((a, b) => compareValues(adapter.readCell(a, key), adapter.readCell(b, key), mode, dir));
    } else {
      const specLen = specs.length;
      nextRows.sort((a, b) => {
        for (let i = 0; i < specLen; ++i) {
          const {key, dir, mode} = specs[i];
          const cmp = compareValues(adapter.readCell(a, key), adapter.readCell(b, key), mode, dir);
          if (cmp !== 0) return cmp;
        }
        return 0;
      });
    }

    this._data.output(adapter.wrap(nextRows));
  }
}

globalFunctions.addFactory(TableSortFunction, {
  id: 'table:sort',
  name: 'sort',
  category: 'table',
  icon: '14^:A↓',
  priority: 1,
  recipient: 'input',
  properties: [
    {name: 'input', type: 'table', pinned: true},
    {
      name: '',
      type: 'group',
      defaultLen: 1,
      properties: [
        {name: 'column', type: 'string', pinned: true},
        {name: 'order', type: 'select', options: SORT_ORDERS, default: 'asc', pinned: true},
        {name: 'mode', type: 'select', options: SORT_MODES, default: 'auto'},
      ],
    },
    {name: '#output', type: 'table', readonly: true, pinned: true},
  ],
});
