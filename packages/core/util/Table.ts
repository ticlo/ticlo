import type {PropDesc} from '../block/Descriptor.ts';

export type TableFormat = 'object' | 'matrix' | 'array';
export type ManagedTableFormat = 'auto' | 'object' | 'matrix';
export type MatrixColumnDesc = PropDesc & {title?: string};

export interface MatrixTable {
  columns: MatrixColumnDesc[];
  rows: unknown[][];
}

export interface TableColumnInfo {
  name: string;
  index?: number;
  desc?: MatrixColumnDesc;
}

export type TableKey = string | number;

export type TableEditAction =
  | {
      action: 'updateCell';
      rowKey?: string | number;
      rowIndex?: number;
      column: string;
      value: unknown;
      prevValue?: unknown;
      row?: unknown;
    }
  | {
      action: 'updateRow';
      rowKey?: string | number;
      rowIndex?: number;
      values: Record<string, unknown>;
      row?: unknown;
    }
  | {
      action: 'addRow';
      row?: Record<string, unknown> | unknown[];
      index?: number;
      position?: 'start' | 'end';
    }
  | {
      action: 'deleteRow';
      rowKey?: string | number;
      rowIndex?: number;
      row?: unknown;
    }
  | {
      action: 'replaceAll';
      data: unknown;
    };

export interface TableAdapter {
  readonly format: TableFormat;
  readonly rows: readonly unknown[];
  readonly columns: readonly TableColumnInfo[];
  readonly columnIndexByName: ReadonlyMap<string, number>;
  readonly columnByName: ReadonlyMap<string, TableColumnInfo>;
  colKey(name: string): TableKey | undefined;
  readCell(row: unknown, key: TableKey | undefined): unknown;
  readByName(row: unknown, name: string): unknown;
  toRowObject(row: unknown): unknown;
  cloneRow(row: unknown): unknown;
  createRow(values?: Record<string, unknown> | unknown[]): unknown;
  setCell(row: unknown, column: string, value: unknown): unknown;
  patchRow(row: unknown, values: Record<string, unknown>): unknown;
  wrap(rows: unknown[], columns?: MatrixColumnDesc[]): unknown;
}

const unsafeKeys = new Set(['__proto__', 'constructor', 'prototype']);

export function isUnsafeKey(key: string): boolean {
  return unsafeKeys.has(key);
}

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  if (typeof (value as {$$typeof?: unknown}).$$typeof === 'symbol') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function isMatrixTableRaw(value: unknown): value is {columns: unknown[]; rows: unknown[]} {
  return isPlainRecord(value) && Array.isArray(value.columns) && Array.isArray(value.rows);
}

export function isTableValue(value: unknown): boolean {
  return isMatrixTableRaw(value) || Array.isArray(value);
}

export function openValidTable(raw: unknown): TableAdapter | null {
  return isTableValue(raw) ? openTable(raw) : null;
}

export function parseColumnNames(raw: unknown): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && item !== '' && !unsafeKeys.has(item) && !seen.has(item)) {
        seen.add(item);
        result.push(item);
      }
    }
  } else if (typeof raw === 'string') {
    for (const part of raw.split(',')) {
      const name = part.trim();
      if (name !== '' && !unsafeKeys.has(name) && !seen.has(name)) {
        seen.add(name);
        result.push(name);
      }
    }
  }
  return result;
}

export function isEmptyCellValue(value: unknown): boolean {
  return value === null || value === undefined || value === '' || (typeof value === 'number' && Number.isNaN(value));
}

/**
 * Materialize column descriptors and matrix rows into `'matrix'`, `'object'`, or legacy `'array'` format.
 */
