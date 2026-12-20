import React, {useMemo} from 'react';
import {AutoComplete, type AutoCompleteProps} from 'antd';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import type {InputStatus} from 'antd/es/_util/statusUtils.js';
import type {Variant} from 'antd/es/config-provider/index.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, parseSelectOptions, selectOptionsProperty, useBlockProps, useControlValue} from '@ticlo/react';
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

const autoCompleteSizes = ['small', 'medium', 'large'] as const;
const autoCompleteStatuses = ['error', 'warning'] as const;
const autoCompleteVariants = ['outlined', 'borderless', 'filled', 'underlined'] as const;

const autoCompletePropMap = {
  options: {value: UiValues.any},
  value: {value: UiValues.optionalString},
  placeholder: {value: UiValues.optionalString},
  allowClear: {value: UiValues.optionalBoolean},
  disabled: {value: UiValues.optionalBoolean},
  size: {value: UiValues.optionalSelect, options: autoCompleteSizes},
};

const autoCompleteOptionalMap = {
  status: {value: UiValues.optionalSelect, options: autoCompleteStatuses},
  variant: {value: UiValues.optionalSelect, options: autoCompleteVariants},
  suffix: {value: UiValues.any},
  backfill: {value: UiValues.optionalBoolean},
  open: {value: UiValues.optionalBoolean},
  onChange: UiOptional.event,
  onSelect: UiOptional.event,
  onSearch: UiOptional.event,
  onOpenChange: UiOptional.event,
};

const autoCompleteOmitKeys = new Set(['children', 'ref']);

export function UiAutoComplete({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp<React.ComponentRef<typeof AutoComplete>>(block, {
    noChildren: true,
  });
  const {
    options: rawOptions,
    value,
    placeholder,
    allowClear,
    disabled,
    size,
  } = useBlockProps(block, autoCompletePropMap);
  const {optional: opt, nativeProps, enabled} = useUiOptional(block, autoCompleteOptionalMap);
  const hasOpen = enabled.has('open');

  const [controlValue, setValue, , formField] = useUiFormControl(block, 'value', value);
  const [controlOpen, setOpen] = useOptionalControlValue(block, 'open', opt.open, {enabled: hasOpen});
  const options = useMemo(() => parseSelectOptions(rawOptions), [rawOptions]);

  const handleChange = (nextValue: string) => {
    const normalized = nextValue ?? '';
    setValue(normalized);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextValue);
    }
    if (opt.onChange) {
      emitUiEvent(block, 'onChange', 'change', {value: normalized});
    }
  };

  const handleSelect = (selectedValue: string, option: unknown) => {
    if (typeof nativeProps?.onSelect === 'function') {
      nativeProps.onSelect(selectedValue, option);
    }
    emitUiEvent(block, 'onSelect', 'select', {
      value: selectedValue,
      option: projectScalarObject(option),
    });
  };

  const handleSearch = (searchText: string) => {
    const nativeSearch = nativeProps?.showSearch;
    if (nativeSearch && typeof nativeSearch === 'object' && 'onSearch' in nativeSearch) {
      const fn = (nativeSearch as {onSearch?: (text: string) => void}).onSearch;
      if (typeof fn === 'function') fn(searchText);
    }
    emitUiEvent(block, 'onSearch', 'search', {text: searchText});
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

  const nativeShowSearch = nativeProps?.showSearch;
  const shortcuts: Record<string, unknown> = {
    id: nativeProps?.id === undefined ? formField?.id : undefined,
    options: options as AutoCompleteProps['options'],
    value: controlValue ?? '',
    placeholder,
    allowClear,
    disabled,
    size: size as SizeType | undefined,
    status: opt.status as InputStatus | undefined,
    variant: opt.variant as Variant | undefined,
    suffix: opt.suffix !== undefined ? renderUiNode(opt.suffix) : undefined,
    backfill: opt.backfill,
    showSearch:
      nativeShowSearch === false
        ? false
        : opt.onSearch
          ? {
              ...(nativeShowSearch && typeof nativeShowSearch === 'object' ? (nativeShowSearch as object) : undefined),
              onSearch: handleSearch,
            }
          : nativeShowSearch,
    onChange: handleChange,
    onSelect: opt.onSelect ? handleSelect : undefined,
    onOpenChange: hasOpen || opt.onOpenChange ? handleOpenChange : undefined,
  };
  if (hasOpen && controlOpen !== undefined) {
    shortcuts.open = Boolean(controlOpen);
  }

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: autoCompleteOmitKeys});

  return wrap(<AutoComplete ref={ref} {...(mergedProps as AutoCompleteProps)} />);
}

const autoCompleteOptional: Record<string, PropDesc> = {
  status: {name: 'status', type: 'select', options: autoCompleteStatuses},
  variant: {name: 'variant', type: 'select', options: autoCompleteVariants},
  suffix: uiNodeSlot('suffix'),
  backfill: {name: 'backfill', type: 'toggle'},
  open: {name: 'open', type: 'toggle'},
  show: uiShowProperty,
  hide: uiHideProperty,
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onSelect: {name: 'onSelect', type: 'event', readonly: true},
  onSearch: {name: 'onSearch', type: 'event', readonly: true},
  onOpenChange: {name: 'onOpenChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  UiOptionalOpenFunction,
  {
    name: 'auto-complete',
    icon: 'svg:magnifying-glass',
    mode: 'onCall',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      selectOptionsProperty,
      {name: 'value', type: 'string', pinned: true},
      {name: 'placeholder', type: 'string'},
      {name: 'allowClear', type: 'toggle'},
      {name: 'disabled', type: 'toggle'},
      {name: 'size', type: 'select', options: autoCompleteSizes},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: autoCompleteOptional,
    optionalSuggestions: ['onChange', 'onSelect', 'onSearch', 'status'],
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiAutoComplete}}
);
