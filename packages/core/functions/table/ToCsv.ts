import {DateTime} from 'luxon';
import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {openValidTable} from '../../util/Table.ts';

function formatCsvCell(value: unknown, delimiter: string): string {
  if (value === null || value === undefined) return '';
  let str: string;
  if (typeof value === 'string') {
    str = value;
  } else if (DateTime.isDateTime(value)) {
    str = value.isValid ? (value.toISO() ?? '') : '';
  } else if (value instanceof Date) {
    str = Number.isNaN(value.getTime()) ? '' : value.toISOString();
  } else if (typeof value === 'object') {
    try {
      str = JSON.stringify(value);
    } catch {
      str = String(value);
    }
  } else {
    str = String(value);
  }
  if (str.includes(delimiter) || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

/** Pure function that serializes a table into an RFC 4180 CSV string. */
export class TableToCsvFunction extends PureFunction {
  run(): void {
    const adapter = openValidTable(this._data.getValue('input'));
    if (!adapter) {
      this._data.output(undefined);
      return;
    }

    const rawDelimiter = this._data.getValue('delimiter');
    const delimiter = typeof rawDelimiter === 'string' && rawDelimiter.length > 0 ? rawDelimiter : ',';
    const withHeader = this._data.getValue('withHeader') !== false;

    const cols = adapter.columns;
    const colKeys = cols.map((col) => adapter.colKey(col.name));
    const lines: string[] = [];

    if (withHeader) {
      lines.push(cols.map((col) => formatCsvCell(col.name, delimiter)).join(delimiter));
    }

    const rows = adapter.rows;
    const colLen = cols.length;
    for (let i = 0; i < rows.length; ++i) {
      const row = rows[i];
      const cells = new Array<string>(colLen);
      for (let j = 0; j < colLen; ++j) {
        cells[j] = formatCsvCell(adapter.readCell(row, colKeys[j]), delimiter);
      }
      lines.push(cells.join(delimiter));
    }

    this._data.output(lines.join('\n'));
  }
}

globalFunctions.addFactory(TableToCsvFunction, {
  id: 'table:to-csv',
  name: 'to-csv',
  category: 'table',
  icon: 'svg:file-export',
  priority: 1,
  recipient: 'input',
  properties: [
    {name: 'input', type: 'table', pinned: true},
    {name: 'withHeader', type: 'toggle', default: true, pinned: true},
    {name: 'delimiter', type: 'string', default: ','},
    {name: '#output', type: 'string', readonly: true, pinned: true},
  ],
});
