import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {openValidTable} from '../../util/Table.ts';

/** Pure function that slices or paginates table rows while preserving table format. */
export class TableSliceFunction extends PureFunction {
  private _clearOutputs(): void {
    this._data.output(undefined);
    this._data.output(undefined, 'totalRows');
    this._data.output(undefined, 'totalPages');
  }

  run(): void {
    const adapter = openValidTable(this._data.getValue('input'));
    if (!adapter) {
      this._clearOutputs();
      return;
    }

    const total = adapter.rows.length;
    const rawPageSize = this._data.getValue('pageSize');
    let from: number;
    let to: number;
    let totalPages: number;

    if (typeof rawPageSize === 'number' && Number.isFinite(rawPageSize) && rawPageSize > 0) {
      const pageSize = Math.trunc(rawPageSize);
      const rawPage = this._data.getValue('page');
      const page = typeof rawPage === 'number' && Number.isFinite(rawPage) ? Math.max(1, Math.trunc(rawPage)) : 1;
      from = (page - 1) * pageSize;
      to = from + pageSize;
      totalPages = Math.ceil(total / pageSize);
    } else {
      const rawStart = this._data.getValue('start');
      const start = typeof rawStart === 'number' && Number.isFinite(rawStart) ? Math.trunc(rawStart) : 0;
      from = start < 0 ? Math.max(0, total + start) : start;

      const rawLimit = this._data.getValue('limit');
      if (typeof rawLimit === 'number' && Number.isFinite(rawLimit)) {
        const limit = Math.max(0, Math.trunc(rawLimit));
        to = from + limit;
        totalPages = limit > 0 ? Math.ceil(total / limit) : 0;
      } else {
        to = total;
        totalPages = total > 0 ? 1 : 0;
      }
    }

    this._data.output(adapter.wrap(adapter.rows.slice(from, to)));
    this._data.output(total, 'totalRows');
    this._data.output(totalPages, 'totalPages');
  }

  cleanup(): void {
    this._clearOutputs();
  }
}

globalFunctions.addFactory(TableSliceFunction, {
  id: 'table:slice',
  name: 'slice',
  category: 'table',
  icon: 'svg:table-frame  10+1:✂',
  priority: 1,
  recipient: 'input',
  properties: [
    {name: 'input', type: 'table', pinned: true},
    {name: 'start', type: 'number', default: 0, step: 1, pinned: true},
    {name: 'limit', type: 'number', min: 0, step: 1, pinned: true},
    {name: '#output', type: 'table', readonly: true, pinned: true},
  ],
  optional: {
    page: {name: 'page', type: 'number', min: 1, step: 1},
    pageSize: {name: 'pageSize', type: 'number', min: 1, step: 1},
    totalRows: {name: 'totalRows', type: 'number', readonly: true},
    totalPages: {name: 'totalPages', type: 'number', readonly: true},
  },
});
