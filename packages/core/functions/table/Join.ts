import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {
  type MatrixColumnDesc,
  type TableAdapter,
  type TableFormat,
  type TableKey,
  buildTableFromMatrix,
  convertTableFormat,
  isUnsafeKey,
  openValidTable,
} from '../../util/Table.ts';

const JOIN_TYPES = ['left', 'right', 'inner', 'full', 'exclude'] as const;
const JOIN_FORMATS = ['auto', 'matrix', 'object'] as const;
const joinTypeSet = new Set<string>(JOIN_TYPES);

function isJoinKeyPresent(value: unknown): boolean {
  return value !== null && value !== undefined && !(typeof value === 'number' && Number.isNaN(value));
}

function emptyTable(format: TableFormat): unknown {
  return format === 'matrix' ? {columns: [], rows: []} : [];
}

function makeUniqueName(base: string, used: Set<string>, suffix: string): string {
  if (!used.has(base)) return base;
  const suffixed = `${base}${suffix}`;
  if (!used.has(suffixed)) return suffixed;
  let seq = 2;
  while (used.has(`${suffixed}_${seq}`)) {
    seq += 1;
  }
  return `${suffixed}_${seq}`;
}

function buildKeyIndex(
  rows: readonly unknown[],
  adapter: TableAdapter,
  key: TableKey | undefined
): Map<unknown, number[]> {
  const index = new Map<unknown, number[]>();
  if (key === undefined) return index;
  for (let i = 0; i < rows.length; ++i) {
    const val = adapter.readCell(rows[i], key);
    if (!isJoinKeyPresent(val)) continue;
    let bucket = index.get(val);
    if (!bucket) {
      bucket = [];
      index.set(val, bucket);
    }
    bucket.push(i);
  }
  return index;
}

