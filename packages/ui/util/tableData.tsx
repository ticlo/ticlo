import React, {isValidElement, type ReactNode} from 'react';
import {Image, Progress, Tag, Typography, type TableProps} from 'antd';
import type {ColumnFilterItem, ColumnType, CompareFn, SortOrder} from 'antd/es/table/interface.js';
import {DateTime} from 'luxon';
import {Block, encodeDisplay, type PropDesc} from '@ticlo/core';
import {useResolvedFilePath} from '@ticlo/react';
import {applyUiCallbackRefs} from './callbacks.ts';
import {parseLuxonDate} from './luxonPicker.ts';
import {mergeUiProps} from './props.ts';
import {renderUiNode} from './UiValues.ts';

export type TableFormat = 'object' | 'matrix' | 'array';
export type TableColumnMode = 'after' | 'before' | 'replace';

export const tableColumnModes = ['after', 'before', 'replace'] as const;
export const tableRenderTypes = [
  'auto',
  'text',
  'number',
  'boolean',
  'date',
  'tag',
  'link',
  'image',
  'progress',
  'color',
  'json',
  'worker',
] as const;
export type TableRenderType = (typeof tableRenderTypes)[number];

export const tableSorterModes = ['none', 'auto', 'string', 'number', 'date', 'server'] as const;
export type TableSorterMode = (typeof tableSorterModes)[number];

export const tableFilterMatches = ['equals', 'includes', 'startsWith', 'server'] as const;
export type TableFilterMatch = (typeof tableFilterMatches)[number];

export type MatrixColumnDesc = PropDesc & {title?: string};

export interface SourceColumn {
  name: string;
  index?: number;
  desc?: MatrixColumnDesc;
}

export interface NormalizedTableData {
  format: TableFormat;
  rows: readonly unknown[];
  sourceColumns: SourceColumn[];
  columnIndexByName: Map<string, number>;
  sourceColumnByName: Map<string, SourceColumn>;
  toRowObject: (row: unknown) => unknown;
}

export interface TableColumnSpec {
  block: Block;
  blockKey: string;
  id: string;
  column: string;
  title?: unknown;
  renderType: TableRenderType;
  worker?: unknown;
  rowAsObject?: boolean;
  dataIndex?: unknown;
  renderOptions?: Record<string, unknown>;
  width?: string | number;
  minWidth?: number;
  align?: ColumnType<unknown>['align'];
  fixed?: ColumnType<unknown>['fixed'];
  ellipsis?: ColumnType<unknown>['ellipsis'];
  hidden?: boolean;
  colSpan?: number;
  responsive?: ColumnType<unknown>['responsive'];
  className?: string;
  sorter?: TableSorterMode;
  sortOrder?: SortOrder;
  defaultSortOrder?: SortOrder;
  sortDirections?: SortOrder[];
  sorterMultiple?: number;
  filters?: unknown[];
  autoFilters?: boolean;
  filterMatch?: TableFilterMatch;
  filterMode?: ColumnType<unknown>['filterMode'];
  filterMultiple?: boolean;
  filterSearch?: boolean;
  filteredValue?: ColumnType<unknown>['filteredValue'];
  defaultFilteredValue?: ColumnType<unknown>['defaultFilteredValue'];
  callbackRefs?: Record<string, unknown>;
  nativeProps?: Record<string, unknown>;
}

export type WorkerCellRenderer = (
  spec: TableColumnSpec,
  value: unknown,
  row: unknown,
  rowKey: React.Key,
  rowIndex: number
) => ReactNode;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  if (value instanceof Block || isValidElement(value) || DateTime.isDateTime(value) || value instanceof Date) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function collectSampleIndices(length: number): number[] {
  if (length <= 256) {
    const indices: number[] = [];
    for (let i = 0; i < length; ++i) indices.push(i);
    return indices;
  }
  const indices: number[] = [];
  for (let i = 0; i < 64; ++i) indices.push(i);
  for (let i = Math.max(64, length - 64); i < length; ++i) indices.push(i);
  return indices;
}

