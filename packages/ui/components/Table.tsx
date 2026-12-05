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
  uiCommonConfigs,
  uiLeafAttributes,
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
import {emitUiEvent, snapshotEvent} from '../util/UiEvent.ts';
import {renderUiNode, UiValues} from '../util/UiValues.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useOptionalControlValue, useUiOptional} from '../util/useUiOptional.ts';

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

const regularTableColumnPropSet = new Set([
  'id',
  'column',
  'title',
  'renderType',
  'renderOptions',
  'worker',
  'width',
  'align',
  'ellipsis',
  'sorter',
]);

function readTableColumnSpec(colBlock: Block): TableColumnSpec {
  const opt = new Set(colBlock.getOptionalProps());
  const getOpt = (name: string) => (opt.has(name) ? colBlock.getValue(name) : undefined);

  const rawId = colBlock.getValue('id');
  const rawCol = colBlock.getValue('column');
  const rawRenderType = colBlock.getValue('renderType');
  const rawWidth = colBlock.getValue('width');
  const rawMinWidth = getOpt('minWidth');
  const rawColSpan = getOpt('colSpan');
  const rawSorterMultiple = getOpt('sorterMultiple');
  const rawProps = getOpt('props');
  const rawRenderOptions = colBlock.getValue('renderOptions');
  const rawEditOptions = getOpt('editOptions');
  const rawCallbackRefs = getOpt('callbackRefs');

  return {
    block: colBlock,
    blockKey: colBlock._blockId,
    id: typeof rawId === 'string' ? rawId : '',
    column: typeof rawCol === 'string' ? rawCol : '',
    title: colBlock.getValue('title'),
    renderType: readOptionalEnum<TableRenderType>(rawRenderType, tableRenderTypes) ?? 'auto',
    worker: colBlock.getValue('worker'),
    rowAsObject: UiValues.optionalBoolean.convert(getOpt('rowAsObject')),
    dataIndex: getOpt('dataIndex'),
    renderOptions: isPlainObject(rawRenderOptions) ? rawRenderOptions : undefined,
    editable: UiValues.optionalBoolean.convert(getOpt('editable')),
    editType: readOptionalEnum<TableEditType>(getOpt('editType'), tableEditTypes),
    editOptions: isPlainObject(rawEditOptions) ? rawEditOptions : undefined,
    width:
      typeof rawWidth === 'string' || (typeof rawWidth === 'number' && Number.isFinite(rawWidth))
        ? rawWidth
        : undefined,
    minWidth: typeof rawMinWidth === 'number' && Number.isFinite(rawMinWidth) ? rawMinWidth : undefined,
    align: readOptionalEnum(colBlock.getValue('align'), columnAligns),
    fixed: readOptionalEnum(getOpt('fixed'), columnFixedOptions),
    ellipsis: colBlock.getValue('ellipsis') as ColumnType<unknown>['ellipsis'],
    hidden: UiValues.optionalBoolean.convert(getOpt('hidden')),
    colSpan: typeof rawColSpan === 'number' && Number.isFinite(rawColSpan) ? rawColSpan : undefined,
    responsive: UiValues.optionalArray.convert(getOpt('responsive')) as ColumnType<unknown>['responsive'],
    className: UiValues.optionalString.convert(getOpt('className')),
    sorter: readOptionalEnum<TableSorterMode>(colBlock.getValue('sorter'), tableSorterModes),
    sortOrder: readOptionalEnum<SortOrder>(getOpt('sortOrder'), columnSortOrders),
    defaultSortOrder: readOptionalEnum<SortOrder>(getOpt('defaultSortOrder'), columnSortOrders),
    sortDirections: UiValues.optionalArray.convert(getOpt('sortDirections')) as SortOrder[] | undefined,
    sorterMultiple:
      typeof rawSorterMultiple === 'number' && Number.isFinite(rawSorterMultiple) ? rawSorterMultiple : undefined,
    filters: UiValues.optionalArray.convert(getOpt('filters')),
    autoFilters: UiValues.optionalBoolean.convert(getOpt('autoFilters')),
    filterMatch: readOptionalEnum<TableFilterMatch>(getOpt('filterMatch'), tableFilterMatches),
    filterMode: readOptionalEnum(getOpt('filterMode'), columnFilterModes),
    filterMultiple: UiValues.optionalBoolean.convert(getOpt('filterMultiple')),
    filterSearch: UiValues.optionalBoolean.convert(getOpt('filterSearch')),
    filteredValue: UiValues.optionalArray.convert(getOpt('filteredValue')) as ColumnType<unknown>['filteredValue'],
    defaultFilteredValue: UiValues.optionalArray.convert(
      getOpt('defaultFilteredValue')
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
              if (
                prop._name !== '#optional' &&
                !regularTableColumnPropSet.has(prop._name) &&
                !child.getOptionalProps().includes(prop._name)
              ) {
                return;
              }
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
  pagination: {value: UiValues.any},
  scroll: {value: UiValues.optionalObject},
  selectionType: {value: UiValues.optionalSelect, options: tableSelectionTypes},
};

const tableOptionalMap = {
  visibleColumns: {value: UiValues.optionalArray},
  rowAsObject: {value: UiValues.optionalBoolean},
  showHeader: {value: UiValues.optionalBoolean},
  tableLayout: {value: UiValues.optionalSelect, options: tableLayouts},
  page: {value: UiValues.optionalNumber},
  pageSize: {value: UiValues.optionalNumber},
  total: {value: UiValues.optionalNumber},
  sticky: {value: UiValues.any},
  virtual: {value: UiValues.optionalBoolean},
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
  pageSizeOutput: UiOptional.output,
  selectedRows: UiOptional.output,
  expandedRowKeysOutput: UiOptional.output,
  sorterOutput: UiOptional.output,
  filtersOutput: UiOptional.output,
  onEdit: UiOptional.event,
  onChange: UiOptional.event,
  onRowClick: UiOptional.event,
  onRowDoubleClick: UiOptional.event,
  onSelectChange: UiOptional.event,
  onExpand: UiOptional.event,
};

const tableOmitKeys = new Set(['children', 'ref']);

export function UiTable({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp<React.ComponentRef<typeof Table>>(block, {
    noChildren: true,
  });
  const {dataSource, rowKey, columnMode, size, bordered, loading, pagination, scroll, selectionType} = useBlockProps(
    block,
    tablePropMap
  );
  const {optional: opt, nativeProps, enabled} = useUiOptional(block, tableOptionalMap);
  const hasPage = enabled.has('page');
  const hasPageSize = enabled.has('pageSize');
  const hasSelectedRowKeys = enabled.has('selectedRowKeys');
  const hasExpandedRowKeys = enabled.has('expandedRowKeys');

  const columnSpecs = useTableColumns(block);
  const [controlDataSource, setDataSource, isDataSourceBound] = useControlValue(block, 'dataSource', dataSource, {
    outputName: false,
  });
  const [controlPage, setPage] = useOptionalControlValue(block, 'page', opt.page, {enabled: hasPage});
  const [controlPageSize, setPageSize] = useOptionalControlValue(block, 'pageSize', opt.pageSize, {
    enabled: hasPageSize,
    outputName: opt.pageSizeOutput ? 'pageSizeOutput' : false,
  });
  const [controlSelectedRowKeys, setSelectedRowKeys] = useOptionalControlValue(
    block,
    'selectedRowKeys',
    opt.selectedRowKeys,
    {enabled: hasSelectedRowKeys}
  );
  const [controlExpandedRowKeys, setExpandedRowKeys] = useOptionalControlValue(
    block,
    'expandedRowKeys',
    opt.expandedRowKeys,
    {
      enabled: hasExpandedRowKeys,
      outputName: opt.expandedRowKeysOutput ? 'expandedRowKeysOutput' : false,
    }
  );

  const normalized = useMemo(() => normalizeTableData(controlDataSource), [controlDataSource]);
  const tableRowAsObject = opt.rowAsObject === true;
  const effectiveRowKey = rowKey || 'key';
  const rowKeyFn = useMemo(() => createRowKeyFn(normalized, rowKey), [normalized, rowKey]);
  const effectiveEditMode: TableEditMode = (opt.editMode as TableEditMode | undefined) ?? 'none';
  const effectiveAllowAdd = opt.allowAdd === true;
  const effectiveAllowDelete = opt.allowDelete === true;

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

    if (isWorkerSourceSet(opt.expandedRowWorker)) {
      if (expandedPoolRef.current) {
        expandedPoolRef.current.setSource(opt.expandedRowWorker);
      } else {
        expandedPoolRef.current = new TableWorkerPool(block, opt.expandedRowWorker);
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
  }, [block, columnSpecs, opt.expandedRowWorker]);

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

      if (opt.onEdit) {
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
      }
    },
    [block, controlDataSource, effectiveRowKey, isDataSourceBound, opt.onEdit, setDataSource]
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
    const initialRow = isPlainObject(opt.newRowDefaults) ? {...opt.newRowDefaults} : {};
    dispatchEditAction({action: 'addRow', row: initialRow});
  }, [dispatchEditAction, opt.newRowDefaults]);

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
      visibleColumns: opt.visibleColumns,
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
    opt.visibleColumns,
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
    opt.total !== undefined ||
    nativeProps?.pagination !== undefined
  ) {
    if (
      nativeProps?.pagination === false &&
      pagination === undefined &&
      controlPage === undefined &&
      controlPageSize === undefined &&
      opt.total === undefined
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
        ...(opt.total !== undefined ? {total: opt.total} : undefined),
      } as TableProps<unknown>['pagination'];
    }
  }

  let resolvedRowSelection: TableProps<unknown>['rowSelection'];
  const hasSelection =
    selectionType === 'checkbox' ||
    selectionType === 'radio' ||
    opt.rowSelection !== undefined ||
    controlSelectedRowKeys !== undefined ||
    nativeProps?.rowSelection !== undefined;
  if (hasSelection && selectionType !== 'none') {
    const nativeSel = isPlainObject(nativeProps?.rowSelection)
      ? (nativeProps.rowSelection as TableProps<unknown>['rowSelection'])
      : undefined;
    const customSel = opt.rowSelection as TableProps<unknown>['rowSelection'];
    const baseSel = {...nativeSel, ...customSel};
    const nextType = selectionType === 'checkbox' || selectionType === 'radio' ? selectionType : baseSel.type;
    resolvedRowSelection = {
      ...baseSel,
      ...(nextType !== undefined ? {type: nextType} : undefined),
      ...(controlSelectedRowKeys !== undefined ? {selectedRowKeys: controlSelectedRowKeys as React.Key[]} : undefined),
      onChange: (nextKeys, nextRows, info) => {
        if (hasSelectedRowKeys) setSelectedRowKeys(nextKeys as unknown[]);
        const projectedRows =
          opt.selectedRows || opt.onSelectChange
            ? projectScalarObject(tableRowAsObject ? nextRows.map((r) => normalized.toRowObject(r)) : nextRows)
            : undefined;
        if (opt.selectedRows) {
          block.updateValue('selectedRows', projectedRows);
        }
        nativeSel?.onChange?.(nextKeys, nextRows, info);
        if (customSel?.onChange && customSel.onChange !== nativeSel?.onChange) {
          customSel.onChange(nextKeys, nextRows, info);
        }
        if (opt.onSelectChange) {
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
  const hasExpandedWorker = isWorkerSourceSet(opt.expandedRowWorker);
  const hasExpandable =
    opt.expandable !== undefined ||
    hasExpandedWorker ||
    controlExpandedRowKeys !== undefined ||
    nativeProps?.expandable !== undefined;
  if (hasExpandable) {
    const nativeExp = isPlainObject(nativeProps?.expandable)
      ? (nativeProps.expandable as TableProps<unknown>['expandable'])
      : undefined;
    const customExp = opt.expandable as TableProps<unknown>['expandable'];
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
        if (hasExpandedRowKeys) setExpandedRowKeys(keys as unknown[]);
        if (opt.expandedRowKeysOutput) {
          block.updateValue('expandedRowKeysOutput', projectScalarObject(keys));
        }
        nativeExp?.onExpandedRowsChange?.(keys);
        if (customExp?.onExpandedRowsChange && customExp.onExpandedRowsChange !== nativeExp?.onExpandedRowsChange) {
          customExp.onExpandedRowsChange(keys);
        }
      },
      ...(opt.onExpand || nativeExp?.onExpand || customExp?.onExpand
        ? {
            onExpand: (expanded, record) => {
              nativeExp?.onExpand?.(expanded, record);
              if (customExp?.onExpand && customExp.onExpand !== nativeExp?.onExpand) {
                customExp.onExpand(expanded, record);
              }
              if (opt.onExpand) {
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
    const sanitizedSorter = opt.sorterOutput || opt.onChange ? projectSorter(sorter) : undefined;
    const sanitizedFilters = opt.filtersOutput || opt.onChange ? projectScalarObject(filters) : undefined;
    if (hasPage && typeof nextPag?.current === 'number') {
      setPage(nextPag.current);
    }
    if (hasPageSize && typeof nextPag?.pageSize === 'number') {
      setPageSize(nextPag.pageSize);
    }
    if (opt.pageSizeOutput && typeof nextPag?.pageSize === 'number') {
      block.updateValue('pageSizeOutput', nextPag.pageSize);
    }
    if (opt.sorterOutput) {
      block.updateValue('sorterOutput', sanitizedSorter);
    }
    if (opt.filtersOutput) {
      block.updateValue('filtersOutput', sanitizedFilters);
    }

    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextPag, filters, sorter, extra);
    }

    if (opt.onChange) {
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
    nativeOnRow || opt.onRowClick || opt.onRowDoubleClick
      ? (record, index) => {
          const baseRowProps = nativeOnRow ? nativeOnRow(record, index) : undefined;
          const rowIdx = index ?? -1;
          return {
            ...baseRowProps,
            ...(opt.onRowClick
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
            ...(opt.onRowDoubleClick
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
    opt.emptyText !== undefined
      ? {
          ...(isPlainObject(nativeProps?.locale) ? nativeProps.locale : undefined),
          emptyText: renderUiNode(opt.emptyText),
        }
      : undefined;

  const resolvedFooter =
    opt.footer !== undefined && effectiveAllowAdd
      ? () => (
          <>
            {renderUiNode(opt.footer)}
            <div style={{marginTop: 8}}>
              <TableAddRowFooter onAddRow={handleAddRow} />
            </div>
          </>
        )
      : opt.footer !== undefined
        ? () => renderUiNode(opt.footer)
        : effectiveAllowAdd
          ? () => <TableAddRowFooter onAddRow={handleAddRow} />
          : undefined;

  const hasTableChangeHandler = Boolean(
    hasPage || hasPageSize || opt.pageSizeOutput || opt.sorterOutput || opt.filtersOutput || opt.onChange
  );
  const shortcuts: Record<string, unknown> = {
    dataSource: normalized.rows,
    columns: assembledColumns,
    rowKey: resolvedRowKey,
    size: size as TableProps<unknown>['size'],
    bordered,
    loading,
    showHeader: opt.showHeader,
    tableLayout: opt.tableLayout as TableProps<unknown>['tableLayout'],
    pagination: resolvedPagination,
    scroll: scroll as TableProps<unknown>['scroll'],
    sticky: opt.sticky as TableProps<unknown>['sticky'],
    virtual: opt.virtual,
    rowSelection: resolvedRowSelection,
    expandable: resolvedExpandable,
    title: opt.title !== undefined ? () => renderUiNode(opt.title) : undefined,
    footer: resolvedFooter,
    locale: resolvedLocale,
    sortDirections: opt.sortDirections as SortOrder[] | undefined,
    showSorterTooltip: opt.showSorterTooltip as TableProps<unknown>['showSorterTooltip'],
    onChange: hasTableChangeHandler ? handleTableChange : undefined,
    onRow: handleOnRow,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: tableOmitKeys});
  applyUiCallbackRefs(mergedProps, opt.callbackRefs);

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
  page: {name: 'page', type: 'number', min: 1, step: 1},
  pageSize: {name: 'pageSize', type: 'number', min: 1, step: 1},
  total: {name: 'total', type: 'number', min: 0, step: 1},
  pageSizeOutput: {name: 'pageSizeOutput', type: 'number', readonly: true},
  sticky: {name: 'sticky', type: 'any', types: ['toggle', 'object']},
  virtual: {name: 'virtual', type: 'toggle'},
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
    attributes: uiLeafAttributes,
    properties: [
      {name: 'dataSource', type: 'table', pinned: true},
      {name: 'rowKey', type: 'string'},
      {name: 'columnMode', type: 'select', options: tableColumnModes, default: 'after'},
      {name: 'size', type: 'select', options: tableSizes, default: 'large'},
      {name: 'bordered', type: 'toggle'},
      {name: 'loading', type: 'toggle'},
      {name: 'pagination', type: 'any', types: ['toggle', 'object']},
      {name: 'scroll', type: 'object'},
      {name: 'selectionType', type: 'select', options: tableSelectionTypes},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: tableOptional,
    optionalSuggestions: [
      'visibleColumns',
      'rowAsObject',
      'selectedRowKeys',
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
  editable: {name: 'editable', type: 'toggle'},
  editType: {name: 'editType', type: 'select', options: tableEditTypes, default: 'auto'},
  editOptions: {name: 'editOptions', type: 'object'},
  fixed: {name: 'fixed', type: 'select', options: columnFixedOptions},
  hidden: {name: 'hidden', type: 'toggle'},
  minWidth: {name: 'minWidth', type: 'number', min: 0},
  colSpan: {name: 'colSpan', type: 'number', min: 0, step: 1},
  responsive: {name: 'responsive', type: 'array'},
  className: {name: 'className', type: 'string'},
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
    properties: [
      {name: 'id', type: 'string'},
      {name: 'column', type: 'string', pinned: true},
      {name: 'title', type: 'any'},
      {name: 'renderType', type: 'select', options: tableRenderTypes, default: 'auto'},
      {name: 'renderOptions', type: 'object'},
      {name: 'worker', type: 'worker'},
      {name: 'width', type: 'any', types: ['number', 'string']},
      {name: 'align', type: 'select', options: columnAligns},
      {name: 'ellipsis', type: 'any', types: ['toggle', 'object']},
      {name: 'sorter', type: 'select', options: tableSorterModes},
    ],
    optional: tableColumnOptional,
    optionalSuggestions: ['rowAsObject', 'editable', 'editType', 'editOptions', 'fixed', 'filters', 'hidden'],
    init: {},
  },
  'ui'
);