export function buildTableFromMatrix(columns: MatrixColumnDesc[], rows: unknown[][], format: TableFormat): unknown {
  if (format === 'matrix') {
    return {columns, rows};
  }
  if (format === 'array') {
    return rows;
  }
  const colLen = columns.length;
  const colNames = columns.map((col) => col.name);
  const safe = colNames.map((name) => name !== '' && !unsafeKeys.has(name));
  const out = new Array<Record<string, unknown>>(rows.length);
  for (let i = 0; i < rows.length; ++i) {
    const srcRow = rows[i];
    const obj: Record<string, unknown> = {};
    for (let j = 0; j < colLen; ++j) {
      if (safe[j] && srcRow[j] !== undefined) {
        obj[colNames[j]] = srcRow[j];
      }
    }
    out[i] = obj;
  }
  return out;
}

function collectSampleIndices(length: number): number[] {
  const indices: number[] = [];
  if (length <= 256) {
    for (let i = 0; i < length; ++i) indices.push(i);
    return indices;
  }
  for (let i = 0; i < 64; ++i) indices.push(i);
  for (let i = Math.max(64, length - 64); i < length; ++i) indices.push(i);
  return indices;
}

function createIndexedToRowObject(columns: readonly TableColumnInfo[]): (row: unknown) => unknown {
  const cache = new WeakMap<unknown[], Record<string, unknown>>();
  return (row: unknown): unknown => {
    if (!Array.isArray(row)) return row;
    let cached = cache.get(row);
    if (!cached) {
      cached = {};
      if (columns.length > 0) {
        for (const col of columns) {
          if (col.index === undefined || unsafeKeys.has(col.name)) continue;
          Object.defineProperty(cached, col.name, {
            value: row[col.index],
            enumerable: true,
            writable: true,
            configurable: true,
          });
        }
      } else {
        for (let i = 0; i < row.length; ++i) {
          cached[String(i)] = row[i];
        }
      }
      cache.set(row, cached);
    }
    return cached;
  };
}

function createMatrixAdapter(rawColumns: readonly MatrixColumnDesc[], rows: readonly unknown[]): TableAdapter {
  const columnIndexByName = new Map<string, number>();
  const columnByName = new Map<string, TableColumnInfo>();
  const columns: TableColumnInfo[] = [];

  for (let i = 0; i < rawColumns.length; ++i) {
    const rawCol = rawColumns[i];
    const name = typeof rawCol?.name === 'string' && rawCol.name ? rawCol.name : String(i);
    const col: TableColumnInfo = {name, index: i, desc: rawCol};
    columns.push(col);
    if (!columnIndexByName.has(name)) {
      columnIndexByName.set(name, i);
      columnByName.set(name, col);
    }
  }

  const colKey = (name: string): TableKey | undefined => columnIndexByName.get(name);
  const readCell = (row: unknown, key: TableKey | undefined): unknown => {
    if (row == null || key === undefined) return undefined;
    if (typeof key === 'number') {
      return Array.isArray(row) && Number.isInteger(key) && key >= 0 && key < row.length ? row[key] : undefined;
    }
    return undefined;
  };
  const cloneRow = (row: unknown): unknown[] => {
    const cloned = Array.isArray(row) ? row.slice() : [];
    while (cloned.length < columns.length) cloned.push(undefined);
    return cloned;
  };
  const setCell = (row: unknown, column: string, value: unknown): unknown => {
    const idx = columnIndexByName.get(column);
    if (idx === undefined) return row;
    const next = cloneRow(row);
    next[idx] = value;
    return next;
  };
  const patchRow = (row: unknown, values: Record<string, unknown>): unknown => {
    const next = cloneRow(row);
    for (const [key, val] of Object.entries(values)) {
      if (unsafeKeys.has(key)) continue;
      const idx = columnIndexByName.get(key);
      if (idx !== undefined) {
        next[idx] = val;
      }
    }
    return next;
  };
  const createRow = (values?: Record<string, unknown> | unknown[]): unknown[] => {
    if (Array.isArray(values)) {
      const next = values.slice(0, columns.length || values.length);
      while (next.length < columns.length) next.push(undefined);
      return next;
    }
    const next = new Array<unknown>(columns.length).fill(undefined);
    if (isPlainRecord(values)) {
      for (const [key, val] of Object.entries(values)) {
        if (unsafeKeys.has(key)) continue;
        const idx = columnIndexByName.get(key);
        if (idx !== undefined) {
          next[idx] = val;
        }
      }
    }
    return next;
  };

  return {
    format: 'matrix',
    rows,
    columns,
    columnIndexByName,
    columnByName,
    colKey,
    readCell,
    readByName: (row, name) => readCell(row, colKey(name)),
    toRowObject: createIndexedToRowObject(columns),
    cloneRow,
    createRow,
    setCell,
    patchRow,
    wrap: (nextRows, nextColumns) => ({
      columns: nextColumns ?? [...rawColumns],
      rows: nextRows,
    }),
  };
}

