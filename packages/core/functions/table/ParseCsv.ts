import {PureFunction} from '../../block/BlockFunction.ts';
import type {ValueType} from '../../block/Descriptor.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {type MatrixColumnDesc, buildTableFromMatrix, isUnsafeKey} from '../../util/Table.ts';

const CSV_FORMATS = ['matrix', 'object'] as const;
const NUMERIC_LITERAL_RE = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

function parseCsvRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const delimLen = delimiter.length;
  const len = text.length;
  let i = 0;

  while (i < len) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < len && text[i + 1] === '"') {
          field += '"';
          i += 2;
        } else {
          inQuotes = false;
          i += 1;
        }
      } else {
        field += ch;
        i += 1;
      }
      continue;
    }

    if (ch === '"' && field === '') {
      inQuotes = true;
      i += 1;
    } else if (delimLen === 1 ? ch === delimiter : text.startsWith(delimiter, i)) {
      row.push(field);
      field = '';
      i += delimLen;
    } else if (ch === '\r') {
      row.push(field);
      field = '';
      rows.push(row);
      row = [];
      i += i + 1 < len && text[i + 1] === '\n' ? 2 : 1;
    } else if (ch === '\n') {
      row.push(field);
      field = '';
      rows.push(row);
      row = [];
      i += 1;
    } else {
      field += ch;
      i += 1;
    }
  }

  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function coerceCsvCell(value: string): unknown {
  if (value === '') return '';
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (NUMERIC_LITERAL_RE.test(value)) {
    const num = Number(value);
    if (Number.isFinite(num)) return num;
  }
  return value;
}

function inferColumnType(rows: readonly unknown[][], colIdx: number): ValueType {
  let detected: ValueType | undefined;
  for (let i = 0; i < rows.length; ++i) {
    const val = rows[i][colIdx];
    if (val === '' || val === null || val === undefined) continue;
    let cellType: ValueType;
    if (typeof val === 'number') {
      cellType = 'number';
    } else if (typeof val === 'boolean') {
      cellType = 'toggle';
    } else if (typeof val === 'string') {
      cellType = 'string';
    } else {
      return 'any';
    }
    if (detected === undefined) {
      detected = cellType;
    } else if (detected !== cellType) {
      return 'any';
    }
  }
  return detected ?? 'any';
}

/** Pure function that parses an RFC 4180 CSV string into a matrix (default) or object table. */
export class TableParseCsvFunction extends PureFunction {
  run(): void {
    const input = this._data.getValue('input');
    if (typeof input !== 'string') {
      this._data.output(undefined);
      return;
    }

    const rawFormat = this._data.getValue('format');
    const targetFormat = rawFormat === 'object' ? 'object' : 'matrix';
    const text = input.startsWith('\uFEFF') ? input.slice(1) : input;

    if (text.trim() === '') {
      this._data.output(targetFormat === 'matrix' ? {columns: [], rows: []} : []);
      return;
    }

    const rawDelimiter = this._data.getValue('delimiter');
    const delimiter = typeof rawDelimiter === 'string' && rawDelimiter.length > 0 ? rawDelimiter : ',';
    const withHeader = this._data.getValue('withHeader') !== false;
    const autoType = this._data.getValue('autoType') !== false;

    const parsed = parseCsvRows(text, delimiter);
    if (parsed.length === 0) {
      this._data.output(targetFormat === 'matrix' ? {columns: [], rows: []} : []);
      return;
    }

    let colNames: string[];
    let rawDataRows: string[][];

    if (withHeader) {
      const headerRow = parsed[0];
      const used = new Set<string>();
      colNames = headerRow.map((h, i) => {
        const trimmed = h.trim();
        const base = trimmed !== '' && !isUnsafeKey(trimmed) ? trimmed : `col${i}`;
        let name = base;
        if (used.has(name)) {
          let seq = 1;
          while (used.has(`${base}_${seq}`)) seq += 1;
          name = `${base}_${seq}`;
        }
        used.add(name);
        return name;
      });
      rawDataRows = parsed.slice(1);
    } else {
      let maxCols = 0;
      for (let i = 0; i < parsed.length; ++i) {
        if (parsed[i].length > maxCols) maxCols = parsed[i].length;
      }
      colNames = Array.from({length: maxCols}, (_, i) => `col${i}`);
      rawDataRows = parsed;
    }

    const colLen = colNames.length;
    const dataRows: unknown[][] = new Array(rawDataRows.length);
    for (let i = 0; i < rawDataRows.length; ++i) {
      const srcRow = rawDataRows[i];
      const outRow = new Array<unknown>(colLen);
      for (let j = 0; j < colLen; ++j) {
        const cell = j < srcRow.length ? srcRow[j] : '';
        outRow[j] = autoType ? coerceCsvCell(cell) : cell;
      }
      dataRows[i] = outRow;
    }

    const columns: MatrixColumnDesc[] = colNames.map((name, j) => ({
      name,
      type: targetFormat === 'matrix' ? inferColumnType(dataRows, j) : 'any',
    }));

    this._data.output(buildTableFromMatrix(columns, dataRows, targetFormat));
  }
}

globalFunctions.addFactory(TableParseCsvFunction, {
  id: 'table:parse-csv',
  name: 'parse-csv',
  category: 'table',
  icon: 'svg:table-frame  9+1:csv',
  priority: 1,
  recipient: 'input',
  properties: [
    {name: 'input', type: 'string', pinned: true},
    {name: 'format', type: 'select', options: CSV_FORMATS, default: 'matrix', pinned: true},
    {name: 'withHeader', type: 'toggle', default: true, pinned: true},
    {name: 'delimiter', type: 'string', default: ','},
    {name: 'autoType', type: 'toggle', default: true},
    {name: '#output', type: 'table', readonly: true, pinned: true},
  ],
});
