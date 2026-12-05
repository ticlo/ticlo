import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Table, type TableProps} from 'antd';
import type {ColumnType, FilterValue, SorterResult, SortOrder} from 'antd/es/table/interface.js';
import {applyTableEdit, Block, getBlockOrder, globalFunctions, type PropDesc, type TableEditAction} from '@ticlo/core';
import {metaKey, useBlockProps, useControlValue} from '@ticlo/react';
import {applyUiCallbackRefs} from '../util/callbacks.ts';
import {projectScalarObject} from '../util/luxonPicker.ts';
import {
  composeCallbacks,
  mergeUiProps,
  uiClassProperty,
  uiCommonAttributes,
  uiCommonConfigs,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {
  composeTableColumns,
  createRowKeyFn,
  normalizeTableData,
  tableColumnModes,
  tableEditModes,
  tableEditTypes,
  tableFilterMatches,
  tableRenderTypes,
  tableSorterModes,
  type EditableCellContext,
  type TableColumnMode,
  type TableColumnSpec,
  type TableEditMode,
  type TableEditType,
  type TableFilterMatch,
  type TableRenderType,
  type TableSorterMode,
} from '../util/tableData.tsx';
import {
  isEditValueEmpty,
  TableAddRowFooter,
  TableEditCell,
  TableRowActions,
  TableRowEditContext,
  type TableRowEditContextValue,
} from '../util/tableEdit.tsx';
import {TableWorkerCell, TableWorkerPool} from '../util/tableWorker.tsx';
import {emitUiEvent, snapshotEvent, useUiEvents} from '../util/UiEvent.ts';
import {renderUiNode, UiValues} from '../util/UiValues.ts';
import {useUiComp} from '../util/useUiComp.tsx';

const tableSizes = ['large', 'medium', 'small'] as const;
const tableLayouts = ['auto', 'fixed'] as const;
const tableSelectionTypes = ['none', 'checkbox', 'radio'] as const;
const columnAligns = ['left', 'center', 'right'] as const;
const columnFixedOptions = ['left', 'right', 'start', 'end'] as const;
const columnFilterModes = ['menu', 'tree'] as const;
const columnSortOrders = ['ascend', 'descend'] as const;

const sampleTableData = [
  {key: '1', name: 'Alice', age: 32, status: 'Active'},
  {key: '2', name: 'Bob', age: 28, status: 'Pending'},
];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function isWorkerSourceSet(value: unknown): boolean {
  return (typeof value === 'string' && value !== '') || isPlainObject(value);
}

function readOptionalEnum<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}

function readTableColumnSpec(colBlock: Block): TableColumnSpec {
  const rawId = colBlock.getValue('id');
  const rawCol = colBlock.getValue('column');
  const rawRenderType = colBlock.getValue('renderType');
  const rawWidth = colBlock.getValue('width');
  const rawMinWidth = colBlock.getValue('minWidth');
  const rawColSpan = colBlock.getValue('colSpan');
  const rawSorterMultiple = colBlock.getValue('sorterMultiple');
  const rawProps = colBlock.getValue('props');
  const rawRenderOptions = colBlock.getValue('renderOptions');
  const rawEditOptions = colBlock.getValue('editOptions');
  const rawCallbackRefs = colBlock.getValue('callbackRefs');

  return {
    block: colBlock,
    blockKey: colBlock._blockId,
    id: typeof rawId === 'string' ? rawId : '',
    column: typeof rawCol === 'string' ? rawCol : '',
    title: colBlock.getValue('title'),
    renderType: readOptionalEnum<TableRenderType>(rawRenderType, tableRenderTypes) ?? 'auto',
    worker: colBlock.getValue('worker'),
    rowAsObject: UiValues.optionalBoolean.convert(colBlock.getValue('rowAsObject')),
    dataIndex: colBlock.getValue('dataIndex'),
    renderOptions: isPlainObject(rawRenderOptions) ? rawRenderOptions : undefined,
    editable: UiValues.optionalBoolean.convert(colBlock.getValue('editable')),
    editType: readOptionalEnum<TableEditType>(colBlock.getValue('editType'), tableEditTypes),
    editOptions: isPlainObject(rawEditOptions) ? rawEditOptions : undefined,
    width:
      typeof rawWidth === 'string' || (typeof rawWidth === 'number' && Number.isFinite(rawWidth))
        ? rawWidth
        : undefined,
    minWidth: typeof rawMinWidth === 'number' && Number.isFinite(rawMinWidth) ? rawMinWidth : undefined,
    align: readOptionalEnum(colBlock.getValue('align'), columnAligns),
    fixed: readOptionalEnum(colBlock.getValue('fixed'), columnFixedOptions),
    ellipsis: colBlock.getValue('ellipsis') as ColumnType<unknown>['ellipsis'],
    hidden: UiValues.optionalBoolean.convert(colBlock.getValue('hidden')),
    colSpan: typeof rawColSpan === 'number' && Number.isFinite(rawColSpan) ? rawColSpan : undefined,
    responsive: UiValues.optionalArray.convert(colBlock.getValue('responsive')) as ColumnType<unknown>['responsive'],
    className: UiValues.optionalString.convert(colBlock.getValue('className')),
    sorter: readOptionalEnum<TableSorterMode>(colBlock.getValue('sorter'), tableSorterModes),
    sortOrder: readOptionalEnum<SortOrder>(colBlock.getValue('sortOrder'), columnSortOrders),
    defaultSortOrder: readOptionalEnum<SortOrder>(colBlock.getValue('defaultSortOrder'), columnSortOrders),
    sortDirections: UiValues.optionalArray.convert(colBlock.getValue('sortDirections')) as SortOrder[] | undefined,
    sorterMultiple:
      typeof rawSorterMultiple === 'number' && Number.isFinite(rawSorterMultiple) ? rawSorterMultiple : undefined,
    filters: UiValues.optionalArray.convert(colBlock.getValue('filters')),
    autoFilters: UiValues.optionalBoolean.convert(colBlock.getValue('autoFilters')),
    filterMatch: readOptionalEnum<TableFilterMatch>(colBlock.getValue('filterMatch'), tableFilterMatches),
    filterMode: readOptionalEnum(colBlock.getValue('filterMode'), columnFilterModes),
    filterMultiple: UiValues.optionalBoolean.convert(colBlock.getValue('filterMultiple')),
    filterSearch: UiValues.optionalBoolean.convert(colBlock.getValue('filterSearch')),
    filteredValue: UiValues.optionalArray.convert(
      colBlock.getValue('filteredValue')
    ) as ColumnType<unknown>['filteredValue'],
    defaultFilteredValue: UiValues.optionalArray.convert(
      colBlock.getValue('defaultFilteredValue')
    ) as ColumnType<unknown>['defaultFilteredValue'],
    callbackRefs: isPlainObject(rawCallbackRefs) ? rawCallbackRefs : undefined,
    nativeProps: isPlainObject(rawProps) ? rawProps : undefined,
  };
}