function createArrayAdapter(rows: readonly unknown[]): TableAdapter {
  const columnIndexByName = new Map<string, number>();
  const columnByName = new Map<string, TableColumnInfo>();
  const sampleIndices = collectSampleIndices(rows.length);
  let maxLen = 0;
  for (const idx of sampleIndices) {
    const row = rows[idx];
    if (Array.isArray(row) && row.length > maxLen) maxLen = row.length;
  }
  const columns: TableColumnInfo[] = [];
  for (let i = 0; i < maxLen; ++i) {
    const name = String(i);
    const col: TableColumnInfo = {name, index: i};
    columns.push(col);
    columnIndexByName.set(name, i);
    columnByName.set(name, col);
  }

  const colKey = (name: string): TableKey | undefined => columnIndexByName.get(name);
  const readCell = (row: unknown, key: TableKey | undefined): unknown => {
    if (row == null || key === undefined || typeof key !== 'number') return undefined;
    return Array.isArray(row) && Number.isInteger(key) && key >= 0 && key < row.length ? row[key] : undefined;
  };
  const cloneRow = (row: unknown): unknown[] => (Array.isArray(row) ? row.slice() : []);
  const setCell = (row: unknown, column: string, value: unknown): unknown => {
    const idx = columnIndexByName.get(column);
    if (idx === undefined) return row;
    const next = cloneRow(row);
    while (next.length <= idx) next.push(undefined);
    next[idx] = value;
    return next;
  };
  const patchRow = (row: unknown, values: Record<string, unknown>): unknown => {
    const next = cloneRow(row);
    for (const [key, val] of Object.entries(values)) {
      if (unsafeKeys.has(key)) continue;
      const idx = columnIndexByName.get(key);
      if (idx !== undefined) {
        while (next.length <= idx) next.push(undefined);
        next[idx] = val;
      }
    }
    return next;
  };
  const createRow = (values?: Record<string, unknown> | unknown[]): unknown[] => {
    if (Array.isArray(values)) return values.slice();
    const next = new Array<unknown>(columns.length).fill(undefined);
    if (isPlainRecord(values)) {
      for (const [key, val] of Object.entries(values)) {
        if (unsafeKeys.has(key)) continue;
        const idx = columnIndexByName.get(key);
        if (idx !== undefined) {
          next[idx] = val;
        }
      }
    }
    return next;
  };

  return {
    format: 'array',
    rows,
    columns,
    columnIndexByName,
    columnByName,
    colKey,
    readCell,
    readByName: (row, name) => readCell(row, colKey(name)),
    toRowObject: createIndexedToRowObject(columns),
    cloneRow,
    createRow,
    setCell,
    patchRow,
    wrap: (nextRows) => nextRows,
  };
}