/**
 * Normalize Ticlo's object-array, matrix `{columns, rows}`, and legacy array-of-arrays
 * table data without copying row arrays or row objects.
 */
export function normalizeTableData(dataSource: unknown): NormalizedTableData {
  const columnIndexByName = new Map<string, number>();
  const sourceColumnByName = new Map<string, SourceColumn>();

  if (isPlainObject(dataSource) && Array.isArray(dataSource.columns) && Array.isArray(dataSource.rows)) {
    const rows = dataSource.rows;
    const sourceColumns: SourceColumn[] = [];
    for (let i = 0; i < dataSource.columns.length; ++i) {
      const rawCol = dataSource.columns[i] as MatrixColumnDesc | undefined;
      const name = typeof rawCol?.name === 'string' && rawCol.name ? rawCol.name : String(i);
      const col: SourceColumn = {name, index: i, desc: rawCol};
      sourceColumns.push(col);
      if (!columnIndexByName.has(name)) {
        columnIndexByName.set(name, i);
        sourceColumnByName.set(name, col);
      }
    }
    const rowObjCache = new WeakMap<unknown[], Record<string, unknown>>();
    const toRowObject = (row: unknown): unknown => {
      if (!Array.isArray(row)) return row;
      let cached = rowObjCache.get(row);
      if (!cached) {
        cached = {};
        for (const col of sourceColumns) {
          Object.defineProperty(cached, col.name, {
            value: row[col.index!],
            enumerable: true,
            writable: true,
            configurable: true,
          });
        }
        rowObjCache.set(row, cached);
      }
      return cached;
    };
    return {format: 'matrix', rows, sourceColumns, columnIndexByName, sourceColumnByName, toRowObject};
  }

  if (Array.isArray(dataSource)) {
    const rows = dataSource;
    const sampleIndices = collectSampleIndices(rows.length);
    const firstNonNull = rows.find((r) => r != null);

    if (Array.isArray(firstNonNull)) {
      let maxLen = 0;
      for (const idx of sampleIndices) {
        const row = rows[idx];
        if (Array.isArray(row) && row.length > maxLen) maxLen = row.length;
      }
      const sourceColumns: SourceColumn[] = [];
      for (let i = 0; i < maxLen; ++i) {
        const name = String(i);
        const col: SourceColumn = {name, index: i};
        sourceColumns.push(col);
        columnIndexByName.set(name, i);
        sourceColumnByName.set(name, col);
      }
      const rowObjCache = new WeakMap<unknown[], Record<string, unknown>>();
      const toRowObject = (row: unknown): unknown => {
        if (!Array.isArray(row)) return row;
        let cached = rowObjCache.get(row);
        if (!cached) {
          cached = {};
          for (let i = 0; i < row.length; ++i) {
            cached[String(i)] = row[i];
          }
          rowObjCache.set(row, cached);
        }
        return cached;
      };
      return {format: 'array', rows, sourceColumns, columnIndexByName, sourceColumnByName, toRowObject};
    }

    const seenKeys = new Set<string>();
    const sourceColumns: SourceColumn[] = [];
    for (const idx of sampleIndices) {
      const row = rows[idx];
      if (!isPlainObject(row)) continue;
      for (const key of Object.keys(row)) {
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          const col: SourceColumn = {name: key};
          sourceColumns.push(col);
          sourceColumnByName.set(key, col);
        }
      }
    }
    return {
      format: 'object',
      rows,
      sourceColumns,
      columnIndexByName,
      sourceColumnByName,
      toRowObject: (row) => row,
    };
  }

  return {
    format: 'object',
    rows: [],
    sourceColumns: [],
    columnIndexByName,
    sourceColumnByName,
    toRowObject: (row) => row,
  };
}

function readSinglePathSegment(target: unknown, segment: unknown): unknown {
  if (target == null) return undefined;
  if (Array.isArray(target)) {
    const idx = typeof segment === 'number' ? segment : Number(segment);
    return Number.isInteger(idx) && idx >= 0 && idx < target.length ? target[idx] : undefined;
  }
  if (typeof target === 'object') {
    const key = String(segment);
    if (key === '__proto__' && !Object.hasOwn(target, key)) return undefined;
    return Object.hasOwn(target, key) ? Reflect.get(target, key) : undefined;
  }
  return undefined;
}

