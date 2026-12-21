import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {getInputsArray} from '../../block/FunctonData.ts';
import {type TableKey, openValidTable} from '../../util/Table.ts';
import {SORT_MODES, SORT_ORDERS, type SortMode, compareValues} from '../base/CompareValue.ts';

const SORT_FIELDS = ['column', 'order', 'mode'] as const;

interface CompiledSortKey {
  key: TableKey | undefined;
  dir: 1 | -1;
  mode: SortMode;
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
  icon: 'svg:table-frame  10+2:⇅',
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
