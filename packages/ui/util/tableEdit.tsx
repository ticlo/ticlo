import React, {createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import {Button, ColorPicker, Input, InputNumber, Select, Space, Switch} from 'antd';
import type {AggregationColor} from 'antd/es/color-picker/color.js';
import type {ColorFormatType} from 'antd/es/color-picker/interface.js';
import type {PickerProps} from 'antd/es/date-picker/generatePicker/index.js';
import {DateTime} from 'luxon';
import type {PropDesc} from '@ticlo/core';
import {LuxonDatePicker, parseLuxonDate} from './luxonPicker.ts';
import type {TableEditMode, TableEditType, TableRenderType} from './tableData.tsx';

export type ResolvedEditType = Exclude<TableEditType, 'auto'>;

export interface TableRowEditContextValue {
  editingRowKey: React.Key | undefined;
  draftValues: Record<string, unknown>;
  errors: Record<string, boolean>;
  setDraftValue: (column: string, value: unknown) => void;
  startEdit: (rowKey: React.Key, row: unknown) => void;
  saveEdit: () => void;
  cancelEdit: () => void;
  deleteRow: (row: unknown, rowKey: React.Key, rowIndex: number) => void;
}

export const TableRowEditContext = createContext<TableRowEditContextValue | undefined>(undefined);

export function resolveEditType(
  editType?: TableEditType,
  renderType?: TableRenderType,
  colDesc?: PropDesc,
  value?: unknown,
  editOptions?: Record<string, unknown>
): ResolvedEditType {
  if (editType && editType !== 'auto') {
    return editType;
  }

  switch (renderType) {
    case 'number':
    case 'progress':
      return 'number';
    case 'boolean':
      return 'boolean';
    case 'date':
      return 'date';
    case 'color':
      return 'color';
    case 'tag':
      if (Array.isArray(editOptions?.options)) return 'select';
      break;
  }

  switch (colDesc?.type) {
    case 'number':
      return 'number';
    case 'toggle':
      return 'boolean';
    case 'select':
      return 'select';
    case 'date':
      return 'date';
    case 'color':
      return 'color';
  }

  if (typeof value === 'number') return 'number';
  if (typeof value === 'boolean') return 'boolean';
  if (DateTime.isDateTime(value)) return 'date';
  return 'text';
}

export function isEditValueEmpty(value: unknown): boolean {
  if (value === undefined || value === null || value === '') return true;
  if (typeof value === 'number' && !Number.isFinite(value)) return true;
  return false;
}

function formatColorString(
  color: AggregationColor | null | undefined,
  format?: ColorFormatType,
  css?: string
): string | null {
  if (!color || color.cleared) return null;
  if (format === 'rgb') return color.toRgbString();
  if (format === 'hsb') return color.toHsbString();
  if (format === 'hex') return color.toHexString();
  return css ?? color.toHexString();
}

function normalizeSelectOptions(raw: unknown): Array<{label: ReactNode; value: string | number | boolean}> {
  if (!Array.isArray(raw)) return [];
  const options: Array<{label: ReactNode; value: string | number | boolean}> = [];
  for (const item of raw) {
    if (item !== null && typeof item === 'object' && !Array.isArray(item) && Object.hasOwn(item, 'value')) {
      const obj = item as {label?: ReactNode; value: string | number | boolean};
      options.push({
        label: obj.label !== undefined ? obj.label : String(obj.value),
        value: obj.value,
      });
    } else if (typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean') {
      options.push({label: String(item), value: item});
    }
  }
  return options;
}

function formatDateOutput(dt: DateTime | null, originalValue: unknown, editOptions?: Record<string, unknown>): unknown {
  if (!dt || !dt.isValid) return null;
  if (DateTime.isDateTime(originalValue) || editOptions?.outputFormat === 'luxon') {
    return dt;
  }
  if (typeof editOptions?.format === 'string' && editOptions?.outputFormat !== 'iso') {
    return dt.toFormat(editOptions.format);
  }
  return dt.toISO();
}

function toNumericValue(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

interface EditorControlProps {
  resolvedType: ResolvedEditType;
  value: unknown;
  originalValue: unknown;
  editOptions?: Record<string, unknown>;
  autoFocus?: boolean;
  defaultOpen?: boolean;
  invalid?: boolean;
  immediate?: boolean;
  onCommit: (nextValue: unknown) => boolean;
  onDraftChange?: (nextValue: unknown) => void;
  onCancel?: () => void;
  onEnterRowSave?: () => void;
}

function CellEditorControl({
  resolvedType,
  value,
  originalValue,
  editOptions,
  autoFocus,
  defaultOpen,
  invalid,
  immediate,
  onCommit,
  onDraftChange,
  onCancel,
  onEnterRowSave,
}: EditorControlProps) {
  const [textDraft, setTextDraft] = useState<string>(() => (value == null ? '' : String(value)));
  const [numDraft, setNumDraft] = useState<number | null>(() => toNumericValue(value));
  const [colorOpen, setColorOpen] = useState(Boolean(defaultOpen));
  const textDraftRef = useRef<string>(value == null ? '' : String(value));
  const numDraftRef = useRef<number | null>(toNumericValue(value));
  const cancelRef = useRef(false);
  const committedRef = useRef(false);

  useEffect(() => {
    const nextText = value == null ? '' : String(value);
    const nextNum = toNumericValue(value);
    textDraftRef.current = nextText;
    numDraftRef.current = nextNum;
    setTextDraft(nextText);
    setNumDraft(nextNum);
  }, [value]);

  const stopClick = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  const selectOptions = useMemo(
    () => (resolvedType === 'select' ? normalizeSelectOptions(editOptions?.options) : []),
    [resolvedType, editOptions?.options]
  );

  switch (resolvedType) {
    case 'boolean':
      return (
        <span
          onClick={stopClick}
          onBlur={() => {
            if (autoFocus) onCancel?.();
          }}
        >
          <Switch
            size="small"
            autoFocus={autoFocus}
            checked={Boolean(value)}
            onChange={(checked) => {
              if (onDraftChange) {
                onDraftChange(checked);
              } else {
                onCommit(checked);
              }
            }}
          />
        </span>
      );

    case 'number': {
      const min = typeof editOptions?.min === 'number' ? editOptions.min : undefined;
      const max = typeof editOptions?.max === 'number' ? editOptions.max : undefined;
      const step = typeof editOptions?.step === 'number' ? editOptions.step : undefined;
      const precision = typeof editOptions?.precision === 'number' ? editOptions.precision : undefined;
      const currentVal = onDraftChange ? toNumericValue(value) : numDraft;

      return (
        <InputNumber
          size="small"
          autoFocus={autoFocus}
          style={{width: '100%'}}
          status={invalid ? 'error' : undefined}
          min={min}
          max={max}
          step={step}
          precision={precision}
          value={currentVal}
          onClick={stopClick}
          onChange={(nextVal) => {
            const normalized = nextVal === undefined ? null : nextVal;
            if (onDraftChange) {
              onDraftChange(normalized);
            } else {
              numDraftRef.current = normalized;
              setNumDraft(normalized);
            }
          }}
          onPressEnter={(e) => {
            e.stopPropagation();
            if (onEnterRowSave) {
              onEnterRowSave();
              return;
            }
            if (onCommit(numDraftRef.current)) {
              committedRef.current = true;
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              cancelRef.current = true;
              const resetNum = toNumericValue(value);
              numDraftRef.current = resetNum;
              setNumDraft(resetNum);
              onCancel?.();
              if (!autoFocus && e.currentTarget instanceof HTMLElement) {
                e.currentTarget.blur();
              }
            }
          }}
          onBlur={() => {
            if (onDraftChange) return;
            if (cancelRef.current) {
              cancelRef.current = false;
              return;
            }
            if (committedRef.current) {
              committedRef.current = false;
              return;
            }
            onCommit(numDraftRef.current);
          }}
        />
      );
    }

    case 'select': {
      const allowClear = typeof editOptions?.allowClear === 'boolean' ? editOptions.allowClear : undefined;
      return (
        <div onClick={stopClick}>
          <Select
            size="small"
            autoFocus={autoFocus}
            defaultOpen={defaultOpen}
            style={{width: '100%', minWidth: 80}}
            status={invalid ? 'error' : undefined}
            allowClear={allowClear}
            value={value as string | number | boolean | undefined}
            options={selectOptions}
            onChange={(nextVal) => {
              const normalized = nextVal === undefined ? null : nextVal;
              if (onDraftChange) {
                onDraftChange(normalized);
              } else {
                committedRef.current = true;
                onCommit(normalized);
              }
            }}
            onOpenChange={(open) => {
              if (!open && defaultOpen && !committedRef.current) {
                onCancel?.();
              }
              if (!open) {
                committedRef.current = false;
              }
            }}
          />
        </div>
      );
    }

    case 'date': {
      const showTime = typeof editOptions?.showTime === 'boolean' ? editOptions.showTime : undefined;
      const picker =
        typeof editOptions?.picker === 'string' ? (editOptions.picker as PickerProps<DateTime>['picker']) : undefined;
      const format = typeof editOptions?.format === 'string' ? editOptions.format : undefined;
      const allowClear = typeof editOptions?.allowClear === 'boolean' ? editOptions.allowClear : true;
      const parsed = parseLuxonDate(value);

      return (
        <div onClick={stopClick}>
          <LuxonDatePicker
            size="small"
            autoFocus={autoFocus}
            defaultOpen={defaultOpen}
            style={{width: '100%'}}
            status={invalid ? 'error' : undefined}
            picker={picker}
            showTime={showTime}
            format={format}
            allowClear={allowClear}
            value={parsed}
            onChange={(dt) => {
              const singleDt = Array.isArray(dt) ? (dt[0] ?? null) : dt;
              const nextVal = formatDateOutput(singleDt, originalValue, editOptions);
              if (onDraftChange) {
                onDraftChange(nextVal);
              } else {
                committedRef.current = true;
                onCommit(nextVal);
              }
            }}
            onOpenChange={(open) => {
              if (!open && defaultOpen && !committedRef.current) {
                onCancel?.();
              }
              if (!open) {
                committedRef.current = false;
              }
            }}
          />
        </div>
      );
    }

    case 'color': {
      const format =
        editOptions?.format === 'rgb' || editOptions?.format === 'hsb' || editOptions?.format === 'hex'
          ? (editOptions.format as ColorFormatType)
          : 'hex';
      const allowClear = typeof editOptions?.allowClear === 'boolean' ? editOptions.allowClear : undefined;
      const showText = typeof editOptions?.showText === 'boolean' ? editOptions.showText : undefined;

      return (
        <div onClick={stopClick}>
          <ColorPicker
            size="small"
            open={defaultOpen ? colorOpen : undefined}
            format={format}
            allowClear={allowClear}
            showText={showText}
            value={typeof value === 'string' && value ? value : undefined}
            onChange={(color, css) => {
              if (onDraftChange) {
                onDraftChange(formatColorString(color, format, css));
              }
            }}
            onChangeComplete={(color) => {
              const nextVal = formatColorString(color, format);
              if (onDraftChange) {
                onDraftChange(nextVal);
              } else {
                committedRef.current = true;
                setColorOpen(false);
                onCommit(nextVal);
              }
            }}
            onClear={() => {
              if (onDraftChange) {
                onDraftChange(null);
              } else {
                committedRef.current = true;
                setColorOpen(false);
                onCommit(null);
              }
            }}
            onOpenChange={(open) => {
              setColorOpen(open);
              if (!open && defaultOpen && !committedRef.current) {
                onCancel?.();
              }
              if (!open) {
                committedRef.current = false;
              }
            }}
          />
        </div>
      );
    }

    case 'text':
    default: {
      const currentText = onDraftChange ? (value == null ? '' : String(value)) : textDraft;
      const placeholder = typeof editOptions?.placeholder === 'string' ? editOptions.placeholder : undefined;
      return (
        <Input
          size="small"
          autoFocus={autoFocus}
          status={invalid ? 'error' : undefined}
          placeholder={placeholder}
          value={currentText}
          onClick={stopClick}
          onChange={(e) => {
            const nextVal = e.target.value;
            if (onDraftChange) {
              onDraftChange(nextVal);
            } else {
              textDraftRef.current = nextVal;
              setTextDraft(nextVal);
            }
          }}
          onPressEnter={(e) => {
            e.stopPropagation();
            if (onEnterRowSave) {
              onEnterRowSave();
              return;
            }
            if (onCommit(textDraftRef.current)) {
              committedRef.current = true;
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              cancelRef.current = true;
              const resetText = value == null ? '' : String(value);
              textDraftRef.current = resetText;
              setTextDraft(resetText);
              onCancel?.();
              if (!immediate && !autoFocus && e.currentTarget instanceof HTMLElement) {
                e.currentTarget.blur();
              }
            }
          }}
          onBlur={() => {
            if (onDraftChange) return;
            if (cancelRef.current) {
              cancelRef.current = false;
              return;
            }
            if (committedRef.current) {
              committedRef.current = false;
              return;
            }
            onCommit(textDraftRef.current);
          }}
        />
      );
    }
  }
}

export interface TableEditCellProps {
  mode: Exclude<TableEditMode, 'none'>;
  displayNode: ReactNode;
  value: unknown;
  row: unknown;
  rowKey: React.Key;
  rowIndex: number;
  column: string;
  editType?: TableEditType;
  renderType?: TableRenderType;
  editOptions?: Record<string, unknown>;
  colDesc?: PropDesc;
  onCommitCell: (
    column: string,
    nextValue: unknown,
    prevValue: unknown,
    row: unknown,
    rowKey: React.Key,
    rowIndex: number
  ) => void;
}

export const TableEditCell = React.memo(function TableEditCell({
  mode,
  displayNode,
  value,
  row,
  rowKey,
  rowIndex,
  column,
  editType,
  renderType,
  editOptions,
  colDesc,
  onCommitCell,
}: TableEditCellProps) {
  const rowCtx = useContext(TableRowEditContext);
  const [editing, setEditing] = useState(false);
  const [invalid, setInvalid] = useState(false);

  const required = Boolean(editOptions?.required);
  const resolvedType = resolveEditType(editType, renderType, colDesc, value, editOptions);

  const commit = (nextValue: unknown): boolean => {
    if (required && isEditValueEmpty(nextValue)) {
      setInvalid(true);
      return false;
    }
    setInvalid(false);
    setEditing(false);
    if (!Object.is(nextValue, value)) {
      onCommitCell(column, nextValue, value, row, rowKey, rowIndex);
    }
    return true;
  };

  if (mode === 'row') {
    if (!rowCtx || rowCtx.editingRowKey !== rowKey) {
      return <>{displayNode}</>;
    }
    const draftVal = Object.hasOwn(rowCtx.draftValues, column) ? rowCtx.draftValues[column] : value;
    const hasError = Boolean(rowCtx.errors[column]);
    return (
      <CellEditorControl
        resolvedType={resolvedType}
        value={draftVal}
        originalValue={value}
        editOptions={editOptions}
        invalid={hasError}
        onCommit={() => true}
        onDraftChange={(nextVal) => rowCtx.setDraftValue(column, nextVal)}
        onCancel={rowCtx.cancelEdit}
        onEnterRowSave={rowCtx.saveEdit}
      />
    );
  }

  if (mode === 'inline') {
    return (
      <CellEditorControl
        resolvedType={resolvedType}
        value={value}
        originalValue={value}
        editOptions={editOptions}
        invalid={invalid}
        immediate
        onCommit={commit}
      />
    );
  }

  // mode === 'cell'
  if (!editing) {
    const emptyDisplay = displayNode === '' || displayNode === undefined || displayNode === null;
    return (
      <div
        className="ticl-table-editable-cell"
        style={{minHeight: 22, cursor: 'pointer'}}
        onClick={(e) => {
          e.stopPropagation();
          setInvalid(false);
          setEditing(true);
        }}
      >
        {emptyDisplay ? '\u00a0' : displayNode}
      </div>
    );
  }

  return (
    <CellEditorControl
      resolvedType={resolvedType}
      value={value}
      originalValue={value}
      editOptions={editOptions}
      autoFocus
      defaultOpen={resolvedType === 'select' || resolvedType === 'date' || resolvedType === 'color'}
      invalid={invalid}
      onCommit={commit}
      onCancel={() => {
        setInvalid(false);
        setEditing(false);
      }}
    />
  );
});

export interface TableRowActionsProps {
  editMode: TableEditMode;
  allowDelete: boolean;
  row: unknown;
  rowKey: React.Key;
  rowIndex: number;
}

export const TableRowActions = React.memo(function TableRowActions({
  editMode,
  allowDelete,
  row,
  rowKey,
  rowIndex,
}: TableRowActionsProps) {
  const rowCtx = useContext(TableRowEditContext);
  if (!rowCtx) return null;

  const isEditing = editMode === 'row' && rowCtx.editingRowKey === rowKey;

  return (
    <Space size="small" onClick={(e) => e.stopPropagation()}>
      {isEditing ? (
        <>
          <Button
            type="link"
            size="small"
            style={{padding: 0}}
            onClick={(e) => {
              e.stopPropagation();
              rowCtx.saveEdit();
            }}
          >
            Save
          </Button>
          <Button
            type="link"
            size="small"
            style={{padding: 0}}
            onClick={(e) => {
              e.stopPropagation();
              rowCtx.cancelEdit();
            }}
          >
            Cancel
          </Button>
        </>
      ) : (
        <>
          {editMode === 'row' ? (
            <Button
              type="link"
              size="small"
              style={{padding: 0}}
              onClick={(e) => {
                e.stopPropagation();
                rowCtx.startEdit(rowKey, row);
              }}
            >
              Edit
            </Button>
          ) : null}
          {allowDelete ? (
            <Button
              type="link"
              size="small"
              danger
              style={{padding: 0}}
              onClick={(e) => {
                e.stopPropagation();
                rowCtx.deleteRow(row, rowKey, rowIndex);
              }}
            >
              Delete
            </Button>
          ) : null}
        </>
      )}
    </Space>
  );
});

export function TableAddRowFooter({onAddRow}: {onAddRow: () => void}) {
  return (
    <Button
      type="dashed"
      size="small"
      block
      onClick={(e) => {
        e.stopPropagation();
        onAddRow();
      }}
    >
      + Add Row
    </Button>
  );
}
