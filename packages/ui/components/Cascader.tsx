import React from 'react';
import {Cascader} from 'antd';
import type {CascaderAutoProps, CascaderProps, CascaderRef, DefaultOptionType} from 'antd/es/cascader/index.js';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import type {InputStatus} from 'antd/es/_util/statusUtils.js';
import type {Variant} from 'antd/es/config-provider/index.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps, useControlValue} from '@ticlo/react';
import {useUiFormControl} from '../util/formField.tsx';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent} from '../util/UiEvent.ts';
import {projectScalarObject} from '../util/luxonPicker.ts';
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
  showSearch: {value: UiValues.optionalBoolean},
};

const cascaderOptionalMap = {
  changeOnSelect: {value: UiValues.optionalBoolean},
  checkStrictly: {value: UiValues.optionalBoolean},
  expandTrigger: {value: UiValues.optionalSelect, options: cascaderExpandTriggers},
  showCheckedStrategy: {value: UiValues.optionalSelect, options: cascaderCheckedStrategies},
  fieldNames: {value: UiValues.optionalObject},
  status: {value: UiValues.optionalSelect, options: cascaderStatuses},
  variant: {value: UiValues.optionalSelect, options: cascaderVariants},
  placement: {value: UiValues.optionalSelect, options: cascaderPlacements},
  suffix: {value: UiValues.any},
  open: {value: UiValues.optionalBoolean},
  selectedOptionsOutput: UiOptional.output,
  onChange: UiOptional.event,
  onOpenChange: UiOptional.event,
};

const cascaderOmitKeys = new Set(['children', 'ref']);

export function UiCascader({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp<CascaderRef>(block, {noChildren: true});
  const {options, value, placeholder, multiple, allowClear, disabled, size, showSearch} = useBlockProps(
    block,
    cascaderPropMap
  );
  const {optional: opt, nativeProps, enabled} = useUiOptional(block, cascaderOptionalMap);
  const hasOpen = enabled.has('open');

  const [controlValue, setValue, , formField] = useUiFormControl(block, 'value', value);
  const [controlOpen, setOpen] = useOptionalControlValue(block, 'open', opt.open, {enabled: hasOpen});

  const handleChange = (nextValue: unknown, selectedOptions: unknown) => {
    const normalized = Array.isArray(nextValue) ? nextValue : [];
    setValue(normalized);
    const projectedOptions =
      opt.selectedOptionsOutput || opt.onChange
        ? selectedOptions
          ? (projectScalarObject(selectedOptions) as unknown[])
          : []
        : undefined;
    if (opt.selectedOptionsOutput) {
      block.updateValue('selectedOptionsOutput', projectedOptions);
    }
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextValue, selectedOptions);
    }
    if (opt.onChange) {
      emitUiEvent(block, 'onChange', 'change', {
        value: normalized,
        selectedOptions: projectedOptions,
      });
    }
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

  const shortcuts: Record<string, unknown> = {
    id: nativeProps?.id === undefined ? formField?.id : undefined,
    options: options as DefaultOptionType[] | undefined,
    value: controlValue as CascaderProps['value'],
    placeholder,
    multiple,
    allowClear,
    disabled,
    size: size as SizeType | undefined,
    changeOnSelect: opt.changeOnSelect,
    checkStrictly: opt.checkStrictly,
    expandTrigger: opt.expandTrigger as CascaderProps['expandTrigger'],
    showSearch,
    showCheckedStrategy:
      opt.showCheckedStrategy === 'SHOW_PARENT'
        ? Cascader.SHOW_PARENT
        : opt.showCheckedStrategy === 'SHOW_CHILD'
          ? Cascader.SHOW_CHILD
          : undefined,
    fieldNames: opt.fieldNames as CascaderProps['fieldNames'],
    status: opt.status as InputStatus | undefined,
    variant: opt.variant as Variant | undefined,
    placement: opt.placement as CascaderProps['placement'],
    suffix: opt.suffix !== undefined ? renderUiNode(opt.suffix) : undefined,
    onChange: handleChange,
    onOpenChange: hasOpen || opt.onOpenChange ? handleOpenChange : undefined,
  };
  if (hasOpen && controlOpen !== undefined) {
    shortcuts.open = Boolean(controlOpen);
  }

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: cascaderOmitKeys});
  if (formField && controlValue === undefined && nativeProps?.value === undefined) {
    mergedProps.value = undefined;
  }

  return wrap(<Cascader ref={ref} {...(mergedProps as CascaderAutoProps)} />);
}

const cascaderOptional: Record<string, PropDesc> = {
  changeOnSelect: {name: 'changeOnSelect', type: 'toggle'},
  checkStrictly: {name: 'checkStrictly', type: 'toggle'},
  expandTrigger: {name: 'expandTrigger', type: 'select', options: cascaderExpandTriggers, default: 'click'},
  showCheckedStrategy: {name: 'showCheckedStrategy', type: 'select', options: cascaderCheckedStrategies},
  fieldNames: {name: 'fieldNames', type: 'object'},
  status: {name: 'status', type: 'select', options: cascaderStatuses},
  variant: {name: 'variant', type: 'select', options: cascaderVariants},
  placement: {name: 'placement', type: 'select', options: cascaderPlacements},
  suffix: uiNodeSlot('suffix'),
  open: {name: 'open', type: 'toggle'},
  show: uiShowProperty,
  hide: uiHideProperty,
  selectedOptionsOutput: {name: 'selectedOptionsOutput', type: 'array', readonly: true},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onOpenChange: {name: 'onOpenChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  UiOptionalOpenFunction,
  {
    name: 'cascader',
    icon: 'antd:apartment',
    mode: 'onCall',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      {name: 'options', type: 'array'},
      {name: 'value', type: 'array', pinned: true},
      {name: 'placeholder', type: 'string'},
      {name: 'multiple', type: 'toggle'},
      {name: 'allowClear', type: 'toggle', default: true},
      {name: 'disabled', type: 'toggle'},
      {name: 'size', type: 'select', options: cascaderSizes},
      {name: 'showSearch', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: cascaderOptional,
    optionalSuggestions: ['selectedOptionsOutput', 'changeOnSelect', 'onChange'],
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiCascader}}
);
