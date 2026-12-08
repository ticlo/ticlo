import React from 'react';
import {Button, Input, InputNumber, Popover, Select, Switch, Table} from 'antd';
import type {DockLayout} from 'rc-dock';
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  CopyOutlined,
  DeleteOutlined,
  SettingOutlined,
  TableOutlined,
} from '@ant-design/icons';
import {
  deepEqual,
  deepEqualTransport,
  encodeDisplay,
  getTruncatedArrayLength,
  isDataTruncated,
  translateEditor,
} from '@ticlo/core/editor.ts';
import type {PropDesc, TableColumnDesc, ValuePage} from '@ticlo/core';
import {deepClone} from '@ticlo/core/util/Clone.ts';
import {snapshotTransportValue} from '@ticlo/core/util/TransportValue.ts';
import {readValuePage} from '@ticlo/core/connect/ValuePage.ts';
import {ValueEditorProps} from './ValueEditorBase.ts';
import {renderValue} from '../../component/renderValue.tsx';
import {TicloLayoutContextType, type TicloLayoutContext} from '../../component/LayoutContext.ts';
import {t} from '../../component/LocalizedLabel.tsx';
import {createDockDialog, DialogContext} from '../../component/DockDialogPane.tsx';
import {TableWorkerEditor} from './TableWorkerEditor.tsx';

type RowValue = Record<string, unknown> | unknown[];
type Format = 'object' | 'matrix' | 'legacy-array';
interface Column {
  key: string | number;
  desc: PropDesc;
  fixed?: boolean;
}
interface Row {
  id: number;
  value: RowValue;
}
interface State {
  open: boolean;
  rows: Row[];
  columns: Column[];
  format: Format;
  activeCell?: string;
  newColumnName: string;
  newColumnType: 'string' | 'number' | 'toggle';
  loading: boolean;
  loadingMore: boolean;
  complete: boolean;
  total: number;
  pageSize: number;
  tableHeight: number;
  saving: boolean;
  error?: string;
}

interface TableEditorProps extends ValueEditorProps {
  dockPanel?: boolean;
}

function getTablePaths(keys?: string[], name?: string): string[] {
  return keys?.map((key) => `${key}.${name}`) ?? [];
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value != null && !Array.isArray(value) && typeof value === 'object';
}