const orderOnlyMap = {
  '#order': {value: UiValues.any},
};

function getOrderedColumnBlocks(block: Block, orderList: unknown): {owner: Block; names: string[]; blocks: Block[]} {
  const source = getBlockOrder(block, orderList);
  if (!source) return {owner: block, names: [], blocks: []};
  const owner = source.owner instanceof Block ? source.owner : block;
  const names = [...new Set(source.order.filter((name) => name !== 'content'))];
  const blocks: Block[] = [];
  for (const name of names) {
    const child = owner.getValue(name);
    if (child instanceof Block && child.getValue('#is') === 'ui:table-column') {
      blocks.push(child);
    }
  }
  return {owner, names, blocks};
}

function useTableColumns(block: Block): TableColumnSpec[] {
  const {'#order': orderList} = useBlockProps(block, orderOnlyMap);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const {owner, names} = getOrderedColumnBlocks(block, orderList);
    if (!names.length) return;
    let mounted = true;
    let subscribing = true;
    const watchedBlocks = new Map<Block, {onChildChange: (prop: {_name: string}) => void}>();

    const triggerUpdate = () => {
      if (!subscribing && mounted) setVersion((v) => v + 1);
    };

    const syncChildWatches = () => {
      const current = new Set(getOrderedColumnBlocks(block, orderList).blocks);
      for (const [child, listener] of watchedBlocks) {
        if (!current.has(child)) {
          child.unwatch(listener);
          watchedBlocks.delete(child);
        }
      }
      for (const child of current) {
        if (!watchedBlocks.has(child)) {
          const listener = {
            onChildChange(prop: {_name: string}) {
              if (prop._name.startsWith('#tableWorkers_')) return;
              triggerUpdate();
            },
          };
          child.watch(listener);
          watchedBlocks.set(child, listener);
        }
      }
    };

    const propListener = {
      onChange() {
        syncChildWatches();
        triggerUpdate();
      },
    };

    const properties = names.map((name) => {
      const property = owner.getProperty(name, true);
      property.listen(propListener);
      return property;
    });
    syncChildWatches();
    subscribing = false;

    return () => {
      mounted = false;
      for (const property of properties) property.unlisten(propListener);
      for (const [child, listener] of watchedBlocks) child.unwatch(listener);
    };
  }, [block, orderList]);

  return useMemo(() => {
    void version;
    return getOrderedColumnBlocks(block, orderList).blocks.map(readTableColumnSpec);
  }, [block, orderList, version]);
}

function projectSingleSorter(sorter: SorterResult<unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (sorter.columnKey !== undefined) out.columnKey = sorter.columnKey;
  if (sorter.field !== undefined) out.field = projectScalarObject(sorter.field);
  if (sorter.order !== undefined) out.order = sorter.order;
  return out;
}

function projectSorter(sorter: SorterResult<unknown> | SorterResult<unknown>[] | undefined): unknown {
  if (!sorter) return undefined;
  return Array.isArray(sorter) ? sorter.map(projectSingleSorter) : projectSingleSorter(sorter);
}