function createObjectAdapter(rows: readonly unknown[]): TableAdapter {
  const columnIndexByName = new Map<string, number>();
  const columnByName = new Map<string, TableColumnInfo>();
  const seenKeys = new Set<string>();
  const columns: TableColumnInfo[] = [];

  for (const idx of collectSampleIndices(rows.length)) {
    const row = rows[idx];
    if (!isPlainRecord(row)) continue;
    for (const key of Object.keys(row)) {
      if (unsafeKeys.has(key) || seenKeys.has(key)) continue;
      seenKeys.add(key);
      const col: TableColumnInfo = {name: key};
      columns.push(col);
      columnByName.set(key, col);
    }
  }

  const colKey = (name: string): TableKey | undefined => {
    if (!name || unsafeKeys.has(name)) return undefined;
    return name;
  };
  const readCell = (row: unknown, key: TableKey | undefined): unknown => {
    if (row == null || key === undefined || typeof key !== 'string') return undefined;
    if (unsafeKeys.has(key) || !isPlainRecord(row)) return undefined;
    return Object.hasOwn(row, key) ? Reflect.get(row, key) : undefined;
  };
  const cloneRow = (row: unknown): Record<string, unknown> => (isPlainRecord(row) ? {...row} : {});
  const setCell = (row: unknown, column: string, value: unknown): Record<string, unknown> => {
    const next = cloneRow(row);
    if (column && !unsafeKeys.has(column)) {
      next[column] = value;
    }
    return next;
  };
  const patchRow = (row: unknown, values: Record<string, unknown>): Record<string, unknown> => {
    const next = cloneRow(row);
    for (const [key, val] of Object.entries(values)) {
      if (key && !unsafeKeys.has(key)) {
        next[key] = val;
      }
    }
    return next;
  };
  const createRow = (values?: Record<string, unknown> | unknown[]): Record<string, unknown> => {
    if (isPlainRecord(values)) {
      const next: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(values)) {
        if (key && !unsafeKeys.has(key)) {
          next[key] = val;
        }
      }
      return next;
    }
    if (Array.isArray(values)) {
      const next: Record<string, unknown> = {};
      for (let i = 0; i < columns.length && i < values.length; ++i) {
        next[columns[i].name] = values[i];
      }
      return next;
    }
    return {};
  };

  return {
    format: 'object',
    rows,
    columns,
    columnIndexByName,
    columnByName,
    colKey,
    readCell,
    readByName: (row, name) => readCell(row, colKey(name)),
    toRowObject: (row) => row,
    cloneRow,
    createRow,
    setCell,
    patchRow,
    wrap: (nextRows) => nextRows,
  };
}

/**
 * Open a table in object-array, matrix `{columns, rows}`, or legacy array-of-arrays format
 * without copying row arrays or row objects.
 */
export function openTable(raw: unknown, options?: {format?: ManagedTableFormat}): TableAdapter {
  if (isMatrixTableRaw(raw)) {
    return createMatrixAdapter(raw.columns as MatrixColumnDesc[], raw.rows);
  }
  if (Array.isArray(raw)) {
    const firstNonNull = raw.find((r) => r != null);
    if (Array.isArray(firstNonNull)) {
      return createArrayAdapter(raw);
    }
    if (raw.length === 0 && options?.format === 'matrix') {
      return createMatrixAdapter([], []);
    }
    return createObjectAdapter(raw);
  }
  if (options?.format === 'matrix') {
    return createMatrixAdapter([], []);
  }
  return createObjectAdapter([]);
}

/**
 * Convert a table between `'object'` (Record[]) and `'matrix'` (`{columns, rows}`).
 */
