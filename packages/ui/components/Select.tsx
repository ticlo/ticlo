import React, {useMemo} from 'react';
import {Select, type RefSelectProps, type SelectProps} from 'antd';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import type {Variant} from 'antd/es/config-provider/index.js';
import type {InputStatus} from 'antd/es/_util/statusUtils.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, parseSelectOptions, selectOptionsProperty, useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues} from '../util/UiValues.ts';
import {emitUiEvent, useUiEvents} from '../util/UiEvent.ts';
import {
  UiOpenFunction,
  mergeUiProps,
  uiClassProperty,
  uiCommonAttributes,
  uiHideProperty,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiShowProperty,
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
};

const selectOmitKeys = new Set(['children', 'ref']);

function resolveSelectElement(instance: RefSelectProps | null): Element | null {
  return instance?.nativeElement ?? null;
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

const selectEvents = ['onChange', 'onSelect', 'onDeselect', 'onOpenChange'] as const;

export function UiSelect({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp<RefSelectProps>(block, {
    noChildren: true,
    resolveElement: resolveSelectElement,
  });
  const {
    options: rawOptions,
    value,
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
  } = useBlockProps(block, selectPropMap);
  const events = useUiEvents(block, selectEvents);

  const [controlValue, setValue] = useControlValue(block, 'value', value);
  const [controlOpen, setOpen] = useControlValue(block, 'open', open);
  const options = useMemo(() => parseSelectOptions(rawOptions), [rawOptions]);

  const handleChange = (nextValue: unknown, option: unknown) => {
    setValue(nextValue);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextValue, option);
    }
    if (events.onChange) {
      emitUiEvent(block, 'onChange', 'change', {
        value: nextValue,
        option: projectOption(option),
      });
    }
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
    setOpen(nextOpen);
    if (typeof nativeProps?.onOpenChange === 'function') {
      nativeProps.onOpenChange(nextOpen);
    }
    if (events.onOpenChange) {
      emitUiEvent(block, 'onOpenChange', 'openChange', {open: nextOpen});
    }
  };

  const isMultiMode = mode === 'multiple' || mode === 'tags';
  const shortcuts: Record<string, unknown> = {
    options: options as SelectProps['options'],
    value: controlValue !== undefined ? controlValue : isMultiMode ? [] : null,
    mode: mode as SelectProps['mode'],
    placeholder,
    allowClear,
    disabled,
    size: size as SizeType | undefined,
    loading,
    status: status as InputStatus | undefined,
    variant: variant as Variant | undefined,
    showSearch,
    open: Boolean(controlOpen),
    onChange: handleChange,
    onSelect: events.onSelect ? handleSelect : undefined,
    onDeselect: events.onDeselect ? handleDeselect : undefined,
    onOpenChange: handleOpenChange,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: selectOmitKeys});

  return wrap(<Select ref={ref} {...mergedProps} />);
}

const selectOptional: Record<string, PropDesc> = {
  loading: {name: 'loading', type: 'toggle'},
  status: {name: 'status', type: 'select', options: selectStatuses},
  variant: {name: 'variant', type: 'select', options: selectVariants},
  showSearch: {name: 'showSearch', type: 'toggle'},
  open: {name: 'open', type: 'toggle'},
  show: uiShowProperty,
  hide: uiHideProperty,
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onSelect: {name: 'onSelect', type: 'event', readonly: true},
  onDeselect: {name: 'onDeselect', type: 'event', readonly: true},
  onOpenChange: {name: 'onOpenChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  UiOpenFunction,
  {
    name: 'select',
    icon: '13^:sel',
    mode: 'onCall',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: [
      selectOptionsProperty,
      {name: 'value', type: 'any', pinned: true},
      {name: 'mode', type: 'select', options: selectModes},
      {name: 'placeholder', type: 'string'},
      {name: 'allowClear', type: 'toggle'},
      {name: 'disabled', type: 'toggle'},
      {name: 'size', type: 'select', options: selectSizes},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: selectOptional,
    optionalSuggestions: ['onChange', 'showSearch', 'status', 'loading'],
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiSelect}}
);