const tablePropMap = {
  dataSource: {value: UiValues.any},
  rowKey: {value: UiValues.optionalString},
  columnMode: {value: UiValues.optionalSelect, options: tableColumnModes},
  size: {value: UiValues.optionalSelect, options: tableSizes},
  bordered: {value: UiValues.optionalBoolean},
  loading: {value: UiValues.optionalBoolean},
  visibleColumns: {value: UiValues.optionalArray},
  rowAsObject: {value: UiValues.optionalBoolean},
  showHeader: {value: UiValues.optionalBoolean},
  tableLayout: {value: UiValues.optionalSelect, options: tableLayouts},
  pagination: {value: UiValues.any},
  page: {value: UiValues.optionalNumber},
  pageSize: {value: UiValues.optionalNumber},
  total: {value: UiValues.optionalNumber},
  scroll: {value: UiValues.optionalObject},
  sticky: {value: UiValues.any},
  virtual: {value: UiValues.optionalBoolean},
  selectionType: {value: UiValues.optionalSelect, options: tableSelectionTypes},
  selectedRowKeys: {value: UiValues.optionalArray},
  rowSelection: {value: UiValues.optionalObject},
  expandedRowKeys: {value: UiValues.optionalArray},
  expandable: {value: UiValues.optionalObject},
  expandedRowWorker: {value: UiValues.any},
  title: {value: UiValues.any},
  footer: {value: UiValues.any},
  emptyText: {value: UiValues.any},
  sortDirections: {value: UiValues.optionalArray},
  showSorterTooltip: {value: UiValues.any},
  editMode: {value: UiValues.optionalSelect, options: tableEditModes},
  allowAdd: {value: UiValues.optionalBoolean},
  allowDelete: {value: UiValues.optionalBoolean},
  newRowDefaults: {value: UiValues.optionalObject},
  callbackRefs: {value: UiValues.optionalObject},
};

const tableOmitKeys = new Set(['children', 'ref']);
const tableEvents = ['onSelectChange', 'onExpand', 'onChange', 'onRowClick', 'onRowDoubleClick'] as const;