export function convertTableFormat(raw: unknown, targetFormat: 'object' | 'matrix'): unknown {
  if (raw == null) {
    return targetFormat === 'matrix' ? {columns: [], rows: []} : [];
  }

  if (targetFormat === 'matrix') {
    if (isMatrixTableRaw(raw)) {
      return raw;
    }
    const adapter = openTable(raw);
    const columns: MatrixColumnDesc[] = adapter.columns.map((col) =>
      col.desc ? {...col.desc} : {name: col.name, type: 'any'}
    );
    const keys = columns.map((col) => col.name);
    const rows: unknown[][] = adapter.rows.map((row) => {
      if (Array.isArray(row)) {
        const next = row.slice(0, keys.length);
        while (next.length < keys.length) next.push(undefined);
        return next;
      }
      return keys.map((key) => adapter.readByName(row, key));
    });
    return {columns, rows};
  }

  // targetFormat === 'object'
  if (Array.isArray(raw)) {
    const firstNonNull = raw.find((r) => r != null);
    if (!Array.isArray(firstNonNull)) {
      return raw;
    }
  }
  const adapter = openTable(raw);
  return adapter.rows.map((row) => {
    const obj = adapter.toRowObject(row);
    return isPlainRecord(obj) ? {...obj} : {};
  });
}

const validEditActions = new Set(['updateCell', 'updateRow', 'addRow', 'deleteRow', 'replaceAll']);

export function isTableEditAction(val: unknown): val is TableEditAction {
  if (!isPlainRecord(val) || typeof val.action !== 'string' || !validEditActions.has(val.action)) {
    return false;
  }
  if (val.action === 'updateCell') {
    return typeof val.column === 'string' && val.column !== '';
  }
  if (val.action === 'updateRow') {
    return isPlainRecord(val.values);
  }
  return true;
}

function findRowIndex(
  adapter: TableAdapter,
  keyCol: TableKey | undefined,
  rowKey?: string | number,
  rowIndex?: number
): number {
  if (rowKey !== undefined && keyCol !== undefined) {
    for (let i = 0; i < adapter.rows.length; ++i) {
      if (Object.is(adapter.readCell(adapter.rows[i], keyCol), rowKey)) {
        return i;
      }
    }
    return -1;
  }
  if (typeof rowIndex === 'number' && Number.isInteger(rowIndex) && rowIndex >= 0 && rowIndex < adapter.rows.length) {
    return rowIndex;
  }
  return -1;
}

function generateUniqueKey(
  existingRows: readonly unknown[],
  adapter: TableAdapter,
  keyCol: TableKey | undefined,
  generateKey?: () => string
): string {
  const existing = new Set<unknown>();
  if (keyCol !== undefined) {
    for (const row of existingRows) {
      existing.add(adapter.readCell(row, keyCol));
    }
  }
  if (generateKey) {
    for (let i = 0; i < 1000; ++i) {
      const candidate = generateKey();
      if (!existing.has(candidate)) return candidate;
    }
  }
  let seq = existingRows.length + 1;
  while (existing.has(`row_${seq}`)) {
    ++seq;
  }
  return `row_${seq}`;
}

export interface ApplyTableEditOptions {
  rowKey?: string;
  format?: ManagedTableFormat;
  generateKey?: () => string;
}

/**
 * Immutably apply a `TableEditAction` to an object-array, matrix, or array-of-arrays table,
 * shallow-copying only the rows array and the single modified row.
 */
