import React, {useMemo} from 'react';
import {Select, type RefSelectProps, type SelectProps} from 'antd';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import type {Variant} from 'antd/es/config-provider/index.js';
import type {InputStatus} from 'antd/es/_util/statusUtils.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, parseSelectOptions, selectOptionsProperty, useBlockProps, useControlValue} from '@ticlo/react';
import {useUiFormControl} from '../util/formField.tsx';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent} from '../util/UiEvent.ts';
import {
  UiOptionalOpenFunction,
  mergeUiProps,
  uiClassProperty,
  uiLeafAttributes,
  uiHideProperty,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiNodeSlot,
  uiShowProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useOptionalControlValue, useUiOptional} from '../util/useUiOptional.ts';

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
  showSearch: {value: UiValues.optionalBoolean},
};

const selectOptionalMap = {
  loading: {value: UiValues.optionalBoolean},
  status: {value: UiValues.optionalSelect, options: selectStatuses},
  variant: {value: UiValues.optionalSelect, options: selectVariants},
  suffix: {value: UiValues.any},
  open: {value: UiValues.optionalBoolean},
  onChange: UiOptional.event,
  onSelect: UiOptional.event,
  onDeselect: UiOptional.event,
  onOpenChange: UiOptional.event,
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

export function UiSelect({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp<RefSelectProps>(block, {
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
    showSearch,
  } = useBlockProps(block, selectPropMap);
  const {optional: opt, nativeProps, enabled} = useUiOptional(block, selectOptionalMap);
  const hasOpen = enabled.has('open');

  const [controlValue, setValue, , formField] = useUiFormControl(block, 'value', value);
  const [controlOpen, setOpen] = useOptionalControlValue(block, 'open', opt.open, {enabled: hasOpen});
  const options = useMemo(() => parseSelectOptions(rawOptions), [rawOptions]);

  const handleChange = (nextValue: unknown, option: unknown) => {
    setValue(nextValue);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextValue, option);
    }
    if (opt.onChange) {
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
    if (hasOpen) setOpen(nextOpen);
    if (typeof nativeProps?.onOpenChange === 'function') {
      nativeProps.onOpenChange(nextOpen);
    }
    if (opt.onOpenChange) {
      emitUiEvent(block, 'onOpenChange', 'openChange', {open: nextOpen});
    }
  };

  const isMultiMode = mode === 'multiple' || mode === 'tags';
  const shortcuts: Record<string, unknown> = {
    id: nativeProps?.id === undefined ? formField?.id : undefined,
    options: options as SelectProps['options'],
    value: controlValue !== undefined ? controlValue : isMultiMode ? [] : null,
    mode: mode as SelectProps['mode'],
    placeholder,
    allowClear,
    disabled,
    size: size as SizeType | undefined,
    loading: opt.loading,
    status: opt.status as InputStatus | undefined,
    variant: opt.variant as Variant | undefined,
    suffix: opt.suffix !== undefined ? renderUiNode(opt.suffix) : undefined,
    showSearch,
    onChange: handleChange,
    onSelect: opt.onSelect ? handleSelect : undefined,
    onDeselect: opt.onDeselect ? handleDeselect : undefined,
    onOpenChange: hasOpen || opt.onOpenChange ? handleOpenChange : undefined,
  };
  if (hasOpen && controlOpen !== undefined) {
    shortcuts.open = Boolean(controlOpen);
  }

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: selectOmitKeys});

  return wrap(<Select ref={ref} {...mergedProps} />);
}

const selectOptional: Record<string, PropDesc> = {
  loading: {name: 'loading', type: 'toggle'},
  status: {name: 'status', type: 'select', options: selectStatuses},
  variant: {name: 'variant', type: 'select', options: selectVariants},
  suffix: uiNodeSlot('suffix'),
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
  UiOptionalOpenFunction,
  {
    name: 'select',
    icon: 'svg:square-caret-down',
    mode: 'onCall',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      selectOptionsProperty,
      {name: 'value', type: 'any', pinned: true},
      {name: 'mode', type: 'select', options: selectModes},
      {name: 'placeholder', type: 'string'},
      {name: 'allowClear', type: 'toggle'},
      {name: 'disabled', type: 'toggle'},
      {name: 'size', type: 'select', options: selectSizes},
      {name: 'showSearch', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: selectOptional,
    optionalSuggestions: ['onChange', 'status', 'loading'],
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiSelect}}
);