/**
 * Safely read a cell value from either object-row or matrix/array-row records.
 * When `columnName` is empty and no `dataIndex` is given, returns `undefined`
 * rather than leaking the entire row record.
 */
export function readCellValue(
  row: unknown,
  normalized: NormalizedTableData,
  columnName: string,
  dataIndex?: unknown
): unknown {
  if (row == null) return undefined;
  if (dataIndex !== undefined && dataIndex !== '') {
    if (Array.isArray(dataIndex)) {
      let cur: unknown = row;
      for (const seg of dataIndex) {
        cur = readSinglePathSegment(cur, seg);
        if (cur === undefined) return undefined;
      }
      return cur;
    }
    return readSinglePathSegment(row, dataIndex);
  }
  if (!columnName) return undefined;
  if (normalized.format !== 'object') {
    const idx = normalized.columnIndexByName.get(columnName);
    return idx !== undefined && Array.isArray(row) ? row[idx] : undefined;
  }
  return isPlainObject(row) && Object.hasOwn(row, columnName) ? Reflect.get(row, columnName) : undefined;
}

export type RowKeyResolver = (record: unknown) => React.Key;

/**
 * Build a stable Ant Design `rowKey` resolver across object rows and matrix/array rows.
 */
export function createRowKeyFn(normalized: NormalizedTableData, rowKey?: string): RowKeyResolver {
  const fallbackKeys = new WeakMap<object, string>();
  let nextId = 0;

  return (record: unknown): React.Key => {
    const targetColumn = rowKey || 'key';
    const candidate = readCellValue(record, normalized, targetColumn);
    if (typeof candidate === 'string' && candidate !== '') return candidate;
    if (typeof candidate === 'number' && Number.isFinite(candidate)) return candidate;

    if (record && typeof record === 'object') {
      let assigned = fallbackKeys.get(record);
      if (!assigned) {
        assigned = `__ticlo_row_${nextId++}`;
        fallbackKeys.set(record, assigned);
      }
      return assigned;
    }
    return `__ticlo_row_${nextId++}`;
  };
}

function TableImageCell({block, src, options}: {block: Block; src: string; options?: Record<string, unknown>}) {
  const resolvedSrc = useResolvedFilePath(block, src);
  const fallback = typeof options?.fallback === 'string' ? options.fallback : undefined;
  const resolvedFallback = useResolvedFilePath(block, fallback);
  const width = typeof options?.width === 'number' || typeof options?.width === 'string' ? options.width : undefined;
  const height =
    typeof options?.height === 'number' || typeof options?.height === 'string' ? options.height : undefined;
  const preview = typeof options?.preview === 'boolean' ? options.preview : undefined;
  const alt = typeof options?.alt === 'string' ? options.alt : undefined;

  return (
    <Image src={resolvedSrc} alt={alt} width={width} height={height} fallback={resolvedFallback} preview={preview} />
  );
}

function formatNumberCell(value: unknown, options?: Record<string, unknown>): ReactNode {
  const num =
    typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN;
  if (!Number.isFinite(num)) return String(value);

  const locale = typeof options?.locale === 'string' ? options.locale : undefined;
  const formatOpts: Intl.NumberFormatOptions = {};
  if (typeof options?.style === 'string') {
    formatOpts.style = options.style as Intl.NumberFormatOptions['style'];
  }
  if (typeof options?.currency === 'string') {
    formatOpts.currency = options.currency;
  }
  if (typeof options?.notation === 'string') {
    formatOpts.notation = options.notation as Intl.NumberFormatOptions['notation'];
  }
  if (typeof options?.useGrouping === 'boolean') {
    formatOpts.useGrouping = options.useGrouping;
  }
  if (typeof options?.precision === 'number' && Number.isInteger(options.precision) && options.precision >= 0) {
    formatOpts.minimumFractionDigits = options.precision;
    formatOpts.maximumFractionDigits = options.precision;
  } else {
    if (typeof options?.minimumFractionDigits === 'number') {
      formatOpts.minimumFractionDigits = options.minimumFractionDigits;
    }
    if (typeof options?.maximumFractionDigits === 'number') {
      formatOpts.maximumFractionDigits = options.maximumFractionDigits;
    }
  }
  try {
    return new Intl.NumberFormat(locale, formatOpts).format(num);
  } catch {
    return String(num);
  }
}

