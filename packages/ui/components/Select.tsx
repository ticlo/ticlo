import React, {useMemo} from 'react';
import {Select, type RefSelectProps, type SelectProps} from 'antd';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import type {Variant} from 'antd/es/config-provider/index.js';
import type {InputStatus} from 'antd/es/_util/statusUtils.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps} from '@ticlo/react';
import {UiValues} from '../util/UiValues.ts';
import {emitUiEvent} from '../util/UiEvent.ts';
import {
  mergeUiProps,
  uiAddonsProperty,
  uiClassProperty,
  uiCommonAttributes,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';

const selectModes = ['multiple', 'tags'] as const;
const selectSizes = ['small', 'medium', 'large'] as const;
const selectStatuses = ['error', 'warning'] as const;
const selectVariants = ['outlined', 'borderless', 'filled', 'underlined'] as const;

const selectPropMap = {
  options: {value: UiValues.any},
  value: {value: UiValues.any},
  defaultValue: {value: UiValues.any},
  mode: {value: UiValues.optionalSelect, options: selectModes},
  placeholder: {value: UiValues.optionalString},
  allowClear: {value: UiValues.optionalBoolean},
  disabled: {value: UiValues.optionalBoolean},
  size: {value: UiValues.optionalSelect, options: selectSizes},
  loading: {value: UiValues.optionalBoolean},
  status: {value: UiValues.optionalSelect, options: selectStatuses},
  variant: {value: UiValues.optionalSelect, options: selectVariants},
  showSearch: {value: UiValues.optionalBoolean},
  open: {value: UiValues.optionalBoolean},
  defaultOpen: {value: UiValues.optionalBoolean},
};

const selectOmitKeys = new Set(['children', 'ref']);

function resolveSelectElement(instance: RefSelectProps | null): Element | null {
  return instance?.nativeElement ?? null;
}

function parseSelectOptions(raw: unknown): SelectProps['options'] {
  if (typeof raw === 'string') {
    const items = raw
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    return items.length ? items.map((item) => ({value: item, label: item})) : undefined;
  }
  if (Array.isArray(raw)) {
    if (raw.some((item) => typeof item === 'string' || typeof item === 'number')) {
      return raw.map((item) =>
        typeof item === 'string' || typeof item === 'number' ? {value: item, label: String(item)} : item
      ) as SelectProps['options'];
    }
    return raw as SelectProps['options'];
  }
  return undefined;
}

/** Project option or option array into plain scalar DTO fields, stripping ReactNodes and functions. */
function projectOption(option: unknown): unknown {
  if (option == null) return undefined;
  if (Array.isArray(option)) {
    const projected = option.map(projectOption).filter((item) => item !== undefined);
    return projected;
  }
  if (typeof option !== 'object') return undefined;
  const record = option as Record<string, unknown>;
  const dto: Record<string, unknown> = {};
  if (typeof record.value === 'string' || typeof record.value === 'number' || typeof record.value === 'boolean') {
    dto.value = record.value;
  }
  if (typeof record.label === 'string' || typeof record.label === 'number') {
    dto.label = record.label;
  }
  if (typeof record.key === 'string' || typeof record.key === 'number') {
    dto.key = record.key;
  }
  if (typeof record.title === 'string') {
    dto.title = record.title;
  }
  if (typeof record.disabled === 'boolean') {
    dto.disabled = record.disabled;
  }
  return Object.keys(dto).length ? dto : undefined;
}

export function UiSelect({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp<RefSelectProps>(block, {
    noChildren: true,
    resolveElement: resolveSelectElement,
  });
  const {
    options: rawOptions,
    value,
    defaultValue,
    mode,
    placeholder,
    allowClear,
    disabled,
    size,
    loading,
    status,
    variant,
    showSearch,
    open,
    defaultOpen,
  } = useBlockProps(block, selectPropMap);

  const options = useMemo(() => parseSelectOptions(rawOptions), [rawOptions]);

  const handleChange = (nextValue: unknown, option: unknown) => {
    block.updateValue('output', nextValue);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextValue, option);
    }
    emitUiEvent(block, 'onChange', 'change', {
      value: nextValue,
      option: projectOption(option),
    });
  };

  const handleSelect = (selectedValue: unknown, option: unknown) => {
    if (typeof nativeProps?.onSelect === 'function') {
      nativeProps.onSelect(selectedValue, option);
    }
    emitUiEvent(block, 'onSelect', 'select', {
      value: selectedValue,
      option: projectOption(option),
    });
  };

  const handleDeselect = (deselectedValue: unknown, option: unknown) => {
    if (typeof nativeProps?.onDeselect === 'function') {
      nativeProps.onDeselect(deselectedValue, option);
    }
    emitUiEvent(block, 'onDeselect', 'deselect', {
      value: deselectedValue,
      option: projectOption(option),
    });
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (typeof nativeProps?.onOpenChange === 'function') {
      nativeProps.onOpenChange(nextOpen);
    }
    emitUiEvent(block, 'onOpenChange', 'openChange', {open: nextOpen});
  };

  const shortcuts: Record<string, unknown> = {
    options: options as SelectProps['options'],
    defaultValue,
    mode: mode as SelectProps['mode'],
    placeholder,
    allowClear,
    disabled,
    size: size as SizeType | undefined,
    loading,
    status: status as InputStatus | undefined,
    variant: variant as Variant | undefined,
    showSearch,
    defaultOpen,
    onChange: handleChange,
    onSelect: handleSelect,
    onDeselect: handleDeselect,
    onOpenChange: handleOpenChange,
  };
  if (value !== undefined) shortcuts.value = value;
  if (open !== undefined) shortcuts.open = open;

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: selectOmitKeys});
  if (value === undefined) delete mergedProps.value;
  if (open === undefined) delete mergedProps.open;

  return wrap(<Select ref={ref} {...mergedProps} />);
}

const selectOptional: Record<string, PropDesc> = {
  loading: {name: 'loading', type: 'toggle'},
  status: {name: 'status', type: 'select', options: selectStatuses},
  variant: {name: 'variant', type: 'select', options: selectVariants},
  showSearch: {name: 'showSearch', type: 'toggle'},
  open: {name: 'open', type: 'toggle'},
  defaultOpen: {name: 'defaultOpen', type: 'toggle'},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onSelect: {name: 'onSelect', type: 'event', readonly: true},
  onDeselect: {name: 'onDeselect', type: 'event', readonly: true},
  onOpenChange: {name: 'onOpenChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
  addons: uiAddonsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'select',
    icon: '13^:sel',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {
        name: 'options',
        type: 'any',
        types: ['string', 'table'],
        placeholder: 'Comma-separated (e.g. a, b, c)',
        rowType: 'object',
        columns: [
          {key: 'value', title: 'Value', type: 'any', types: ['string', 'number']},
          {key: 'label', title: 'Label', type: 'string'},
          {key: 'disabled', title: 'Disabled', type: 'toggle'},
        ],
      },
      {name: 'value', type: 'any'},
      {name: 'defaultValue', type: 'any'},
      {name: 'mode', type: 'select', options: selectModes},
      {name: 'placeholder', type: 'string'},
      {name: 'allowClear', type: 'toggle'},
      {name: 'disabled', type: 'toggle'},
      {name: 'size', type: 'select', options: selectSizes},
      {name: 'output', type: 'any', readonly: true, pinned: true},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: selectOptional,
    optionalSuggestions: ['onChange', 'showSearch', 'status', 'loading', 'addons'],
    init: {'@d-seal': true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiSelect}}
);