export function applyTableEdit(
  table: unknown,
  action: TableEditAction,
  options?: ApplyTableEditOptions
): {table: unknown; changed: boolean} {
  if (action.action === 'replaceAll') {
    const next =
      options?.format === 'object' || options?.format === 'matrix'
        ? convertTableFormat(action.data, options.format)
        : action.data;
    return {table: next, changed: true};
  }

  let workingTable = table;
  if (options?.format === 'object' || options?.format === 'matrix') {
    if (workingTable == null) {
      workingTable = convertTableFormat(undefined, options.format);
    } else if (options.format === 'matrix' && !isMatrixTableRaw(workingTable)) {
      workingTable = convertTableFormat(workingTable, 'matrix');
    } else if (options.format === 'object' && isMatrixTableRaw(workingTable)) {
      workingTable = convertTableFormat(workingTable, 'object');
    }
  }

  let adapter = openTable(workingTable, {format: options?.format});
  const keyField = options?.rowKey || 'key';
  let keyCol = adapter.colKey(keyField);

  switch (action.action) {
    case 'updateCell': {
      const idx = findRowIndex(adapter, keyCol, action.rowKey, action.rowIndex);
      if (idx < 0) return {table: workingTable, changed: false};
      const colKey = adapter.colKey(action.column);
      if (colKey === undefined) return {table: workingTable, changed: false};
      const targetRow = adapter.rows[idx];
      const prev = adapter.readCell(targetRow, colKey);
      if (Object.is(prev, action.value)) {
        return {table: workingTable, changed: false};
      }
      const nextRows = adapter.rows.slice();
      nextRows[idx] = adapter.setCell(targetRow, action.column, action.value);
      return {table: adapter.wrap(nextRows), changed: true};
    }

    case 'updateRow': {
      const idx = findRowIndex(adapter, keyCol, action.rowKey, action.rowIndex);
      if (idx < 0) return {table: workingTable, changed: false};
      const targetRow = adapter.rows[idx];
      let hasActualChange = false;
      for (const [colName, nextVal] of Object.entries(action.values)) {
        if (unsafeKeys.has(colName)) continue;
        const cKey = adapter.colKey(colName);
        if (cKey === undefined) continue;
        if (adapter.format === 'object') {
          const hadOwn = isPlainRecord(targetRow) && Object.hasOwn(targetRow, colName);
          const curVal = hadOwn ? Reflect.get(targetRow, colName) : undefined;
          if (!(hadOwn ? Object.is(curVal, nextVal) : nextVal === undefined)) {
            hasActualChange = true;
            break;
          }
        } else if (!Object.is(adapter.readCell(targetRow, cKey), nextVal)) {
          hasActualChange = true;
          break;
        }
      }
      if (!hasActualChange) return {table: workingTable, changed: false};
      const nextRows = adapter.rows.slice();
      nextRows[idx] = adapter.patchRow(targetRow, action.values);
      return {table: adapter.wrap(nextRows), changed: true};
    }

    case 'addRow': {
      let nextColumns: MatrixColumnDesc[] | undefined;
      if (adapter.format === 'matrix' && adapter.columns.length === 0 && isPlainRecord(action.row)) {
        const inferredCols: MatrixColumnDesc[] = [];
        const seen = new Set<string>();
        if (keyField && !unsafeKeys.has(keyField)) {
          inferredCols.push({name: keyField, type: 'string'});
          seen.add(keyField);
        }
        for (const k of Object.keys(action.row)) {
          if (k && !unsafeKeys.has(k) && !seen.has(k)) {
            seen.add(k);
            inferredCols.push({name: k, type: 'any'});
          }
        }
        nextColumns = inferredCols;
        adapter = createMatrixAdapter(inferredCols, adapter.rows);
        keyCol = adapter.colKey(keyField);
      }

      let newRow = adapter.createRow(action.row);
      if (keyCol !== undefined) {
        const currentKey = adapter.readCell(newRow, keyCol);
        if (currentKey === null || currentKey === undefined || currentKey === '') {
          const uniqueKey = generateUniqueKey(adapter.rows, adapter, keyCol, options?.generateKey);
          newRow = adapter.setCell(newRow, keyField, uniqueKey);
        }
      }

      const nextRows = adapter.rows.slice();
      let insertAt = nextRows.length;
      if (typeof action.index === 'number' && Number.isFinite(action.index)) {
        insertAt = Math.max(0, Math.min(nextRows.length, Math.trunc(action.index)));
      } else if (action.position === 'start') {
        insertAt = 0;
      }
      nextRows.splice(insertAt, 0, newRow);
      return {table: adapter.wrap(nextRows, nextColumns), changed: true};
    }

    case 'deleteRow': {
      const idx = findRowIndex(adapter, keyCol, action.rowKey, action.rowIndex);
      if (idx < 0) return {table: workingTable, changed: false};
      const nextRows = adapter.rows.slice();
      nextRows.splice(idx, 1);
      return {table: adapter.wrap(nextRows), changed: true};
    }
  }
}