/** Render a cell value using one of `ui:table-column`'s built-in renderers. */
export function renderBuiltInCell(
  renderType: TableRenderType,
  value: unknown,
  tableBlock: Block,
  options?: Record<string, unknown>,
  colDesc?: PropDesc
): ReactNode {
  if (value === null || value === undefined) {
    return options?.emptyText !== undefined ? renderUiNode(options.emptyText) : '';
  }

  switch (renderType) {
    case 'text':
      return typeof value === 'object' ? encodeDisplay(value) : String(value);

    case 'number':
      return formatNumberCell(value, options);

    case 'boolean': {
      const bool = Boolean(value);
      const color = bool
        ? typeof options?.trueColor === 'string'
          ? options.trueColor
          : 'green'
        : typeof options?.falseColor === 'string'
          ? options.falseColor
          : 'default';
      const label = bool
        ? options?.trueLabel !== undefined
          ? String(options.trueLabel)
          : 'true'
        : options?.falseLabel !== undefined
          ? String(options.falseLabel)
          : 'false';
      return <Tag color={color}>{label}</Tag>;
    }

    case 'date': {
      const format = typeof options?.format === 'string' ? options.format : 'yyyy-MM-dd HH:mm:ss';
      const dt = parseLuxonDate(value);
      return dt ? dt.toFormat(format) : String(value);
    }

    case 'tag': {
      const colorMap = isPlainObject(options?.colorMap) ? options.colorMap : undefined;
      const defaultColor = typeof options?.color === 'string' ? options.color : undefined;
      const items = Array.isArray(value) ? value : [value];
      return items.map((item, idx) => {
        const text = String(item);
        const mapped = colorMap && Object.hasOwn(colorMap, text) ? colorMap[text] : undefined;
        const color = typeof mapped === 'string' ? mapped : defaultColor;
        return (
          <Tag key={`${idx}-${text}`} color={color}>
            {text}
          </Tag>
        );
      });
    }

    case 'link': {
      let href: string | undefined;
      let text: ReactNode;
      if (isPlainObject(value)) {
        href = typeof value.href === 'string' ? value.href : typeof value.url === 'string' ? value.url : undefined;
        text = value.text !== undefined ? renderUiNode(value.text) : (href ?? encodeDisplay(value));
      } else {
        const raw = String(value);
        const prefix = typeof options?.hrefPrefix === 'string' ? options.hrefPrefix : '';
        href = `${prefix}${raw}`;
        text = options?.text !== undefined ? renderUiNode(options.text) : raw;
      }
      const target = typeof options?.target === 'string' ? options.target : undefined;
      return (
        <Typography.Link href={href} target={target} rel={target === '_blank' ? 'noopener noreferrer' : undefined}>
          {text}
        </Typography.Link>
      );
    }

    case 'image':
      return typeof value === 'string' && value ? (
        <TableImageCell block={tableBlock} src={value} options={options} />
      ) : (
        ''
      );

    case 'progress': {
      const percent = typeof value === 'number' ? value : Number(value);
      if (!Number.isFinite(percent)) return String(value);
      const status =
        typeof options?.status === 'string'
          ? (options.status as 'normal' | 'exception' | 'active' | 'success')
          : undefined;
      const showInfo = typeof options?.showInfo === 'boolean' ? options.showInfo : undefined;
      const strokeColor = typeof options?.strokeColor === 'string' ? options.strokeColor : undefined;
      return <Progress percent={percent} size="small" status={status} showInfo={showInfo} strokeColor={strokeColor} />;
    }

    case 'color': {
      const colorText = String(value);
      return (
        <span style={{display: 'inline-flex', alignItems: 'center', gap: 6}}>
          <span
            style={{
              width: 12,
              height: 12,
              borderRadius: 2,
              border: '1px solid rgba(0, 0, 0, 0.15)',
              backgroundColor: colorText,
              flexShrink: 0,
            }}
          />
          <span>{colorText}</span>
        </span>
      );
    }

    case 'json':
      return <code>{typeof value === 'string' ? value : encodeDisplay(value)}</code>;

    case 'auto':
    default: {
      if (value instanceof Block || isValidElement(value)) return renderUiNode(value);
      if (DateTime.isDateTime(value)) {
        const format = typeof options?.format === 'string' ? options.format : 'yyyy-MM-dd HH:mm:ss';
        return value.isValid ? value.toFormat(format) : '';
      }
      if (colDesc?.type === 'date') {
        const dt = parseLuxonDate(value);
        if (dt) {
          const format =
            typeof options?.format === 'string'
              ? options.format
              : colDesc.showTime === false
                ? 'yyyy-MM-dd'
                : 'yyyy-MM-dd HH:mm:ss';
          return dt.toFormat(format);
        }
      }
      if (typeof value === 'boolean') return String(value);
      if (typeof value === 'object') return encodeDisplay(value);
      if (typeof value === 'string' || typeof value === 'number') return value;
      return String(value);
    }
  }
}

