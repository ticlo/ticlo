import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';

/** Pure function that slices or paginates elements of an array. */
export class ArraySliceFunction extends PureFunction {
  private _clearOutputs(): void {
    this._data.output(undefined);
    this._data.output(undefined, 'total');
    this._data.output(undefined, 'totalPages');
  }

  run(): void {
    const input = this._data.getValue('input');
    if (!Array.isArray(input)) {
      this._clearOutputs();
      return;
    }

    const len = input.length;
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
      totalPages = Math.ceil(len / pageSize);
    } else {
      const rawStart = this._data.getValue('start');
      const start = typeof rawStart === 'number' && Number.isFinite(rawStart) ? Math.trunc(rawStart) : 0;
      from = start < 0 ? Math.max(0, len + start) : start;

      const rawLimit = this._data.getValue('limit');
      if (typeof rawLimit === 'number' && Number.isFinite(rawLimit)) {
        const limit = Math.max(0, Math.trunc(rawLimit));
        to = from + limit;
        totalPages = limit > 0 ? Math.ceil(len / limit) : 0;
      } else {
        to = len;
        totalPages = len > 0 ? 1 : 0;
      }
    }

    this._data.output(input.slice(from, to));
    this._data.output(len, 'total');
    this._data.output(totalPages, 'totalPages');
  }

  cleanup(): void {
    this._clearOutputs();
  }
}

globalFunctions.addFactory(ArraySliceFunction, {
  id: 'array:slice',
  name: 'slice',
  icon: 'svg:scissors',
  priority: 1,
  recipient: 'input',
  category: 'array',
  properties: [
    {name: 'input', pinned: true, type: 'array'},
    {name: 'start', pinned: true, type: 'number', default: 0, step: 1},
    {name: 'limit', pinned: true, type: 'number', min: 0, step: 1},
    {name: '#output', pinned: true, type: 'array', readonly: true},
  ],
  optional: {
    page: {name: 'page', type: 'number', min: 1, step: 1},
    pageSize: {name: 'pageSize', type: 'number', min: 1, step: 1},
    total: {name: 'total', type: 'number', readonly: true},
    totalPages: {name: 'totalPages', type: 'number', readonly: true},
  },
});