export function UiTable({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp<React.ComponentRef<typeof Table>>(block, {
    noChildren: true,
  });
  const {
    dataSource,
    rowKey,
    columnMode,
    size,
    bordered,
    loading,
    visibleColumns,
    rowAsObject,
    showHeader,
    tableLayout,
    pagination,
    page,
    pageSize,
    total,
    scroll,
    sticky,
    virtual,
    selectionType,
    selectedRowKeys,
    rowSelection,
    expandedRowKeys,
    expandable,
    expandedRowWorker,
    title,
    footer,
    emptyText,
    sortDirections,
    showSorterTooltip,
    editMode,
    allowAdd,
    allowDelete,
    newRowDefaults,
    callbackRefs,
  } = useBlockProps(block, tablePropMap);

  const columnSpecs = useTableColumns(block);
  const events = useUiEvents(block, tableEvents);
  const [controlDataSource, setDataSource, isDataSourceBound] = useControlValue(block, 'dataSource', dataSource, {
    outputName: false,
  });
  const [controlPage, setPage] = useControlValue(block, 'page', page);
  const [controlPageSize, setPageSize] = useControlValue(block, 'pageSize', pageSize, {
    outputName: 'pageSizeOutput',
  });
  const [controlSelectedRowKeys, setSelectedRowKeys] = useControlValue(block, 'selectedRowKeys', selectedRowKeys);
  const [controlExpandedRowKeys, setExpandedRowKeys] = useControlValue(block, 'expandedRowKeys', expandedRowKeys, {
    outputName: 'expandedRowKeysOutput',
  });

  const normalized = useMemo(() => normalizeTableData(controlDataSource), [controlDataSource]);
  const tableRowAsObject = rowAsObject === true;
  const effectiveRowKey = rowKey || 'key';
  const rowKeyFn = useMemo(() => createRowKeyFn(normalized, rowKey), [normalized, rowKey]);
  const effectiveEditMode: TableEditMode = (editMode as TableEditMode | undefined) ?? 'none';
  const effectiveAllowAdd = allowAdd === true;
  const effectiveAllowDelete = allowDelete === true;

  const [editingRowKey, setEditingRowKey] = useState<React.Key | undefined>(undefined);
  const [draftValues, setDraftValues] = useState<Record<string, unknown>>({});
  const [rowErrors, setRowErrors] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (effectiveEditMode !== 'row') {
      if (editingRowKey !== undefined) {
        setEditingRowKey(undefined);
        setDraftValues({});
        setRowErrors({});
      }
      return;
    }
    if (editingRowKey !== undefined) {
      const stillExists = normalized.rows.some((r) => rowKeyFn(r) === editingRowKey);
      if (!stillExists) {
        setEditingRowKey(undefined);
        setDraftValues({});
        setRowErrors({});
      }
    }
  }, [effectiveEditMode, editingRowKey, normalized.rows, rowKeyFn]);

  const columnPoolsRef = useRef(new Map<string, TableWorkerPool>());
  const expandedPoolRef = useRef<TableWorkerPool | undefined>(undefined);
  const [poolsVersion, setPoolsVersion] = useState(0);

  useEffect(() => {
    let changed = false;
    const activeWorkerKeys = new Set<string>();
    for (const spec of columnSpecs) {
      const usesWorker =
        (spec.renderType === 'worker' || (spec.renderType === 'auto' && isWorkerSourceSet(spec.worker))) &&
        isWorkerSourceSet(spec.worker);
      if (!usesWorker) continue;
      activeWorkerKeys.add(spec.blockKey);
      const existing = columnPoolsRef.current.get(spec.blockKey);
      if (existing) {
        existing.setSource(spec.worker);
      } else {
        columnPoolsRef.current.set(spec.blockKey, new TableWorkerPool(block, spec.worker));
        changed = true;
      }
    }
    for (const [key, pool] of columnPoolsRef.current) {
      if (!activeWorkerKeys.has(key)) {
        pool.destroy();
        columnPoolsRef.current.delete(key);
        changed = true;
      }
    }

    if (isWorkerSourceSet(expandedRowWorker)) {
      if (expandedPoolRef.current) {
        expandedPoolRef.current.setSource(expandedRowWorker);
      } else {
        expandedPoolRef.current = new TableWorkerPool(block, expandedRowWorker);
        changed = true;
      }
    } else if (expandedPoolRef.current) {
      expandedPoolRef.current.destroy();
      expandedPoolRef.current = undefined;
      changed = true;
    }

    if (changed) {
      setPoolsVersion((v) => v + 1);
    }
  }, [block, columnSpecs, expandedRowWorker]);

  useEffect(() => {
    const columnPools = columnPoolsRef.current;
    return () => {
      for (const pool of columnPools.values()) {
        pool.destroy();
      }
      columnPools.clear();
      if (expandedPoolRef.current) {
        expandedPoolRef.current.destroy();
        expandedPoolRef.current = undefined;
      }
    };
  }, [block]);

  const getRealRowKey = useCallback(
    (record: unknown): string | number | undefined => {
      let candidate: unknown;
      if (Array.isArray(record)) {
        candidate = normalized.adapter.readByName(record, effectiveRowKey);
      } else if (isPlainObject(record) && Object.hasOwn(record, effectiveRowKey)) {
        candidate = Reflect.get(record, effectiveRowKey);
      } else {
        candidate = normalized.adapter.readByName(record, effectiveRowKey);
      }
      if (typeof candidate === 'string' && candidate !== '') return candidate;
      if (typeof candidate === 'number' && Number.isFinite(candidate)) return candidate;
      return undefined;
    },
    [normalized, effectiveRowKey]
  );

  const dispatchEditAction = useCallback(
    (action: TableEditAction) => {
      if (!isDataSourceBound) {
        const result = applyTableEdit(controlDataSource, action, {rowKey: effectiveRowKey});
        if (result.changed) {
          setDataSource(result.table);
        }
      }

      let payload: Record<string, unknown>;
      switch (action.action) {
        case 'updateCell':
          payload = {
            action: 'updateCell',
            ...(action.rowKey !== undefined ? {rowKey: action.rowKey} : undefined),
            ...(action.rowIndex !== undefined ? {rowIndex: action.rowIndex} : undefined),
            column: action.column,
            value: projectScalarObject(action.value),
            prevValue: projectScalarObject(action.prevValue),
            ...(action.row !== undefined ? {row: projectScalarObject(action.row)} : undefined),
          };
          break;
        case 'updateRow':
          payload = {
            action: 'updateRow',
            ...(action.rowKey !== undefined ? {rowKey: action.rowKey} : undefined),
            ...(action.rowIndex !== undefined ? {rowIndex: action.rowIndex} : undefined),
            values: projectScalarObject(action.values) as Record<string, unknown>,
            ...(action.row !== undefined ? {row: projectScalarObject(action.row)} : undefined),
          };
          break;
        case 'addRow':
          payload = {
            action: 'addRow',
            ...(action.row !== undefined ? {row: projectScalarObject(action.row)} : undefined),
            ...(action.index !== undefined ? {index: action.index} : undefined),
            ...(action.position !== undefined ? {position: action.position} : undefined),
          };
          break;
        case 'deleteRow':
          payload = {
            action: 'deleteRow',
            ...(action.rowKey !== undefined ? {rowKey: action.rowKey} : undefined),
            ...(action.rowIndex !== undefined ? {rowIndex: action.rowIndex} : undefined),
            ...(action.row !== undefined ? {row: projectScalarObject(action.row)} : undefined),
          };
          break;
        case 'replaceAll':
          payload = {
            action: 'replaceAll',
            data: projectScalarObject(action.data),
          };
          break;
      }

      emitUiEvent(block, 'onEdit', action.action, payload);
    },
    [block, controlDataSource, effectiveRowKey, isDataSourceBound, setDataSource]
  );

  const renderWorkerCell = useCallback(
    (spec: TableColumnSpec, value: unknown, row: unknown, resolvedRowKey: React.Key, rowIndex: number) => {
      void poolsVersion;
      const pool = columnPoolsRef.current.get(spec.blockKey);
      return (
        <TableWorkerCell
          pool={pool}
          cellKey={String(resolvedRowKey)}
          realRowKey={getRealRowKey(row)}
          onEditAction={dispatchEditAction}
          payload={{
            value,
            row,
            column: spec.column,
            columnId: spec.id,
            rowKey: resolvedRowKey,
            rowIndex,
          }}
        />
      );
    },
    [poolsVersion, getRealRowKey, dispatchEditAction]
  );

  const effectiveMode: TableColumnMode = (columnMode as TableColumnMode | undefined) ?? 'after';

  const handleCommitCell = useCallback(
    (column: string, nextValue: unknown, prevValue: unknown, row: unknown, _rKey: React.Key, rowIndex: number) => {
      const realKey = getRealRowKey(row);
      dispatchEditAction({
        action: 'updateCell',
        rowKey: realKey,
        rowIndex,
        column,
        value: nextValue,
        prevValue,
        row,
      });
    },
    [dispatchEditAction, getRealRowKey]
  );

  const handleAddRow = useCallback(() => {
    const initialRow = isPlainObject(newRowDefaults) ? {...newRowDefaults} : {};
    dispatchEditAction({action: 'addRow', row: initialRow});
  }, [dispatchEditAction, newRowDefaults]);

  const rowEditContextValue = useMemo<TableRowEditContextValue | undefined>(() => {
    if (effectiveEditMode !== 'row' && !effectiveAllowDelete) return undefined;
    return {
      editingRowKey,
      draftValues,
      errors: rowErrors,
      setDraftValue: (column, value) => {
        setDraftValues((prev) => ({...prev, [column]: value}));
        setRowErrors((prev) => {
          if (!prev[column]) return prev;
          const next = {...prev};
          delete next[column];
          return next;
        });
      },
      startEdit: (rKey, record) => {
        const obj = normalized.toRowObject(record);
        setEditingRowKey(rKey);
        setDraftValues(isPlainObject(obj) ? {...obj} : {});
        setRowErrors({});
      },
      saveEdit: () => {
        if (editingRowKey === undefined) return;
        const rowIndex = normalized.rows.findIndex((r) => rowKeyFn(r) === editingRowKey);
        if (rowIndex < 0) {
          setEditingRowKey(undefined);
          setDraftValues({});
          setRowErrors({});
          return;
        }
        const targetRecord = normalized.rows[rowIndex];
        const nextErrors: Record<string, boolean> = {};
        for (const spec of columnSpecs) {
          const canEditSpec =
            spec.column !== '' &&
            (spec.editable === true || (spec.editable === undefined && spec.column !== effectiveRowKey));
          if (canEditSpec && spec.editOptions?.required && isEditValueEmpty(draftValues[spec.column])) {
            nextErrors[spec.column] = true;
          }
        }
        if (Object.keys(nextErrors).length > 0) {
          setRowErrors(nextErrors);
          return;
        }

        const changedValues: Record<string, unknown> = {};
        for (const [colName, nextVal] of Object.entries(draftValues)) {
          const prevVal = normalized.adapter.readByName(targetRecord, colName);
          if (!Object.is(prevVal, nextVal)) {
            changedValues[colName] = nextVal;
          }
        }
        setEditingRowKey(undefined);
        setDraftValues({});
        setRowErrors({});
        if (Object.keys(changedValues).length > 0) {
          dispatchEditAction({
            action: 'updateRow',
            rowKey: getRealRowKey(targetRecord),
            rowIndex,
            values: changedValues,
            row: tableRowAsObject ? normalized.toRowObject(targetRecord) : targetRecord,
          });
        }
      },
      cancelEdit: () => {
        setEditingRowKey(undefined);
        setDraftValues({});
        setRowErrors({});
      },
      deleteRow: (record, _rKey, rowIndex) => {
        dispatchEditAction({
          action: 'deleteRow',
          rowKey: getRealRowKey(record),
          rowIndex,
          row: tableRowAsObject ? normalized.toRowObject(record) : record,
        });
      },
    };
  }, [
    effectiveEditMode,
    effectiveAllowDelete,
    editingRowKey,
    draftValues,
    rowErrors,
    normalized,
    rowKeyFn,
    columnSpecs,
    effectiveRowKey,
    dispatchEditAction,
    getRealRowKey,
    tableRowAsObject,
  ]);

  const renderEditableCell = useMemo(() => {
    if (effectiveEditMode === 'none') return undefined;
    return (ctx: EditableCellContext) => (
      <TableEditCell
        mode={effectiveEditMode}
        displayNode={ctx.displayNode}
        value={ctx.value}
        row={ctx.row}
        rowKey={ctx.rowKey}
        rowIndex={ctx.rowIndex}
        column={ctx.column}
        editType={ctx.editType}
        renderType={ctx.renderType}
        editOptions={ctx.editOptions}
        colDesc={ctx.colDesc}
        onCommitCell={handleCommitCell}
      />
    );
  }, [effectiveEditMode, handleCommitCell]);

  const renderActionCell = useMemo(() => {
    if (effectiveEditMode !== 'row' && !effectiveAllowDelete) return undefined;
    return (record: unknown, rKey: React.Key, rowIndex: number) => (
      <TableRowActions
        editMode={effectiveEditMode}
        allowDelete={effectiveAllowDelete}
        row={record}
        rowKey={rKey}
        rowIndex={rowIndex}
      />
    );
  }, [effectiveEditMode, effectiveAllowDelete]);

  const assembledColumns = useMemo(() => {
    if (columnSpecs.length === 0 && effectiveMode === 'replace' && Array.isArray(nativeProps?.columns)) {
      return nativeProps.columns as TableProps<unknown>['columns'];
    }
    return composeTableColumns({
      normalized,
      columnSpecs,
      columnMode: effectiveMode,
      visibleColumns,
      tableBlock: block,
      tableRowAsObject,
      resolveRowKey: rowKeyFn,
      renderWorkerCell,
      editMode: effectiveEditMode,
      effectiveRowKey,
      allowDelete: effectiveAllowDelete,
      renderEditableCell,
      renderActionCell,
    });
  }, [
    normalized,
    columnSpecs,
    effectiveMode,
    visibleColumns,
    block,
    tableRowAsObject,
    rowKeyFn,
    renderWorkerCell,
    effectiveEditMode,
    effectiveRowKey,
    effectiveAllowDelete,
    renderEditableCell,
    renderActionCell,
    nativeProps?.columns,
  ]);

  let resolvedPagination: TableProps<unknown>['pagination'];
  if (pagination === false) {
    resolvedPagination = false;
  } else if (
    isPlainObject(pagination) ||
    controlPage !== undefined ||
    controlPageSize !== undefined ||
    total !== undefined ||
    nativeProps?.pagination !== undefined
  ) {
    if (
      nativeProps?.pagination === false &&
      pagination === undefined &&
      controlPage === undefined &&
      controlPageSize === undefined &&
      total === undefined
    ) {
      resolvedPagination = false;
    } else {
      const nativePag = isPlainObject(nativeProps?.pagination) ? nativeProps.pagination : undefined;
      const customPag = isPlainObject(pagination) ? pagination : undefined;
      resolvedPagination = {
        ...nativePag,
        ...customPag,
        ...(controlPage !== undefined ? {current: controlPage} : undefined),
        ...(controlPageSize !== undefined ? {pageSize: controlPageSize} : undefined),
        ...(total !== undefined ? {total} : undefined),
      } as TableProps<unknown>['pagination'];
    }
  }

  let resolvedRowSelection: TableProps<unknown>['rowSelection'];
  const hasSelection =
    selectionType === 'checkbox' ||
    selectionType === 'radio' ||
    rowSelection !== undefined ||
    controlSelectedRowKeys !== undefined ||
    nativeProps?.rowSelection !== undefined;
  if (hasSelection && selectionType !== 'none') {
    const nativeSel = isPlainObject(nativeProps?.rowSelection)
      ? (nativeProps.rowSelection as TableProps<unknown>['rowSelection'])
      : undefined;
    const customSel = rowSelection as TableProps<unknown>['rowSelection'];
    const baseSel = {...nativeSel, ...customSel};
    const nextType = selectionType === 'checkbox' || selectionType === 'radio' ? selectionType : baseSel.type;
    resolvedRowSelection = {
      ...baseSel,
      ...(nextType !== undefined ? {type: nextType} : undefined),
      ...(controlSelectedRowKeys !== undefined ? {selectedRowKeys: controlSelectedRowKeys as React.Key[]} : undefined),
      onChange: (nextKeys, nextRows, info) => {
        const outRows = tableRowAsObject ? nextRows.map((r) => normalized.toRowObject(r)) : nextRows;
        const projectedRows = projectScalarObject(outRows);
        setSelectedRowKeys(nextKeys as unknown[]);
        block.updateValue('selectedRows', projectedRows);
        nativeSel?.onChange?.(nextKeys, nextRows, info);
        if (customSel?.onChange && customSel.onChange !== nativeSel?.onChange) {
          customSel.onChange(nextKeys, nextRows, info);
        }
        if (events.onSelectChange) {
          emitUiEvent(block, 'onSelectChange', 'selectChange', {
            selectedRowKeys: projectScalarObject(nextKeys),
            selectedRows: projectedRows,
            type: info?.type,
          });
        }
      },
    };
  }

  let resolvedExpandable: TableProps<unknown>['expandable'];
  const hasExpandedWorker = isWorkerSourceSet(expandedRowWorker);
  const hasExpandable =
    expandable !== undefined ||
    hasExpandedWorker ||
    controlExpandedRowKeys !== undefined ||
    nativeProps?.expandable !== undefined;
  if (hasExpandable) {
    const nativeExp = isPlainObject(nativeProps?.expandable)
      ? (nativeProps.expandable as TableProps<unknown>['expandable'])
      : undefined;
    const customExp = expandable as TableProps<unknown>['expandable'];
    const baseExp = {...nativeExp, ...customExp};
    resolvedExpandable = {
      ...baseExp,
      ...(controlExpandedRowKeys !== undefined ? {expandedRowKeys: controlExpandedRowKeys as React.Key[]} : undefined),
      ...(hasExpandedWorker
        ? {
            expandedRowRender: (record, index, _indent, expanded) => {
              void poolsVersion;
              const key = rowKeyFn(record);
              return (
                <TableWorkerCell
                  pool={expandedPoolRef.current}
                  cellKey={String(key)}
                  realRowKey={getRealRowKey(record)}
                  onEditAction={dispatchEditAction}
                  payload={{
                    row: tableRowAsObject ? normalized.toRowObject(record) : record,
                    rowKey: key,
                    rowIndex: index,
                    expanded,
                  }}
                />
              );
            },
          }
        : undefined),
      onExpandedRowsChange: (keys) => {
        setExpandedRowKeys(keys as unknown[]);
        block.updateValue('expandedRowKeysOutput', projectScalarObject(keys));
        nativeExp?.onExpandedRowsChange?.(keys);
        if (customExp?.onExpandedRowsChange && customExp.onExpandedRowsChange !== nativeExp?.onExpandedRowsChange) {
          customExp.onExpandedRowsChange(keys);
        }
      },
      ...(events.onExpand || nativeExp?.onExpand || customExp?.onExpand
        ? {
            onExpand: (expanded, record) => {
              nativeExp?.onExpand?.(expanded, record);
              if (customExp?.onExpand && customExp.onExpand !== nativeExp?.onExpand) {
                customExp.onExpand(expanded, record);
              }
              if (events.onExpand) {
                emitUiEvent(block, 'onExpand', 'expand', {
                  expanded,
                  row: projectScalarObject(tableRowAsObject ? normalized.toRowObject(record) : record),
                  rowKey: rowKeyFn(record),
                });
              }
            },
          }
        : undefined),
    };
  }

  const handleTableChange: NonNullable<TableProps<unknown>['onChange']> = (nextPag, filters, sorter, extra) => {
    const sanitizedSorter = projectSorter(sorter);
    const sanitizedFilters = projectScalarObject(filters);
    if (typeof nextPag?.current === 'number') {
      setPage(nextPag.current);
    }
    if (typeof nextPag?.pageSize === 'number') {
      setPageSize(nextPag.pageSize);
      block.updateValue('pageSizeOutput', nextPag.pageSize);
    }
    block.updateValue('sorterOutput', sanitizedSorter);
    block.updateValue('filtersOutput', sanitizedFilters);

    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextPag, filters, sorter, extra);
    }

    if (events.onChange) {
      emitUiEvent(block, 'onChange', 'change', {
        action: extra?.action,
        pagination: nextPag
          ? {
              current: nextPag.current,
              pageSize: nextPag.pageSize,
              total: nextPag.total,
            }
          : undefined,
        filters: sanitizedFilters,
        sorter: sanitizedSorter,
        currentDataCount: extra?.currentDataSource?.length ?? 0,
      });
    }
  };

  const nativeOnRow = typeof nativeProps?.onRow === 'function' ? nativeProps.onRow : undefined;
  const handleOnRow: TableProps<unknown>['onRow'] =
    nativeOnRow || events.onRowClick || events.onRowDoubleClick
      ? (record, index) => {
          const baseRowProps = nativeOnRow ? nativeOnRow(record, index) : undefined;
          const rowIdx = index ?? -1;
          return {
            ...baseRowProps,
            ...(events.onRowClick
              ? {
                  onClick: composeCallbacks(baseRowProps?.onClick, (event: React.MouseEvent<HTMLElement>) => {
                    emitUiEvent(block, 'onRowClick', 'rowClick', {
                      row: projectScalarObject(tableRowAsObject ? normalized.toRowObject(record) : record),
                      rowKey: rowKeyFn(record),
                      rowIndex: rowIdx,
                      event: snapshotEvent(event),
                    });
                  }),
                }
              : undefined),
            ...(events.onRowDoubleClick
              ? {
                  onDoubleClick: composeCallbacks(
                    baseRowProps?.onDoubleClick,
                    (event: React.MouseEvent<HTMLElement>) => {
                      emitUiEvent(block, 'onRowDoubleClick', 'rowDoubleClick', {
                        row: projectScalarObject(tableRowAsObject ? normalized.toRowObject(record) : record),
                        rowKey: rowKeyFn(record),
                        rowIndex: rowIdx,
                        event: snapshotEvent(event),
                      });
                    }
                  ),
                }
              : undefined),
          };
        }
      : undefined;

  const resolvedRowKey =
    rowKey === undefined && typeof nativeProps?.rowKey === 'function' ? nativeProps.rowKey : rowKeyFn;

  const resolvedLocale =
    emptyText !== undefined
      ? {
          ...(isPlainObject(nativeProps?.locale) ? nativeProps.locale : undefined),
          emptyText: renderUiNode(emptyText),
        }
      : undefined;

  const resolvedFooter =
    footer !== undefined && effectiveAllowAdd
      ? () => (
          <>
            {renderUiNode(footer)}
            <div style={{marginTop: 8}}>
              <TableAddRowFooter onAddRow={handleAddRow} />
            </div>
          </>
        )
      : footer !== undefined
        ? () => renderUiNode(footer)
        : effectiveAllowAdd
          ? () => <TableAddRowFooter onAddRow={handleAddRow} />
          : undefined;

  const shortcuts: Record<string, unknown> = {
    dataSource: normalized.rows,
    columns: assembledColumns,
    rowKey: resolvedRowKey,
    size: size as TableProps<unknown>['size'],
    bordered,
    loading,
    showHeader,
    tableLayout: tableLayout as TableProps<unknown>['tableLayout'],
    pagination: resolvedPagination,
    scroll: scroll as TableProps<unknown>['scroll'],
    sticky: sticky as TableProps<unknown>['sticky'],
    virtual,
    rowSelection: resolvedRowSelection,
    expandable: resolvedExpandable,
    title: title !== undefined ? () => renderUiNode(title) : undefined,
    footer: resolvedFooter,
    locale: resolvedLocale,
    sortDirections: sortDirections as SortOrder[] | undefined,
    showSorterTooltip: showSorterTooltip as TableProps<unknown>['showSorterTooltip'],
    onChange: handleTableChange,
    onRow: handleOnRow,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: tableOmitKeys});
  applyUiCallbackRefs(mergedProps, callbackRefs);

  const tableEl = <Table ref={ref} {...(mergedProps as TableProps<unknown>)} />;
  return wrap(
    rowEditContextValue ? (
      <TableRowEditContext.Provider value={rowEditContextValue}>{tableEl}</TableRowEditContext.Provider>
    ) : (
      tableEl
    )
  );
}