function compareCellValues(a: unknown, b: unknown, mode: Exclude<TableSorterMode, 'none' | 'server'>): number {
  const aMissing = a === null || a === undefined;
  const bMissing = b === null || b === undefined;
  if (aMissing && bMissing) return 0;
  if (aMissing) return -1;
  if (bMissing) return 1;

  if (mode === 'number') {
    const na = typeof a === 'number' ? a : Number(a);
    const nb = typeof b === 'number' ? b : Number(b);
    if (Number.isNaN(na) && Number.isNaN(nb)) return 0;
    if (Number.isNaN(na)) return -1;
    if (Number.isNaN(nb)) return 1;
    return na - nb;
  }

  if (mode === 'date') {
    const da = parseLuxonDate(a)?.toMillis();
    const db = parseLuxonDate(b)?.toMillis();
    if (da === undefined && db === undefined) return String(a).localeCompare(String(b));
    if (da === undefined) return -1;
    if (db === undefined) return 1;
    return da - db;
  }

  if (mode === 'string') {
    return String(a).localeCompare(String(b));
  }

  // 'auto'
  if (typeof a === 'number' && typeof b === 'number') {
    return a - b;
  }
  if (DateTime.isDateTime(a) || DateTime.isDateTime(b)) {
    const da = parseLuxonDate(a)?.toMillis();
    const db = parseLuxonDate(b)?.toMillis();
    if (da !== undefined && db !== undefined) return da - db;
  }
  return String(a).localeCompare(String(b));
}

function buildColumnSorter(spec: TableColumnSpec, normalized: NormalizedTableData): ColumnType<unknown>['sorter'] {
  const mode = spec.sorter;
  if (!mode || mode === 'none') return undefined;
  if (mode === 'server') {
    return spec.sorterMultiple !== undefined ? {multiple: spec.sorterMultiple} : true;
  }
  const compare: CompareFn<unknown> = (a, b) =>
    compareCellValues(
      readCellValue(a, normalized, spec.column, spec.dataIndex),
      readCellValue(b, normalized, spec.column, spec.dataIndex),
      mode
    );
  return spec.sorterMultiple !== undefined ? {compare, multiple: spec.sorterMultiple} : compare;
}

