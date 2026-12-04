import React from 'react';
import {Cascader} from 'antd';
import type {CascaderAutoProps, CascaderProps, CascaderRef, DefaultOptionType} from 'antd/es/cascader/index.js';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import type {InputStatus} from 'antd/es/_util/statusUtils.js';
import type {Variant} from 'antd/es/config-provider/index.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues} from '../util/UiValues.ts';
import {emitUiEvent, useUiEvents} from '../util/UiEvent.ts';
import {projectScalarObject} from '../util/luxonPicker.ts';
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

const cascaderSizes = ['small', 'medium', 'large'] as const;
const cascaderStatuses = ['error', 'warning'] as const;
const cascaderVariants = ['outlined', 'borderless', 'filled', 'underlined'] as const;
const cascaderPlacements = ['bottomLeft', 'bottomRight', 'topLeft', 'topRight'] as const;
const cascaderExpandTriggers = ['click', 'hover'] as const;
const cascaderCheckedStrategies = ['SHOW_PARENT', 'SHOW_CHILD'] as const;

const cascaderPropMap = {
  options: {value: UiValues.optionalArray},
  value: {value: UiValues.optionalArray},
  placeholder: {value: UiValues.optionalString},
  multiple: {value: UiValues.optionalBoolean},
  allowClear: {value: UiValues.optionalBoolean},
  disabled: {value: UiValues.optionalBoolean},
  size: {value: UiValues.optionalSelect, options: cascaderSizes},
  changeOnSelect: {value: UiValues.optionalBoolean},
  expandTrigger: {value: UiValues.optionalSelect, options: cascaderExpandTriggers},
  showSearch: {value: UiValues.optionalBoolean},
  showCheckedStrategy: {value: UiValues.optionalSelect, options: cascaderCheckedStrategies},
  fieldNames: {value: UiValues.optionalObject},
  status: {value: UiValues.optionalSelect, options: cascaderStatuses},
  variant: {value: UiValues.optionalSelect, options: cascaderVariants},
  placement: {value: UiValues.optionalSelect, options: cascaderPlacements},
  open: {value: UiValues.optionalBoolean},
};

const cascaderOmitKeys = new Set(['children', 'ref']);

const cascaderEvents = ['onChange', 'onOpenChange'] as const;

export function UiCascader({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp<CascaderRef>(block, {noChildren: true});
  const {
    options,
    value,
    placeholder,
    multiple,
    allowClear,
    disabled,
    size,
    changeOnSelect,
    expandTrigger,
    showSearch,
    showCheckedStrategy,
    fieldNames,
    status,
    variant,
    placement,
    open,
  } = useBlockProps(block, cascaderPropMap);
  const events = useUiEvents(block, cascaderEvents);

  const [controlValue, setValue] = useControlValue(block, 'value', value);
  const [controlOpen, setOpen] = useControlValue(block, 'open', open);

  const handleChange = (nextValue: unknown, selectedOptions: unknown) => {
    const normalized = Array.isArray(nextValue) ? nextValue : [];
    const projectedOptions = selectedOptions ? (projectScalarObject(selectedOptions) as unknown[]) : [];
    setValue(normalized);
    block.updateValue('selectedOptionsOutput', projectedOptions);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextValue, selectedOptions);
    }
    if (events.onChange) {
      emitUiEvent(block, 'onChange', 'change', {
        value: normalized,
        selectedOptions: projectedOptions,
      });
    }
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

  const shortcuts: Record<string, unknown> = {
    options: options as DefaultOptionType[] | undefined,
    value: controlValue as CascaderProps['value'],
    placeholder,
    multiple,
    allowClear,
    disabled,
    size: size as SizeType | undefined,
    changeOnSelect,
    expandTrigger: expandTrigger as CascaderProps['expandTrigger'],
    showSearch,
    showCheckedStrategy:
      showCheckedStrategy === 'SHOW_PARENT'
        ? Cascader.SHOW_PARENT
        : showCheckedStrategy === 'SHOW_CHILD'
          ? Cascader.SHOW_CHILD
          : undefined,
    fieldNames: fieldNames as CascaderProps['fieldNames'],
    status: status as InputStatus | undefined,
    variant: variant as Variant | undefined,
    placement: placement as CascaderProps['placement'],
    onChange: handleChange,
    onOpenChange: handleOpenChange,
  };
  if (controlOpen !== undefined) {
    shortcuts.open = Boolean(controlOpen);
  }

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: cascaderOmitKeys});

  return wrap(<Cascader ref={ref} {...(mergedProps as CascaderAutoProps)} />);
}

const cascaderOptional: Record<string, PropDesc> = {
  changeOnSelect: {name: 'changeOnSelect', type: 'toggle'},
  expandTrigger: {name: 'expandTrigger', type: 'select', options: cascaderExpandTriggers, default: 'click'},
  showSearch: {name: 'showSearch', type: 'toggle'},
  showCheckedStrategy: {name: 'showCheckedStrategy', type: 'select', options: cascaderCheckedStrategies},
  fieldNames: {name: 'fieldNames', type: 'object'},
  status: {name: 'status', type: 'select', options: cascaderStatuses},
  variant: {name: 'variant', type: 'select', options: cascaderVariants},
  placement: {name: 'placement', type: 'select', options: cascaderPlacements},
  open: {name: 'open', type: 'toggle'},
  show: uiShowProperty,
  hide: uiHideProperty,
  selectedOptionsOutput: {name: 'selectedOptionsOutput', type: 'array', readonly: true},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onOpenChange: {name: 'onOpenChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  UiOpenFunction,
  {
    name: 'cascader',
    icon: 'antd:apartment',
    mode: 'onCall',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'options', type: 'array'},
      {name: 'value', type: 'array', pinned: true},
      {name: 'placeholder', type: 'string'},
      {name: 'multiple', type: 'toggle'},
      {name: 'allowClear', type: 'toggle', default: true},
      {name: 'disabled', type: 'toggle'},
      {name: 'size', type: 'select', options: cascaderSizes},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: cascaderOptional,
    optionalSuggestions: ['selectedOptionsOutput', 'showSearch', 'changeOnSelect', 'onChange'],
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiCascader}}
);
