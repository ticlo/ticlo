import React, {useMemo} from 'react';
import {AutoComplete, type AutoCompleteProps} from 'antd';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import type {InputStatus} from 'antd/es/_util/statusUtils.js';
import type {Variant} from 'antd/es/config-provider/index.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, parseSelectOptions, selectOptionsProperty, useBlockProps, useControlValue} from '@ticlo/react';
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
  status: {value: UiValues.optionalSelect, options: autoCompleteStatuses},
  variant: {value: UiValues.optionalSelect, options: autoCompleteVariants},
  backfill: {value: UiValues.optionalBoolean},
  open: {value: UiValues.optionalBoolean},
};

const autoCompleteOmitKeys = new Set(['children', 'ref']);

const autoCompleteEvents = ['onChange', 'onSelect', 'onSearch', 'onOpenChange'] as const;

export function UiAutoComplete({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp<React.ComponentRef<typeof AutoComplete>>(block, {
    noChildren: true,
  });
  const {
    options: rawOptions,
    value,
    placeholder,
    allowClear,
    disabled,
    size,
    status,
    variant,
    backfill,
    open,
  } = useBlockProps(block, autoCompletePropMap);
  const events = useUiEvents(block, autoCompleteEvents);

  const [controlValue, setValue] = useControlValue(block, 'value', value);
  const [controlOpen, setOpen] = useControlValue(block, 'open', open);
  const options = useMemo(() => parseSelectOptions(rawOptions), [rawOptions]);

  const handleChange = (nextValue: string) => {
    const normalized = nextValue ?? '';
    setValue(normalized);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextValue);
    }
    if (events.onChange) {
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
    setOpen(nextOpen);
    if (typeof nativeProps?.onOpenChange === 'function') {
      nativeProps.onOpenChange(nextOpen);
    }
    if (events.onOpenChange) {
      emitUiEvent(block, 'onOpenChange', 'openChange', {open: nextOpen});
    }
  };

  const nativeShowSearch = nativeProps?.showSearch;
  const shortcuts: Record<string, unknown> = {
    options: options as AutoCompleteProps['options'],
    value: controlValue ?? '',
    placeholder,
    allowClear,
    disabled,
    size: size as SizeType | undefined,
    status: status as InputStatus | undefined,
    variant: variant as Variant | undefined,
    backfill,
    showSearch:
      nativeShowSearch === false
        ? false
        : events.onSearch
          ? {
              ...(nativeShowSearch && typeof nativeShowSearch === 'object' ? (nativeShowSearch as object) : undefined),
              onSearch: handleSearch,
            }
          : nativeShowSearch,
    onChange: handleChange,
    onSelect: events.onSelect ? handleSelect : undefined,
    onOpenChange: handleOpenChange,
  };
  if (controlOpen !== undefined) {
    shortcuts.open = Boolean(controlOpen);
  }

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: autoCompleteOmitKeys});

  return wrap(<AutoComplete ref={ref} {...(mergedProps as AutoCompleteProps)} />);
}

const autoCompleteOptional: Record<string, PropDesc> = {
  status: {name: 'status', type: 'select', options: autoCompleteStatuses},
  variant: {name: 'variant', type: 'select', options: autoCompleteVariants},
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
  UiOpenFunction,
  {
    name: 'auto-complete',
    icon: 'antd:search',
    mode: 'onCall',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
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