function buildColumnFilters(
  spec: TableColumnSpec,
  normalized: NormalizedTableData
): {filters?: ColumnFilterItem[]; onFilter?: ColumnType<unknown>['onFilter']} {
  let filters: ColumnFilterItem[] | undefined;
  if (Array.isArray(spec.filters)) {
    filters = spec.filters.map((item) => {
      if (isPlainObject(item) && Object.hasOwn(item, 'value')) {
        return {
          text: item.text !== undefined ? renderUiNode(item.text) : String(item.value),
          value: item.value as React.Key | boolean,
          ...(Array.isArray(item.children) ? {children: item.children as ColumnFilterItem[]} : undefined),
        };
      }
      return {text: String(item), value: item as React.Key | boolean};
    });
  } else if (spec.autoFilters) {
    const seen = new Set<string>();
    const derived: ColumnFilterItem[] = [];
    for (const row of normalized.rows) {
      if (derived.length >= 500) break;
      const val = readCellValue(row, normalized, spec.column, spec.dataIndex);
      if (val === null || val === undefined || typeof val === 'object') continue;
      const key = `${typeof val}:${String(val)}`;
      if (!seen.has(key)) {
        seen.add(key);
        derived.push({text: String(val), value: val as React.Key | boolean});
      }
    }
    filters = derived;
  }

  let onFilter: ColumnType<unknown>['onFilter'];
  const match = spec.filterMatch ?? 'equals';
  if (match !== 'server' && (filters || spec.nativeProps?.filters)) {
    onFilter = (filterVal, record) => {
      const cellVal = readCellValue(record, normalized, spec.column, spec.dataIndex);
      if (match === 'includes') {
        return cellVal != null && String(cellVal).toLowerCase().includes(String(filterVal).toLowerCase());
      }
      if (match === 'startsWith') {
        return cellVal != null && String(cellVal).toLowerCase().startsWith(String(filterVal).toLowerCase());
      }
      return cellVal === filterVal || (cellVal != null && String(cellVal) === String(filterVal));
    };
  }

  return {filters, onFilter};
}

interface ColumnEntry {
  userId: string;
  column: ColumnType<unknown>;
}

const columnOmitKeys = new Set(['children']);

export interface ComposeColumnsOptions {
  normalized: NormalizedTableData;
  columnSpecs: TableColumnSpec[];
  columnMode: TableColumnMode;
  visibleColumns?: unknown[];
  tableBlock: Block;
  tableRowAsObject: boolean;
  resolveRowKey: RowKeyResolver;
  renderWorkerCell: WorkerCellRenderer;
}

/**
 * Compose Ant Design table `columns` from auto-detected source columns and
 * `#order`-ed `ui:table-column` specs, honoring suppression, placement, and `visibleColumns`.
 */
