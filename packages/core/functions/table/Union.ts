import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {getInputsArray} from '../../block/FunctonData.ts';
import {
  type MatrixColumnDesc,
  type TableAdapter,
  type TableFormat,
  buildTableFromMatrix,
  isPlainRecord,
  isUnsafeKey,
  openValidTable,
} from '../../util/Table.ts';

const UNION_FORMATS = ['auto', 'matrix', 'object'] as const;

/** Pure function that vertically concatenates two or more tables with column alignment. */
export class TableUnionFunction extends PureFunction {
  run(): void {
    const rawInputs = getInputsArray(this._data, '', 2);
    const tables: {index: number; adapter: TableAdapter}[] = [];

    for (let i = 0; i < rawInputs.length; ++i) {
      const adapter = openValidTable(rawInputs[i]);
      if (adapter) {
        tables.push({index: i, adapter});
      }
    }

    if (tables.length === 0) {
      this._data.output(undefined);
      return;
    }

    const rawFormat = this._data.getValue('format');
    const targetFormat: TableFormat =
      rawFormat === 'matrix' || rawFormat === 'object' ? rawFormat : tables[0].adapter.format;

    const rawSrcCol = this._data.getValue('sourceColumn');
    const srcCol = typeof rawSrcCol === 'string' && rawSrcCol !== '' && !isUnsafeKey(rawSrcCol) ? rawSrcCol : undefined;

    if (targetFormat === 'object') {
      const outRows: Record<string, unknown>[] = [];
      for (const {index, adapter} of tables) {
        const rows = adapter.rows;
        for (let i = 0; i < rows.length; ++i) {
          const obj = adapter.toRowObject(rows[i]);
          const nextRow: Record<string, unknown> = isPlainRecord(obj) ? {...obj} : {};
          if (srcCol !== undefined) {
            nextRow[srcCol] = index;
          }
          outRows.push(nextRow);
        }
      }
      this._data.output(outRows);
      return;
    }

    const outCols: MatrixColumnDesc[] = [];
    const colIndexByName = new Map<string, number>();

    for (const {adapter} of tables) {
      for (const col of adapter.columns) {
        if (isUnsafeKey(col.name) || colIndexByName.has(col.name)) continue;
        colIndexByName.set(col.name, outCols.length);
        outCols.push(col.desc ? {...col.desc} : {name: col.name, type: 'any'});
      }
    }

    let srcColIdx = -1;
    if (srcCol !== undefined) {
      const existing = colIndexByName.get(srcCol);
      if (existing !== undefined) {
        srcColIdx = existing;
      } else {
        srcColIdx = outCols.length;
        colIndexByName.set(srcCol, srcColIdx);
        outCols.push({name: srcCol, type: 'number'});
      }
    }

    const colLen = outCols.length;
    const outRows: unknown[][] = [];

    for (const {index, adapter} of tables) {
      const srcCols = adapter.columns;
      const mappings: {srcKey: ReturnType<TableAdapter['colKey']>; dstIdx: number}[] = [];
      for (let j = 0; j < srcCols.length; ++j) {
        const name = srcCols[j].name;
        const dstIdx = colIndexByName.get(name);
        if (dstIdx !== undefined) {
          mappings.push({srcKey: adapter.colKey(name), dstIdx});
        }
      }

      const rows = adapter.rows;
      for (let i = 0; i < rows.length; ++i) {
        const srcRow = rows[i];
        const nextRow = new Array<unknown>(colLen);
        for (let m = 0; m < mappings.length; ++m) {
          const {srcKey, dstIdx} = mappings[m];
          nextRow[dstIdx] = adapter.readCell(srcRow, srcKey);
        }
        if (srcColIdx >= 0) {
          nextRow[srcColIdx] = index;
        }
        outRows.push(nextRow);
      }
    }

    this._data.output(buildTableFromMatrix(outCols, outRows, targetFormat));
  }
}

globalFunctions.addFactory(TableUnionFunction, {
  id: 'table:union',
  name: 'union',
  category: 'table',
  icon: 'svg:table-frame  11+1:U',
  priority: 1,
  recipient: '0',
  properties: [
    {
      name: '',
      type: 'group',
      defaultLen: 2,
      properties: [{name: '', type: 'table', pinned: true}],
    },
    {name: '#output', type: 'table', readonly: true, pinned: true},
  ],
  optional: {
    format: {name: 'format', type: 'select', options: UNION_FORMATS, default: 'auto'},
    sourceColumn: {name: 'sourceColumn', type: 'string'},
  },
});