const tableOptional: Record<string, PropDesc> = {
  visibleColumns: {name: 'visibleColumns', type: 'array'},
  rowAsObject: {name: 'rowAsObject', type: 'toggle', default: false},
  showHeader: {name: 'showHeader', type: 'toggle', default: true},
  tableLayout: {name: 'tableLayout', type: 'select', options: tableLayouts},
  pagination: {name: 'pagination', type: 'any', types: ['toggle', 'object']},
  page: {name: 'page', type: 'number', min: 1, step: 1},
  pageSize: {name: 'pageSize', type: 'number', min: 1, step: 1},
  total: {name: 'total', type: 'number', min: 0, step: 1},
  pageSizeOutput: {name: 'pageSizeOutput', type: 'number', readonly: true},
  scroll: {name: 'scroll', type: 'object'},
  sticky: {name: 'sticky', type: 'any', types: ['toggle', 'object']},
  virtual: {name: 'virtual', type: 'toggle'},
  selectionType: {name: 'selectionType', type: 'select', options: tableSelectionTypes},
  selectedRowKeys: {name: 'selectedRowKeys', type: 'array'},
  selectedRows: {name: 'selectedRows', type: 'array', readonly: true},
  rowSelection: {name: 'rowSelection', type: 'object'},
  expandedRowKeys: {name: 'expandedRowKeys', type: 'array'},
  expandedRowKeysOutput: {name: 'expandedRowKeysOutput', type: 'array', readonly: true},
  expandable: {name: 'expandable', type: 'object'},
  expandedRowWorker: {name: 'expandedRowWorker', type: 'worker'},
  title: {name: 'title', type: 'any'},
  footer: {name: 'footer', type: 'any'},
  emptyText: {name: 'emptyText', type: 'any'},
  sortDirections: {name: 'sortDirections', type: 'array'},
  showSorterTooltip: {name: 'showSorterTooltip', type: 'any', types: ['toggle', 'object']},
  sorterOutput: {name: 'sorterOutput', type: 'any', readonly: true},
  filtersOutput: {name: 'filtersOutput', type: 'object', readonly: true},
  editMode: {name: 'editMode', type: 'select', options: tableEditModes, default: 'none'},
  allowAdd: {name: 'allowAdd', type: 'toggle', default: false},
  allowDelete: {name: 'allowDelete', type: 'toggle', default: false},
  newRowDefaults: {name: 'newRowDefaults', type: 'object'},
  onEdit: {name: 'onEdit', type: 'event', readonly: true},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onRowClick: {name: 'onRowClick', type: 'event', readonly: true},
  onRowDoubleClick: {name: 'onRowDoubleClick', type: 'event', readonly: true},
  onSelectChange: {name: 'onSelectChange', type: 'event', readonly: true},
  onExpand: {name: 'onExpand', type: 'event', readonly: true},
  callbackRefs: {name: 'callbackRefs', type: 'object'},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'table',
    icon: 'antd:table',
    tags: ['react-comp'],
    childrenTags: ['ui-table-column'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'dataSource', type: 'table', pinned: true},
      {name: 'rowKey', type: 'string'},
      {name: 'columnMode', type: 'select', options: tableColumnModes, default: 'after'},
      {name: 'size', type: 'select', options: tableSizes, default: 'large'},
      {name: 'bordered', type: 'toggle'},
      {name: 'loading', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: tableOptional,
    optionalSuggestions: [
      'visibleColumns',
      'rowAsObject',
      'pagination',
      'selectionType',
      'selectedRowKeys',
      'scroll',
      'editMode',
      'allowAdd',
      'allowDelete',
      'onEdit',
      'onChange',
      'onRowClick',
    ],
    init: {'dataSource': sampleTableData, '#order': []},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiTable}}
);