export function isTableRow(value: unknown, rowType: PropDesc['rowType']): value is RowValue {
  if (rowType === 'array') return Array.isArray(value);
  return value != null && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

export function isMatrixTable(value: unknown): value is {columns: unknown[]; rows: unknown[]} {
  return isObject(value) && Array.isArray(value.columns) && Array.isArray(value.rows);
}

function isMatrixCandidate(value: unknown): value is Record<string, unknown> {
  return isObject(value) && ('rows' in value || 'columns' in value);
}

export function hasTableSchemaError(desc: PropDesc): boolean {
  const {rowType, columns} = desc;
  if (rowType == null) return false;
  if ((rowType !== 'array' && rowType !== 'object') || !columns?.length) return true;
  const keys = new Set<string | number>();
  for (const {key} of columns) {
    if (keys.has(key) || (rowType === 'object' ? typeof key !== 'string' : !Number.isInteger(key) || Number(key) < 0)) {
      return true;
    }
    keys.add(key);
  }
  return false;
}

export function isTableValue(value: unknown, desc: PropDesc): boolean {
  if (isMatrixTable(value)) return true;
  if (!Array.isArray(value)) return false;
  const items = getTruncatedArrayLength(value) !== undefined ? value.slice(0, -2) : value;
  return items.length > 0 && items.every((row) => isTableRow(row, desc.rowType));
}

export function canEditTable({
  locked,
  onChange,
  desc,
  conn,
  keys,
  name,
}: Pick<ValueEditorProps, 'locked' | 'onChange' | 'desc' | 'conn' | 'keys' | 'name'>): boolean {
  return (
    Boolean(onChange) &&
    !locked &&
    !desc.readonly &&
    (!conn || getTablePaths(keys, name).every((path) => conn.getEditPolicyView().canWriteField(path)))
  );
}

function scalarToTableRow(item: string | number | boolean, desc: PropDesc): RowValue {
  const columns = desc.columns ?? [];
  if (desc.rowType === 'array') {
    const length = columns.length ? Math.max(...columns.map((column) => Number(column.key))) + 1 : 1;
    const row = new Array<unknown>(length);
    for (const column of columns) {
      if (column.init !== undefined) row[Number(column.key)] = deepClone(column.init);
    }
    row[columns.length ? Number(columns[0].key) : 0] = item;
    return row;
  }
  const row: Record<string, unknown> = {};
  if (columns.length) {
    for (const column of columns) {
      if (column.init !== undefined) {
        Object.defineProperty(row, column.key, {
          value: deepClone(column.init),
          enumerable: true,
          writable: true,
          configurable: true,
        });
      }
    }
    const valueCol = columns.find((column) => column.key === 'value');
    const labelCol = columns.find((column) => column.key === 'label');
    if (valueCol && labelCol) {
      Object.defineProperty(row, 'value', {value: item, enumerable: true, writable: true, configurable: true});
      if (labelCol.init === undefined) {
        Object.defineProperty(row, 'label', {
          value: String(item),
          enumerable: true,
          writable: true,
          configurable: true,
        });
      }
    } else {
      Object.defineProperty(row, columns[0].key, {value: item, enumerable: true, writable: true, configurable: true});
    }
  } else {
    row.value = item;
  }
  return row;
}

export function convertTableRowItem(item: unknown, desc: PropDesc): RowValue | undefined {
  if (isTableRow(item, desc.rowType)) return deepClone(item);
  if (typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean') {
    return scalarToTableRow(item, desc);
  }
  return undefined;
}

export function convertValueToTable(value: unknown, desc: PropDesc): {value: RowValue[]} | undefined {
  if (hasTableSchemaError(desc) || value === undefined || isMatrixTable(value)) return undefined;
  if (value === null) return {value: []};
  if (typeof value === 'string') {
    const items = value
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    return {value: items.map((item) => scalarToTableRow(item, desc))};
  }
  if (Array.isArray(value)) {
    if (value.every((row) => isTableRow(row, desc.rowType))) return undefined;
    const rows: RowValue[] = [];
    for (const item of value) {
      const row = convertTableRowItem(item, desc);
      if (!row) return undefined;
      rows.push(row);
    }
    return {value: rows};
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return {value: [scalarToTableRow(value, desc)]};
  }
  if (desc.rowType !== 'array' && isTableRow(value, 'object') && !('rows' in value) && !('columns' in value)) {
    return {value: [deepClone(value)]};
  }
  return undefined;
}

export class TableEditor extends React.PureComponent<TableEditorProps, State> {
  static contextType = TicloLayoutContextType;
  declare context: TicloLayoutContext;

  static openFloatPanel(layout: DockLayout, props: ValueEditorProps) {
    const paths = props.keys?.map((key) => `${key}.${props.name}`) ?? [];
    const id = paths.length ? `${props.inline ? 'inline-' : ''}table-${[...paths].sort().join('..')}` : undefined;
    createDockDialog(
      layout,
      `${translateEditor(props.locked || !props.onChange ? 'View table' : 'Edit table')} ${props.name}`,
      <TableEditor {...props} dockPanel />,
      id,
      {preferredWidth: 1000, preferredHeight: 650}
    );
  }

  state: State = {
    open: false,
    rows: [],
    columns: [],
    format: 'object',
    newColumnName: '',
    newColumnType: 'string',
    loading: Boolean(this.props.dockPanel),
    loadingMore: false,
    complete: false,
    total: 0,
    pageSize: 1000,
    tableHeight: 1,
    saving: false,
  };
  private nextId = 0;
  private requestId = 0;
  private source: {value: unknown; paths: string; desc: PropDesc};
  private loadedValue: unknown;
  private loadedValues: unknown[];
  private originalRows: unknown[] = [];
  private pageOffset = 0;
  private pageSelect?: string[];
  private localRows: unknown;
  private loadingPage = false;
  private table = React.createRef<React.ComponentRef<typeof Table>>();
  private tableContainer = React.createRef<HTMLDivElement>();
  private resizeObserver?: ResizeObserver;

  componentDidMount() {
    if (this.props.dockPanel) {
      this.resizeObserver = new ResizeObserver(this.resizeTable);
      this.resizeObserver.observe(this.tableContainer.current);
      const header = this.table.current?.nativeElement.querySelector('.ant-table-header');
      if (header) this.resizeObserver.observe(header);
      this.resizeTable();
      void this.load();
    }
  }

  componentDidUpdate(_props: TableEditorProps, previous: State) {
    if (previous.columns !== this.state.columns) this.resizeTable();
    if (
      !this.state.loading &&
      !this.state.complete &&
      (previous.rows !== this.state.rows || previous.tableHeight !== this.state.tableHeight)
    ) {
      const holder = this.table.current?.nativeElement.querySelector('.ant-table-tbody-virtual-holder');
      if (holder && holder.scrollHeight <= holder.clientHeight) void this.loadMore();
    }
  }

  private resizeTable = () => {
    const container = this.tableContainer.current;
    const header = this.table.current?.nativeElement.querySelector<HTMLElement>('.ant-table-header');
    if (!container) return;
    const tableHeight = Math.max(1, container.clientHeight - (header?.offsetHeight ?? 0));
    if (tableHeight !== this.state.tableHeight) this.setState({tableHeight});
  };

  componentWillUnmount() {
    ++this.requestId;
    this.resizeObserver?.disconnect();
  }

  private paths() {
    return getTablePaths(this.props.keys, this.props.name);
  }

  private changedSource() {
    return (
      this.source &&
      (this.source.paths !== this.paths().join('\n') ||
        (this.state.complete && !deepEqualTransport(this.source.value, this.props.value)) ||
        !deepEqual(this.source.desc, this.props.desc))
    );
  }

  private editable() {
    return canEditTable(this.props);
  }

  private openTable = () => this.context.editTable?.({...this.props, locked: !this.editable()});

  popup = () => {
    const {desc, value, inline, onEditValue} = this.props;
    if (inline) {
      if (this.editable()) onEditValue?.(desc, 'object');
      return;
    }
    this.context.editProperty(this.paths(), desc, value, 'object', !this.editable());
  };

  private schemaError() {
    return hasTableSchemaError(this.props.desc);
  }

  load = async () => {
    const requestId = ++this.requestId;
    const {value, desc, conn} = this.props;
    const paths = this.paths();
    this.source = {value, desc, paths: paths.join('\n')};
    this.loadingPage = false;
    this.pageOffset = 0;
    this.originalRows = [];
    this.setState({
      open: true,
      loading: true,
      loadingMore: false,
      complete: false,
      total: 0,
      rows: [],
      columns: [],
      activeCell: undefined as string | undefined,
      newColumnName: '',
      error: undefined,
    });
    try {
      if (this.schemaError()) throw new Error(translateEditor('Invalid table columns'));
      let matrix = isMatrixCandidate(value);
      const previewRows = matrix ? value.rows : value;
      const length =
        getTruncatedArrayLength(previewRows) ?? (Array.isArray(previewRows) ? previewRows.length : undefined);
      let page: ValuePage;
      let data: unknown;
      let rawServerValue: unknown;
      let hasRawServerValue = false;
      if (conn && paths.length) {
        if (!matrix && value !== undefined && !Array.isArray(value)) {
          const {value: raw} = await conn.getValue(paths[0]);
          if (raw === undefined) {
            page = {items: [], offset: 0, total: 0};
            data = [];
          } else if (isMatrixCandidate(raw)) {
            matrix = true;
            const rawRows = Array.isArray(raw.rows) ? raw.rows : [];
            page = {items: rawRows, offset: 0, total: rawRows.length};
            data = raw;
          } else if (Array.isArray(raw)) {
            page = {items: raw, offset: 0, total: raw.length};
            data = raw;
          } else {
            const converted = convertValueToTable(raw, desc);
            if (!converted) throw new Error(translateEditor('Invalid table rows'));
            data = converted.value;
            page = {items: converted.value, offset: 0, total: converted.value.length};
            rawServerValue = raw;
            hasRawServerValue = true;
          }
        } else {
          try {
            if (length !== undefined && length < 1000) {
              const {value: items} = await conn.getValue(paths[0], matrix ? {select: ['rows']} : undefined);
              if (!matrix && items !== undefined && !Array.isArray(items)) {
                if (isMatrixCandidate(items)) {
                  matrix = true;
                  const rawRows = Array.isArray(items.rows) ? items.rows : [];
                  page = {items: rawRows, offset: 0, total: rawRows.length};
                } else {
                  const converted = convertValueToTable(items, desc);
                  if (!converted) throw 'value is not an array';
                  page = {items: converted.value, offset: 0, total: converted.value.length};
                  rawServerValue = items;
                  hasRawServerValue = true;
                }
              } else {
                const arr = items ?? [];
                if (!Array.isArray(arr)) throw 'value is not an array';
                page = {items: arr, offset: 0, total: arr.length};
              }
            } else {
              page = await conn.getValuePage(paths[0], {
                select: matrix ? ['rows'] : undefined,
                offset: 0,
                limit: this.state.pageSize,
              });
            }
          } catch (error) {
            if (matrix || error !== 'value is not an array') throw error;
            try {
              matrix = true;
              page = await conn.getValuePage(paths[0], {select: ['rows'], offset: 0, limit: this.state.pageSize});
            } catch (matrixError) {
              matrix = false;
              const {value: raw} = await conn.getValue(paths[0]);
              if (raw === undefined) {
                page = {items: [], offset: 0, total: 0};
              } else {
                const converted = convertValueToTable(raw, desc);
                if (!converted) throw matrixError;
                page = {items: converted.value, offset: 0, total: converted.value.length};
                rawServerValue = raw;
                hasRawServerValue = true;
              }
            }
          }
          data = matrix
            ? {columns: (await conn.getValue(paths[0], {select: ['columns']})).value, rows: page.items}
            : page.items;
        }
      } else if (!matrix && value !== undefined && !Array.isArray(value)) {
        const converted = convertValueToTable(value, desc);
        if (!converted) throw new Error(translateEditor('Invalid table rows'));
        this.localRows = converted.value;
        const result = readValuePage(this.localRows, {
          offset: 0,
          limit: Math.max(1, converted.value.length),
        });
        if (typeof result === 'string') throw result;
        page = result;
        data = page.items;
        rawServerValue = value;
        hasRawServerValue = true;
      } else {
        this.localRows = matrix ? value.rows : value;
        const result = readValuePage(this.localRows, {
          offset: 0,
          limit: length < 1000 ? Math.max(1, length) : this.state.pageSize,
        });
        if (typeof result === 'string') throw result;
        page = result;
        data = matrix ? {...(value as object), rows: page.items} : page.items;
      }
      if (requestId !== this.requestId) return;
      let format: Format;
      let rows: RowValue[];
      let columns: Column[];
      let rawItems: unknown[] = [];
      if (isObject(data)) {
        if (
          !Array.isArray(data.rows) ||
          !Array.isArray(data.columns) ||
          isDataTruncated(data.rows) ||
          data.rows.some((row: unknown) => !Array.isArray(row))
        ) {
          throw new Error(translateEditor('Invalid table rows'));
        }
        const names = new Set<string>();
        for (const column of data.columns) {
          if (!isObject(column) || typeof column.name !== 'string' || !column.name || names.has(column.name)) {
            throw new Error(translateEditor('Invalid table columns'));
          }
          names.add(column.name);
        }
        format = 'matrix';
        rows = data.rows;
        columns = data.columns.map((column: PropDesc, index: number) => ({key: index, desc: deepClone(column)}));
      } else {
        if (data !== undefined && (!Array.isArray(data) || isDataTruncated(data))) {
          throw new Error(translateEditor('Invalid table rows'));
        }
        format = desc.rowType === 'array' ? 'legacy-array' : 'object';
        rawItems = (data as unknown[]) ?? [];
        rows = [];
        for (const item of rawItems) {
          const row = convertTableRowItem(item, desc);
          if (!row) throw new Error(translateEditor('Invalid table rows'));
          rows.push(row);
        }
        columns = (desc.columns ?? []).map((column: TableColumnDesc) => ({
          key: column.key,
          desc: {...column, name: column.title ?? String(column.key)},
          fixed: true,
        }));
        if (format === 'object') {
          const keys = new Set(columns.map((column) => String(column.key)));
          for (const names of [page.keys ?? [], ...[rows[0], rows[rows.length - 1]].filter(Boolean).map(Object.keys)]) {
            for (const key of names) {
              if (!keys.has(key)) {
                columns.push({key, desc: {name: key, type: 'any'}});
                keys.add(key);
              }
            }
          }
        }
      }
      this.pageSelect = matrix ? ['rows'] : undefined;
      this.pageOffset = page.items.length;
      this.originalRows = snapshotTransportValue(matrix ? rows : rawItems);
      this.loadedValue = hasRawServerValue
        ? snapshotTransportValue(rawServerValue)
        : matrix
          ? {...(data as object), columns: snapshotTransportValue((data as any).columns), rows: this.originalRows}
          : this.originalRows;
      const complete = this.pageOffset >= page.total;
      if (complete) await this.completeValues(requestId);
      if (requestId !== this.requestId) return;
      this.setState({
        format,
        columns,
        rows: rows.map((row) => ({id: this.nextId++, value: matrix ? deepClone(row) : row})),
        loading: false,
        total: page.total,
        complete,
      });
    } catch (error) {
      if (requestId === this.requestId) this.setState({loading: false, error: String(error)});
    }
  };

  private async completeValues(requestId: number) {
    const loadedValue = this.loadedValue;
    const {conn} = this.props;
    const others = conn
      ? await Promise.all(
          this.paths()
            .slice(1)
            .map(async (path) => snapshotTransportValue((await conn.getValue(path)).value))
        )
      : [];
    if (requestId !== this.requestId) return;
    this.loadedValues = [loadedValue, ...others];
    this.source.value = this.props.value;
  }

  private loadMore = async () => {
    if (
      this.loadingPage ||
      this.state.loading ||
      this.pageOffset >= this.state.total ||
      this.state.error ||
      this.changedSource()
    )
      return;
    const requestId = this.requestId;
    this.loadingPage = true;
    this.setState({loadingMore: true});
    try {
      const options = {
        select: this.pageSelect,
        offset: this.pageOffset,
        limit: this.state.pageSize,
        anchor: this.originalRows.at(-1),
      };
      const {conn} = this.props;
      const page =
        conn && this.paths().length
          ? await conn.getValuePage(this.paths()[0], options)
          : readValuePage(this.localRows, options);
      if (requestId !== this.requestId) return;
      if (typeof page === 'string') throw page;
      const {format} = this.state;
      const nextRows: RowValue[] = [];
      if (format === 'matrix') {
        if (page.items.some((row) => !Array.isArray(row))) throw new Error(translateEditor('Invalid table rows'));
        for (const row of page.items as RowValue[]) nextRows.push(deepClone(row));
      } else {
        for (const item of page.items) {
          const row = convertTableRowItem(item, this.props.desc);
          if (!row) throw new Error(translateEditor('Invalid table rows'));
          nextRows.push(row);
        }
      }
      const snapshots = snapshotTransportValue(page.items) as unknown[];
      for (const row of snapshots) this.originalRows.push(row);
      this.pageOffset += page.items.length;
      const complete = this.pageOffset >= page.total;
      if (complete) await this.completeValues(requestId);
      if (requestId !== this.requestId) return;
      this.setState(({rows}) => ({
        rows: rows.concat(nextRows.map((row) => ({id: this.nextId++, value: row}))),
        total: page.total,
        complete,
        loadingMore: false,
      }));
    } catch (error) {
      if (requestId === this.requestId)
        this.setState({
          loadingMore: false,
          error:
            error === 'page_anchor_mismatch' ? translateEditor('Value changed. Reload to continue.') : String(error),
        });
    } finally {
      if (requestId === this.requestId) this.loadingPage = false;
    }
  };

  private onScroll = (event: React.UIEvent<HTMLElement>) => {
    const element = event.currentTarget;
    if (element.scrollHeight - element.scrollTop - element.clientHeight < 200) void this.loadMore();
  };

  save = async (onClose?: () => void) => {
    if (
      !this.editable() ||
      !this.state.complete ||
      this.changedSource() ||
      this.state.loading ||
      this.state.saving ||
      this.state.error
    )
      return;
    const {rows, columns, format} = this.state;
    const values = rows.map((row) => row.value);
    const nextValue = (base: unknown) =>
      format === 'matrix' ? {...(base as object), columns: columns.map((column) => column.desc), rows: values} : values;
    const {conn, onChange, name} = this.props;
    const paths = this.paths();
    this.setState({saving: true});
    try {
      if (conn && paths.length) {
        const current = await Promise.all(paths.map(async (path) => (await conn.getValue(path)).value));
        const content = (value: any) =>
          format === 'matrix' && isObject(value) ? {columns: value.columns, rows: value.rows} : value;
        if (current.some((value, index) => !deepEqualTransport(content(value), content(this.loadedValues[index])))) {
          throw new Error(translateEditor('Value changed. Reload to continue.'));
        }
        for (const [index, path] of paths.entries()) {
          const denied = conn.getEditPolicyView().check({cmd: 'set', path, value: nextValue(current[index])});
          if (denied) throw new Error(denied);
        }
        for (const [index, path] of paths.entries()) {
          const value = nextValue(current[index]);
          if (this.props.inline) await conn.setUnboundValue(path, value);
          else await conn.setValue(path, value, true);
        }
      } else {
        onChange(nextValue(this.loadedValue), name);
      }
      onClose?.();
    } catch (error) {
      this.setState({error: String(error), saving: false});
    }
  };

  private changeCell(id: number, key: string | number, value: unknown) {
    if (!this.state.complete) return;
    this.setState(({rows}) => ({
      rows: rows.map((row) => {
        if (row.id !== id) return row;
        const next = Array.isArray(row.value) ? row.value.slice() : {...row.value};
        // defineProperty also supports an object column literally named "__proto__".
        Object.defineProperty(next, key, {value, enumerable: true, writable: true, configurable: true});
        return {...row, value: next};
      }),
    }));
  }

  addRow = () => {
    if (!this.state.complete) return;
    const {format, columns} = this.state;
    const value: RowValue =
      format === 'object'
        ? {}
        : new Array(
            format === 'matrix' ? columns.length : Math.max(-1, ...columns.map((column) => Number(column.key))) + 1
          );
    for (const column of columns) {
      if (column.desc.init !== undefined || (format === 'object' && !column.fixed)) {
        Object.defineProperty(value, column.key, {
          value: column.desc.init !== undefined ? deepClone(column.desc.init) : '',
          enumerable: true,
          writable: true,
          configurable: true,
        });
      }
    }
    const row = {id: this.nextId++, value};
    this.setState(({rows}) => ({rows: [...rows, row]}));
  };

  addColumn = () => {
    if (!this.state.complete) return;
    const {format, columns, newColumnName, newColumnType} = this.state;
    const name = newColumnName.trim();
    if (
      !name ||
      format === 'legacy-array' ||
      columns.some((column) => (format === 'object' ? column.key : column.desc.name) === name)
    )
      return;
    const key = format === 'matrix' ? columns.length : name;
    const column: Column = {key, desc: {name, type: format === 'matrix' ? newColumnType : 'any'}};
    const initial = format === 'object' ? '' : newColumnType === 'number' ? 0 : newColumnType === 'toggle' ? false : '';
    this.setState(({rows}) => ({
      columns: [...columns, column],
      rows: rows.map((row) => {
        const value = Array.isArray(row.value) ? [...row.value, initial] : {...row.value};
        if (!Array.isArray(value))
          Object.defineProperty(value, key, {value: '', enumerable: true, writable: true, configurable: true});
        return {...row, value};
      }),
      newColumnName: '',
    }));
  };

  private deleteColumn(column: Column) {
    if (column.fixed || !this.state.complete) return;
    const {format, columns} = this.state;
    this.setState(({rows}) => ({
      columns: columns
        .filter((item) => item !== column)
        .map((item, index) => (format === 'matrix' ? {...item, key: index} : item)),
      rows: rows.map((row) => {
        const value = Array.isArray(row.value) ? row.value.slice() : {...row.value};
        if (Array.isArray(value)) value.splice(Number(column.key), 1);
        else delete value[column.key];
        return {...row, value};
      }),
      activeCell: undefined as string | undefined,
    }));
  }

  private scanAllColumns = () => {
    this.setState(({columns, rows}) => {
      const keys = new Set(columns.map((column) => String(column.key)));
      const next = columns.slice();
      for (const row of rows) {
        for (const key of Object.keys(row.value)) {
          if (!keys.has(key)) {
            next.push({key, desc: {name: key, type: 'any'}});
            keys.add(key);
          }
        }
      }
      return {columns: next};
    });
  };

  private rowAction(id: number, action: 'copy' | 'delete' | 'up' | 'down') {
    if (!this.state.complete) return;
    this.setState(({rows}) => {
      const next = rows.slice();
      const index = next.findIndex((row) => row.id === id);
      if (action === 'copy') next.splice(index + 1, 0, {id: this.nextId++, value: deepClone(next[index].value)});
      else if (action === 'delete') next.splice(index, 1);
      else {
        const target = index + (action === 'up' ? -1 : 1);
        if (target < 0 || target >= next.length) return null;
        [next[index], next[target]] = [next[target], next[index]];
      }
      return {rows: next};
    });
  }

  private cell(row: Row, column: Column, disabled: boolean) {
    const value = Object.hasOwn(row.value, column.key) ? Reflect.get(row.value, column.key) : undefined;
    const editable = !disabled && !column.desc.readonly;
    const active = editable && this.state.activeCell === `${row.id}:${column.key}`;
    let editor: React.ReactNode;
    if (active) {
      const type = column.desc.type === 'any' || !column.desc.type ? typeof value : column.desc.type;
      if (type === 'worker' && this.props.conn) {
        editor = (
          <TableWorkerEditor
            conn={this.props.conn}
            funcModule={this.props.funcModule}
            name={column.desc.name}
            desc={column.desc}
            funcDesc={this.props.funcDesc}
            value={value}
            onChange={(next) => this.changeCell(row.id, column.key, next)}
          />
        );
      } else if (type === 'number') {
        editor = (
          <InputNumber
            autoFocus
            size="small"
            value={typeof value === 'number' ? value : null}
            onChange={(next) => this.changeCell(row.id, column.key, next)}
            onBlur={() => this.setState({activeCell: undefined})}
          />
        );
      } else if (type === 'toggle' || type === 'boolean') {
        editor = (
          <Switch
            size="small"
            checked={Boolean(value)}
            onChange={(next) => this.changeCell(row.id, column.key, next)}
          />
        );
      } else {
        editor = (
          <Input.TextArea
            autoFocus
            size="small"
            autoSize={{minRows: 1, maxRows: 5}}
            value={value === undefined ? '' : typeof value === 'string' ? value : encodeDisplay(value)}
            onChange={(event) => this.changeCell(row.id, column.key, event.target.value)}
            onBlur={() => this.setState({activeCell: undefined})}
          />
        );
      }
    } else {
      editor = (
        <div
          className={`ticl-e-table-cell-display${editable ? ' ticl-e-table-cell-editable' : ''}`}
          onClick={editable ? () => this.setState({activeCell: `${row.id}:${column.key}`}) : undefined}
        >
          {renderValue(value)}
        </div>
      );
    }
    return <div className="ticl-e-property-value ticl-e-table-cell">{editor}</div>;
  }

  render() {
    const {value, desc, name, funcDesc} = this.props;
    const {
      open,
      rows,
      columns,
      format,
      loading,
      loadingMore,
      complete,
      total,
      pageSize,
      tableHeight,
      saving,
      error,
      newColumnName,
      newColumnType,
    } = this.state;
    const changed = open && this.changedSource();
    const disabled = !this.editable() || !complete || loading || saving || Boolean(error) || changed;
    const tableColumns = columns.map((column, index) => ({
      key: `column-${index}`,
      title: (
        <div className="ticl-e-table-column-title">
          <span>{column.desc.name}</span>
          {!column.fixed && format !== 'legacy-array' && this.editable() ? (
            <Button
              size="small"
              title={translateEditor('Delete column')}
              icon={<DeleteOutlined />}
              disabled={disabled}
              onClick={() => this.deleteColumn(column)}
            />
          ) : null}
        </div>
      ),
      width: 100,
      render: (_: unknown, row: Row) => this.cell(row, column, disabled),
    }));
    if (!this.props.dockPanel) {
      return (
        <>
          <Button size="small" icon={<TableOutlined />} onClick={this.openTable} disabled={!this.context?.editTable}>
            {t(this.editable() ? 'Edit table' : 'View table')}{' '}
            {Array.isArray(value)
              ? `(${getTruncatedArrayLength(value) ?? value.length})`
              : isObject(value) && Array.isArray(value.rows)
                ? `(${getTruncatedArrayLength(value.rows) ?? value.rows.length})`
                : value !== undefined && !isDataTruncated(value)
                  ? (() => {
                      const converted = convertValueToTable(value, desc);
                      return converted ? `(${converted.value.length})` : null;
                    })()
                  : null}
          </Button>
          {(
            this.props.inline
              ? this.props.onEditValue && this.editable()
              : this.context?.editProperty && this.props.keys?.length
          ) ? (
            <div className="ticl-e-expand-button" title="Edit" onClick={this.popup}>
              <div className="ticl-e-expand-icon-11" />
            </div>
          ) : null}
        </>
      );
    }
    return (
      <DialogContext.Consumer>
        {({onClose}) => (
          <div
            className="ticl-e-table-editor ticl-e-dock-dialog"
            data-loaded={open && !loading}
            onKeyDown={(event) => event.stopPropagation()}
            onPaste={(event) => event.stopPropagation()}
          >
            <div className="ticl-e-table-body">
              {error || changed ? (
                <div className="ticl-e-error-message">{error || t('Value changed. Reload to continue.')}</div>
              ) : null}
              <div className="ticl-e-table-toolbar">
                {this.editable() ? (
                  <Button size="small" disabled={disabled} onClick={this.addRow}>
                    {t('Add row')}
                  </Button>
                ) : null}
                {format !== 'legacy-array' && !desc.columns?.length && (this.editable() || format === 'object') ? (
                  <Popover
                    trigger="click"
                    content={
                      <div className="ticl-e-table-add-column">
                        {this.editable() ? (
                          <>
                            <Input
                              size="small"
                              placeholder={translateEditor('Column name')}
                              value={newColumnName}
                              disabled={disabled}
                              onChange={(event) => this.setState({newColumnName: event.target.value})}
                              onPressEnter={this.addColumn}
                            />
                            {format === 'matrix' ? (
                              <Select
                                size="small"
                                value={newColumnType}
                                disabled={disabled}
                                options={[
                                  {value: 'string', label: t('String')},
                                  {value: 'number', label: t('Number')},
                                  {value: 'toggle', label: t('Boolean')},
                                ]}
                                onChange={(type) => this.setState({newColumnType: type})}
                              />
                            ) : null}
                            <Button
                              size="small"
                              disabled={
                                disabled ||
                                !newColumnName.trim() ||
                                columns.some(
                                  (column) =>
                                    (format === 'object' ? column.key : column.desc.name) === newColumnName.trim()
                                )
                              }
                              onClick={this.addColumn}
                            >
                              {t('Add column')}
                            </Button>
                          </>
                        ) : null}
                        {format === 'object' && !desc.columns?.length ? (
                          <Button
                            size="small"
                            disabled={!complete || loading || Boolean(error) || changed}
                            onClick={this.scanAllColumns}
                          >
                            {t('Find all columns')}
                          </Button>
                        ) : null}
                      </div>
                    }
                  >
                    <Button size="small" disabled={loading || Boolean(error) || changed}>
                      {t(this.editable() ? 'Add column' : 'Columns')}
                    </Button>
                  </Popover>
                ) : null}
                <Button size="small" onClick={this.load} disabled={loading || saving}>
                  {t('Reload')}
                </Button>
                <Popover
                  trigger="click"
                  content={
                    <div className="ticl-e-table-add-column">
                      {t('Rows per request')}
                      <InputNumber
                        min={10}
                        precision={0}
                        value={pageSize}
                        onChange={(size) => {
                          if (size !== null) this.setState({pageSize: Math.max(10, Math.floor(size))});
                        }}
                      />
                    </div>
                  }
                >
                  <Button size="small" icon={<SettingOutlined />} title={translateEditor('Rows per request')} />
                </Popover>
                <span>
                  {this.pageOffset} / {total}
                </span>
                {loadingMore ? <span>{t('Loading more rows...')}</span> : null}
              </div>
              {/* Cells edit a draft, not independently addressable Block properties. */}
              <div className="ticl-e-table-container" ref={this.tableContainer}>
                <TicloLayoutContextType.Provider value={{}}>
                  <Table<Row>
                    ref={this.table}
                    size="small"
                    rowKey="id"
                    dataSource={rows}
                    loading={loading}
                    pagination={false}
                    virtual
                    scroll={{x: Math.max(100, columns.length * 100 + (this.editable() ? 128 : 0)), y: tableHeight}}
                    onScroll={this.onScroll}
                    columns={[
                      ...tableColumns,
                      ...(this.editable()
                        ? [
                            {
                              key: 'row-actions',
                              width: 128,
                              title: t('Actions'),
                              render: (_: unknown, row: Row, index: number) => (
                                <div className="ticl-e-table-actions">
                                  <Button
                                    size="small"
                                    title={translateEditor('Move up')}
                                    icon={<ArrowUpOutlined />}
                                    disabled={disabled || index === 0}
                                    onClick={() => this.rowAction(row.id, 'up')}
                                  />
                                  <Button
                                    size="small"
                                    title={translateEditor('Move down')}
                                    icon={<ArrowDownOutlined />}
                                    disabled={disabled || index === rows.length - 1}
                                    onClick={() => this.rowAction(row.id, 'down')}
                                  />
                                  <Button
                                    size="small"
                                    title={translateEditor('Duplicate row')}
                                    icon={<CopyOutlined />}
                                    disabled={disabled}
                                    onClick={() => this.rowAction(row.id, 'copy')}
                                  />
                                  <Button
                                    size="small"
                                    title={translateEditor('Delete row')}
                                    icon={<DeleteOutlined />}
                                    disabled={disabled}
                                    onClick={() => this.rowAction(row.id, 'delete')}
                                  />
                                </div>
                              ),
                            },
                          ]
                        : []),
                    ]}
                  />
                </TicloLayoutContextType.Provider>
              </div>
            </div>
            <div className="ticl-e-box-footer">
              <div className="ticl-e-spacer" />
              {this.editable() ? (
                <Button size="small" type="primary" disabled={disabled} onClick={() => void this.save(onClose)}>
                  {t('OK')}
                </Button>
              ) : null}
              <Button size="small" onClick={onClose}>
                {t(this.editable() ? 'Cancel' : 'Close')}
              </Button>
            </div>
          </div>
        )}
      </DialogContext.Consumer>
    );
  }
}