/** Pure function that joins two tables by key columns. */
export class TableJoinFunction extends PureFunction {
  run(): void {
    const raw1 = this._data.getValue('input1');
    const raw2 = this._data.getValue('input2');
    const adapter1 = openValidTable(raw1);
    const adapter2 = openValidTable(raw2);

    if (!adapter1 && !adapter2) {
      this._data.output(undefined);
      return;
    }

    const rawType = this._data.getValue('type');
    const joinType = rawType === undefined ? 'left' : rawType;
    if (typeof joinType !== 'string' || !joinTypeSet.has(joinType)) {
      this._data.output(undefined);
      return;
    }

    const rawFormat = this._data.getValue('format');
    const targetFormat: TableFormat =
      rawFormat === 'matrix' || rawFormat === 'object' ? rawFormat : (adapter1?.format ?? adapter2!.format);

    if (!adapter2) {
      if (joinType === 'left' || joinType === 'full' || joinType === 'exclude') {
        this._data.output(targetFormat === 'array' ? adapter1!.rows.slice() : convertTableFormat(raw1, targetFormat));
      } else {
        this._data.output(emptyTable(targetFormat));
      }
      return;
    }

    if (!adapter1) {
      if (joinType === 'right' || joinType === 'full') {
        this._data.output(targetFormat === 'array' ? adapter2.rows.slice() : convertTableFormat(raw2, targetFormat));
      } else {
        this._data.output(emptyTable(targetFormat));
      }
      return;
    }

    const col1 = this._data.getValue('column1');
    if (typeof col1 !== 'string' || col1 === '' || isUnsafeKey(col1)) {
      this._data.output(undefined);
      return;
    }
    const rawCol2 = this._data.getValue('column2');
    const col2 = typeof rawCol2 === 'string' && rawCol2 !== '' ? rawCol2 : col1;
    if (isUnsafeKey(col2)) {
      this._data.output(undefined);
      return;
    }

    const key1 = adapter1.colKey(col1);
    const key2 = adapter2.colKey(col2);
    const rows1 = adapter1.rows;
    const rows2 = adapter2.rows;

    if (joinType === 'exclude') {
      const rightKeys = new Set<unknown>();
      if (key2 !== undefined) {
        for (let i = 0; i < rows2.length; ++i) {
          const val = adapter2.readCell(rows2[i], key2);
          if (isJoinKeyPresent(val)) rightKeys.add(val);
        }
      }
      const nextRows: unknown[] = [];
      for (let i = 0; i < rows1.length; ++i) {
        const val = adapter1.readCell(rows1[i], key1);
        if (!isJoinKeyPresent(val) || !rightKeys.has(val)) {
          nextRows.push(rows1[i]);
        }
      }
      const wrapped = adapter1.wrap(nextRows);
      this._data.output(targetFormat === 'array' ? nextRows : convertTableFormat(wrapped, targetFormat));
      return;
    }

    const rawSuffix = this._data.getValue('suffix');
    const suffix = typeof rawSuffix === 'string' && rawSuffix !== '' ? rawSuffix : '_2';

    const outCols: MatrixColumnDesc[] = [];
    const usedNames = new Set<string>();
    const leftKeys: (TableKey | undefined)[] = [];
    let col1OutIdx = -1;

    for (const col of adapter1.columns) {
      if (isUnsafeKey(col.name) || usedNames.has(col.name)) continue;
      if (col.name === col1) col1OutIdx = outCols.length;
      usedNames.add(col.name);
      outCols.push(col.desc ? {...col.desc} : {name: col.name, type: 'any'});
      leftKeys.push(adapter1.colKey(col.name));
    }

    if (col1OutIdx < 0) {
      col1OutIdx = outCols.length;
      usedNames.add(col1);
      const col2Desc = adapter2.columnByName.get(col2)?.desc;
      outCols.push(col2Desc ? {...col2Desc, name: col1} : {name: col1, type: 'any'});
      leftKeys.push(undefined);
    }

    const leftLen = outCols.length;
    const rightKeys: (TableKey | undefined)[] = [];

    for (const col of adapter2.columns) {
      if (col.name === col2 || isUnsafeKey(col.name)) continue;
      const outName = makeUniqueName(col.name, usedNames, suffix);
      usedNames.add(outName);
      outCols.push(col.desc ? {...col.desc, name: outName} : {name: outName, type: 'any'});
      rightKeys.push(adapter2.colKey(col.name));
    }

    const rightLen = rightKeys.length;
    const totalCols = leftLen + rightLen;
    const outRows: unknown[][] = [];

    const appendCombined = (row1: unknown | undefined, row2: unknown | undefined): void => {
      const nextRow = new Array<unknown>(totalCols);
      if (row1 !== undefined) {
        for (let j = 0; j < leftLen; ++j) {
          nextRow[j] = adapter1.readCell(row1, leftKeys[j]);
        }
      } else if (row2 !== undefined) {
        nextRow[col1OutIdx] = adapter2.readCell(row2, key2);
      }
      if (row2 !== undefined) {
        for (let j = 0; j < rightLen; ++j) {
          nextRow[leftLen + j] = adapter2.readCell(row2, rightKeys[j]);
        }
      }
      outRows.push(nextRow);
    };

    if (joinType === 'left' || joinType === 'inner' || joinType === 'full') {
      const rightIndex = buildKeyIndex(rows2, adapter2, key2);
      const matchedRight = joinType === 'full' ? new Uint8Array(rows2.length) : undefined;

      for (let i = 0; i < rows1.length; ++i) {
        const row1 = rows1[i];
        const joinVal = adapter1.readCell(row1, key1);
        const matches = isJoinKeyPresent(joinVal) ? rightIndex.get(joinVal) : undefined;
        if (matches && matches.length > 0) {
          for (let m = 0; m < matches.length; ++m) {
            const rIdx = matches[m];
            if (matchedRight) matchedRight[rIdx] = 1;
            appendCombined(row1, rows2[rIdx]);
          }
        } else if (joinType !== 'inner') {
          appendCombined(row1, undefined);
        }
      }

      if (matchedRight) {
        for (let rIdx = 0; rIdx < rows2.length; ++rIdx) {
          if (!matchedRight[rIdx]) {
            appendCombined(undefined, rows2[rIdx]);
          }
        }
      }
    } else {
      // right join
      const leftIndex = buildKeyIndex(rows1, adapter1, key1);
      for (let i = 0; i < rows2.length; ++i) {
        const row2 = rows2[i];
        const joinVal = adapter2.readCell(row2, key2);
        const matches = isJoinKeyPresent(joinVal) ? leftIndex.get(joinVal) : undefined;
        if (matches && matches.length > 0) {
          for (let m = 0; m < matches.length; ++m) {
            appendCombined(rows1[matches[m]], row2);
          }
        } else {
          appendCombined(undefined, row2);
        }
      }
    }

    this._data.output(buildTableFromMatrix(outCols, outRows, targetFormat));
  }
}

globalFunctions.addFactory(TableJoinFunction, {
  id: 'table:join',
  name: 'join',
  category: 'table',
  icon: 'svg:table-frame  13+2:⚯',
  priority: 1,
  recipient: 'input1',
  properties: [
    {name: 'input1', type: 'table', pinned: true},
    {name: 'input2', type: 'table', pinned: true},
    {name: 'column1', type: 'string', pinned: true},
    {name: 'column2', type: 'string'},
    {name: 'type', type: 'select', options: JOIN_TYPES, default: 'left', pinned: true},
    {name: '#output', type: 'table', readonly: true, pinned: true},
  ],
  optional: {
    format: {name: 'format', type: 'select', options: JOIN_FORMATS, default: 'auto'},
    suffix: {name: 'suffix', type: 'string', default: '_2'},
  },
});