export function composeTableColumns({
  normalized,
  columnSpecs,
  columnMode,
  visibleColumns,
  tableBlock,
  tableRowAsObject,
  resolveRowKey,
  renderWorkerCell,
}: ComposeColumnsOptions): NonNullable<TableProps<unknown>['columns']> {
  // 1. Only non-empty `id === column` suppresses the auto-generated default column.
  const suppressedDefaultNames = new Set<string>();
  for (const spec of columnSpecs) {
    if (spec.id !== '' && spec.column !== '' && spec.id === spec.column) {
      suppressedDefaultNames.add(spec.column);
    }
  }

  // 2. Build default columns unless `columnMode === 'replace'`.
  const defaultEntries: ColumnEntry[] = [];
  const usedKeys = new Set<string>();
  if (columnMode !== 'replace') {
    for (const srcCol of normalized.sourceColumns) {
      if (suppressedDefaultNames.has(srcCol.name)) continue;
      usedKeys.add(srcCol.name);
      const dataIndex = normalized.format === 'object' ? srcCol.name : srcCol.index;
      defaultEntries.push({
        userId: srcCol.name,
        column: {
          key: srcCol.name,
          title: srcCol.desc?.title ?? srcCol.name,
          dataIndex,
          render: (val) => renderBuiltInCell('auto', val, tableBlock, undefined, srcCol.desc),
        },
      });
    }
  }

  // 3. Build custom columns in `#order` sequence.
  const customEntries: ColumnEntry[] = [];
  for (const spec of columnSpecs) {
    let antdKey: string;
    if (spec.id === '') {
      antdKey = `\0col:${spec.blockKey}`;
    } else if (usedKeys.has(spec.id)) {
      antdKey = `${spec.id}\0${spec.blockKey}`;
    } else {
      antdKey = spec.id;
      usedKeys.add(spec.id);
    }

    const srcCol = spec.column ? normalized.sourceColumnByName.get(spec.column) : undefined;
    let dataIndex: ColumnType<unknown>['dataIndex'];
    if (spec.dataIndex !== undefined && spec.dataIndex !== '') {
      dataIndex = spec.dataIndex as ColumnType<unknown>['dataIndex'];
    } else if (spec.column !== '') {
      dataIndex =
        normalized.format === 'object'
          ? spec.column
          : (normalized.columnIndexByName.get(spec.column) as ColumnType<unknown>['dataIndex']);
    }

    const useWorker =
      (spec.renderType === 'worker' || (spec.renderType === 'auto' && Boolean(spec.worker))) && Boolean(spec.worker);
    const effectiveRowAsObject = spec.rowAsObject ?? tableRowAsObject;

    const render: ColumnType<unknown>['render'] = useWorker
      ? (_val, record, rowIndex) =>
          renderWorkerCell(
            spec,
            readCellValue(record, normalized, spec.column, spec.dataIndex),
            effectiveRowAsObject ? normalized.toRowObject(record) : record,
            resolveRowKey(record),
            rowIndex
          )
      : (_val, record) =>
          renderBuiltInCell(
            spec.renderType === 'worker' ? 'auto' : spec.renderType,
            readCellValue(record, normalized, spec.column, spec.dataIndex),
            tableBlock,
            spec.renderOptions,
            srcCol?.desc
          );

    const title =
      spec.title !== undefined && spec.title !== ''
        ? renderUiNode(spec.title)
        : (srcCol?.desc?.title ?? (spec.column || spec.id || ''));

    const sorter = buildColumnSorter(spec, normalized);
    const {filters, onFilter} = buildColumnFilters(spec, normalized);

    const shortcuts: Record<string, unknown> = {
      key: antdKey,
      title,
      dataIndex,
      render,
      width: spec.width,
      minWidth: spec.minWidth,
      align: spec.align,
      fixed: spec.fixed,
      ellipsis: spec.ellipsis,
      hidden: spec.hidden,
      colSpan: spec.colSpan,
      responsive: spec.responsive,
      className: spec.className,
      sorter,
      sortOrder: spec.sortOrder,
      defaultSortOrder: spec.defaultSortOrder,
      sortDirections: spec.sortDirections,
      filters,
      onFilter,
      filterMode: spec.filterMode,
      filterMultiple: spec.filterMultiple,
      filterSearch: spec.filterSearch,
      filteredValue: spec.filteredValue,
      defaultFilteredValue: spec.defaultFilteredValue,
    };

    const columnObj = mergeUiProps(spec.nativeProps, shortcuts, {omitKeys: columnOmitKeys});
    applyUiCallbackRefs(columnObj, spec.callbackRefs);

    customEntries.push({
      userId: spec.id,
      column: columnObj as ColumnType<unknown>,
    });
  }

  // 4. Filter/order by `visibleColumns` if provided, otherwise combine via `columnMode`.
  if (Array.isArray(visibleColumns) && visibleColumns.length > 0) {
    const byId = new Map<string, ColumnType<unknown>[]>();
    for (const entry of customEntries) {
      if (!entry.userId) continue;
      let list = byId.get(entry.userId);
      if (!list) {
        list = [];
        byId.set(entry.userId, list);
      }
      list.push(entry.column);
    }
    if (columnMode !== 'replace') {
      for (const entry of defaultEntries) {
        if (!byId.has(entry.userId)) {
          byId.set(entry.userId, [entry.column]);
        }
      }
    }
    const result: ColumnType<unknown>[] = [];
    const seen = new Set<string>();
    for (const rawId of visibleColumns) {
      if (typeof rawId !== 'string' || !rawId || seen.has(rawId)) continue;
      seen.add(rawId);
      const matched = byId.get(rawId);
      if (matched) result.push(...matched);
    }
    return result;
  }

  if (columnMode === 'before') {
    return [...customEntries, ...defaultEntries].map((e) => e.column);
  }
  if (columnMode === 'replace') {
    return customEntries.map((e) => e.column);
  }
  return [...defaultEntries, ...customEntries].map((e) => e.column);
}