const tableColumnOptional: Record<string, PropDesc> = {
  rowAsObject: {name: 'rowAsObject', type: 'toggle'},
  dataIndex: {name: 'dataIndex', type: 'any', types: ['string', 'number', 'array']},
  renderOptions: {name: 'renderOptions', type: 'object'},
  editable: {name: 'editable', type: 'toggle'},
  editType: {name: 'editType', type: 'select', options: tableEditTypes, default: 'auto'},
  editOptions: {name: 'editOptions', type: 'object'},
  align: {name: 'align', type: 'select', options: columnAligns},
  fixed: {name: 'fixed', type: 'select', options: columnFixedOptions},
  ellipsis: {name: 'ellipsis', type: 'any', types: ['toggle', 'object']},
  hidden: {name: 'hidden', type: 'toggle'},
  minWidth: {name: 'minWidth', type: 'number', min: 0},
  colSpan: {name: 'colSpan', type: 'number', min: 0, step: 1},
  responsive: {name: 'responsive', type: 'array'},
  className: {name: 'className', type: 'string'},
  sorter: {name: 'sorter', type: 'select', options: tableSorterModes},
  sortOrder: {name: 'sortOrder', type: 'select', options: columnSortOrders},
  defaultSortOrder: {name: 'defaultSortOrder', type: 'select', options: columnSortOrders},
  sortDirections: {name: 'sortDirections', type: 'array'},
  sorterMultiple: {name: 'sorterMultiple', type: 'number', step: 1},
  filters: {name: 'filters', type: 'array'},
  autoFilters: {name: 'autoFilters', type: 'toggle'},
  filterMatch: {name: 'filterMatch', type: 'select', options: tableFilterMatches, default: 'equals'},
  filterMode: {name: 'filterMode', type: 'select', options: columnFilterModes},
  filterMultiple: {name: 'filterMultiple', type: 'toggle', default: true},
  filterSearch: {name: 'filterSearch', type: 'toggle'},
  filteredValue: {name: 'filteredValue', type: 'array'},
  defaultFilteredValue: {name: 'defaultFilteredValue', type: 'array'},
  callbackRefs: {name: 'callbackRefs', type: 'object'},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'table-column',
    icon: 'antd:insert-row-right',
    tags: ['ui-table-column'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'id', type: 'string'},
      {name: 'column', type: 'string', pinned: true},
      {name: 'title', type: 'any'},
      {name: 'renderType', type: 'select', options: tableRenderTypes, default: 'auto'},
      {name: 'worker', type: 'worker'},
      {name: 'width', type: 'any', types: ['number', 'string']},
    ],
    optional: tableColumnOptional,
    optionalSuggestions: [
      'rowAsObject',
      'renderOptions',
      'editable',
      'editType',
      'editOptions',
      'align',
      'fixed',
      'ellipsis',
      'sorter',
      'filters',
      'hidden',
    ],
    init: {},
  },
  'ui'
);
