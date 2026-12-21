import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {
  type MatrixColumnDesc,
  convertTableFormat,
  isPlainRecord,
  isTableValue,
  isUnsafeKey,
  openTable,
} from '../../util/Table.ts';

const TABLE_CONVERT_FORMATS = ['matrix', 'object'] as const;

function parseColumnSpecs(raw: unknown): (string | MatrixColumnDesc)[] | null {
  const result: (string | MatrixColumnDesc)[] = [];
  const seen = new Set<string>();

  if (typeof raw === 'string') {
    for (const part of raw.split(',')) {
      const name = part.trim();
      if (name !== '' && !isUnsafeKey(name) && !seen.has(name)) {
        seen.add(name);
        result.push(name);
      }
    }
    return result.length > 0 ? result : null;
  }

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string') {
        if (item !== '' && !isUnsafeKey(item) && !seen.has(item)) {
          seen.add(item);
          result.push(item);
        }
      } else if (isPlainRecord(item) && typeof item.name === 'string') {
        const name = item.name;
        if (name !== '' && !isUnsafeKey(name) && !seen.has(name)) {
          seen.add(name);
          result.push({...(item as unknown as MatrixColumnDesc)});
        }
      }
    }
    return result.length > 0 ? result : null;
  }

  return null;
}

/** Pure function that converts a table (or single object row) between matrix and object formats. */
export class TableConvertFunction extends PureFunction {
  run(): void {
    const input = this._data.getValue('input');
    let source: unknown;
    if (isTableValue(input)) {
      source = input;
    } else if (isPlainRecord(input)) {
      source = [input];
    } else {
      this._data.output(undefined);
      return;
    }

    const rawFormat = this._data.getValue('format');
    const targetFormat = rawFormat === 'object' ? 'object' : 'matrix';
    const colSpecs = parseColumnSpecs(this._data.getValue('columns'));

    if (!colSpecs) {
      this._data.output(convertTableFormat(source, targetFormat));
      return;
    }

    const adapter = openTable(source);
    const targetCols: MatrixColumnDesc[] = colSpecs.map((spec) => {
      if (typeof spec === 'string') {
        const existing = adapter.columnByName.get(spec)?.desc;
        return existing ? {...existing} : {name: spec, type: 'any'};
      }
      if (spec.type === undefined) {
        return {...spec, type: 'any'};
      }
      return spec;
    });

    const keys = targetCols.map((col) => adapter.colKey(col.name));
    const colLen = targetCols.length;
    const rowLen = adapter.rows.length;

    if (targetFormat === 'matrix') {
      const rows = new Array<unknown[]>(rowLen);
      for (let i = 0; i < rowLen; ++i) {
        const srcRow = adapter.rows[i];
        const nextRow = new Array<unknown>(colLen);
        for (let j = 0; j < colLen; ++j) {
          nextRow[j] = adapter.readCell(srcRow, keys[j]);
        }
        rows[i] = nextRow;
      }
      this._data.output({columns: targetCols, rows});
      return;
    }

    const names = targetCols.map((col) => col.name);
    const rows = new Array<Record<string, unknown>>(rowLen);
    for (let i = 0; i < rowLen; ++i) {
      const srcRow = adapter.rows[i];
      const nextRow: Record<string, unknown> = {};
      for (let j = 0; j < colLen; ++j) {
        nextRow[names[j]] = adapter.readCell(srcRow, keys[j]);
      }
      rows[i] = nextRow;
    }
    this._data.output(rows);
  }
}

globalFunctions.addFactory(TableConvertFunction, {
  id: 'table:convert',
  name: 'convert',
  category: 'table',
  icon: 'svg:table-frame  11+1:⇄',
  priority: 1,
  recipient: 'input',
  properties: [
    {name: 'input', type: 'table', pinned: true},
    {name: 'format', type: 'select', options: TABLE_CONVERT_FORMATS, default: 'matrix', pinned: true},
    {name: '#output', type: 'table', readonly: true, pinned: true},
  ],
  optional: {
    columns: {name: 'columns', type: 'any', types: ['array', 'string']},
  },
});
