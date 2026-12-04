import React from 'react';
import {TreeSelect, type TreeSelectProps} from 'antd';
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

const treeSelectSizes = ['small', 'medium', 'large'] as const;
const treeSelectStatuses = ['error', 'warning'] as const;
const treeSelectVariants = ['outlined', 'borderless', 'filled', 'underlined'] as const;
const treeSelectPlacements = ['bottomLeft', 'bottomRight', 'topLeft', 'topRight'] as const;
const treeSelectCheckedStrategies = ['SHOW_ALL', 'SHOW_PARENT', 'SHOW_CHILD'] as const;

const treeSelectPropMap = {
  treeData: {value: UiValues.optionalArray},
  value: {value: UiValues.any},
  placeholder: {value: UiValues.optionalString},
  multiple: {value: UiValues.optionalBoolean},
  treeCheckable: {value: UiValues.optionalBoolean},
  allowClear: {value: UiValues.optionalBoolean},
  disabled: {value: UiValues.optionalBoolean},
  size: {value: UiValues.optionalSelect, options: treeSelectSizes},
  treeCheckStrictly: {value: UiValues.optionalBoolean},
  treeDefaultExpandAll: {value: UiValues.optionalBoolean},
  treeLine: {value: UiValues.optionalBoolean},
  showSearch: {value: UiValues.optionalBoolean},
  showCheckedStrategy: {value: UiValues.optionalSelect, options: treeSelectCheckedStrategies},
  fieldNames: {value: UiValues.optionalObject},
  status: {value: UiValues.optionalSelect, options: treeSelectStatuses},
  variant: {value: UiValues.optionalSelect, options: treeSelectVariants},
  placement: {value: UiValues.optionalSelect, options: treeSelectPlacements},
  open: {value: UiValues.optionalBoolean},
};

const treeSelectOmitKeys = new Set(['children', 'ref']);
const treeSelectEvents = ['onChange', 'onSelect', 'onSearch', 'onOpenChange'] as const;

export function UiTreeSelect({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp<React.ComponentRef<typeof TreeSelect>>(block, {
    noChildren: true,
  });
  const {
    treeData,
    value,
    placeholder,
    multiple,
    treeCheckable,
    allowClear,
    disabled,
    size,
    treeCheckStrictly,
    treeDefaultExpandAll,
    treeLine,
    showSearch,
    showCheckedStrategy,
    fieldNames,
    status,
    variant,
    placement,
    open,
  } = useBlockProps(block, treeSelectPropMap);

  const [controlValue, setValue] = useControlValue(block, 'value', value);
  const [controlOpen, setOpen] = useControlValue(block, 'open', open);
  const events = useUiEvents(block, treeSelectEvents);
  const isMultiMode = Boolean(multiple || treeCheckable);

  const handleChange: NonNullable<TreeSelectProps['onChange']> = (nextValue, labelList, extra) => {
    const normalizedValue = nextValue === undefined ? (isMultiMode ? [] : null) : projectScalarObject(nextValue);
    const projectedLabels = Array.isArray(labelList) ? (projectScalarObject(labelList) as unknown[]) : [];
    setValue(normalizedValue);
    block.updateValue('labelOutput', projectedLabels);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextValue, labelList, extra);
    }
    if (events.onChange) {
      emitUiEvent(block, 'onChange', 'change', {
        value: normalizedValue,
        labels: projectedLabels,
        triggerValue:
          typeof extra?.triggerValue === 'string' || typeof extra?.triggerValue === 'number'
            ? extra.triggerValue
            : undefined,
        checked: extra?.checked,
      });
    }
  };

  const handleSelect: NonNullable<TreeSelectProps['onSelect']> = (selectedValue, node) => {
    if (typeof nativeProps?.onSelect === 'function') {
      nativeProps.onSelect(selectedValue, node);
    }
    emitUiEvent(block, 'onSelect', 'select', {
      value: projectScalarObject(selectedValue),
      node: projectScalarObject(node),
    });
  };

  const handleSearch = (searchText: string) => {
    const nativeSearch = nativeProps?.showSearch;
    if (nativeSearch && typeof nativeSearch === 'object' && 'onSearch' in nativeSearch) {
      const fn = (nativeSearch as {onSearch?: (text: string) => void}).onSearch;
      if (typeof fn === 'function') fn(searchText);
    } else if (typeof nativeProps?.onSearch === 'function') {
      nativeProps.onSearch(searchText);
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

  const shortcuts: Record<string, unknown> = {
    treeData: treeData as TreeSelectProps['treeData'],
    value: controlValue !== undefined ? controlValue : isMultiMode ? [] : undefined,
    placeholder,
    multiple,
    treeCheckable,
    allowClear,
    disabled,
    size: size as SizeType | undefined,
    treeCheckStrictly,
    treeDefaultExpandAll,
    treeLine,
    showSearch: showSearch
      ? events.onSearch
        ? {
            ...(nativeProps?.showSearch && typeof nativeProps.showSearch === 'object'
              ? (nativeProps.showSearch as object)
              : undefined),
            onSearch: handleSearch,
          }
        : nativeProps?.showSearch && typeof nativeProps.showSearch === 'object'
          ? nativeProps.showSearch
          : true
      : undefined,
    showCheckedStrategy:
      showCheckedStrategy === 'SHOW_ALL'
        ? TreeSelect.SHOW_ALL
        : showCheckedStrategy === 'SHOW_PARENT'
          ? TreeSelect.SHOW_PARENT
          : showCheckedStrategy === 'SHOW_CHILD'
            ? TreeSelect.SHOW_CHILD
            : undefined,
    fieldNames: fieldNames as TreeSelectProps['fieldNames'],
    status: status as InputStatus | undefined,
    variant: variant as Variant | undefined,
    placement: placement as TreeSelectProps['placement'],
    onChange: handleChange,
    onSelect: events.onSelect ? handleSelect : undefined,
    onOpenChange: handleOpenChange,
  };
  if (controlOpen !== undefined) {
    shortcuts.open = Boolean(controlOpen);
  }

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: treeSelectOmitKeys});

  return wrap(<TreeSelect ref={ref} {...(mergedProps as TreeSelectProps)} />);
}

const treeSelectOptional: Record<string, PropDesc> = {
  treeCheckStrictly: {name: 'treeCheckStrictly', type: 'toggle'},
  treeDefaultExpandAll: {name: 'treeDefaultExpandAll', type: 'toggle'},
  treeLine: {name: 'treeLine', type: 'toggle'},
  showSearch: {name: 'showSearch', type: 'toggle'},
  showCheckedStrategy: {name: 'showCheckedStrategy', type: 'select', options: treeSelectCheckedStrategies},
  fieldNames: {name: 'fieldNames', type: 'object'},
  status: {name: 'status', type: 'select', options: treeSelectStatuses},
  variant: {name: 'variant', type: 'select', options: treeSelectVariants},
  placement: {name: 'placement', type: 'select', options: treeSelectPlacements},
  open: {name: 'open', type: 'toggle'},
  show: uiShowProperty,
  hide: uiHideProperty,
  labelOutput: {name: 'labelOutput', type: 'array', readonly: true},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onSelect: {name: 'onSelect', type: 'event', readonly: true},
  onSearch: {name: 'onSearch', type: 'event', readonly: true},
  onOpenChange: {name: 'onOpenChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  UiOpenFunction,
  {
    name: 'tree-select',
    icon: 'antd:apartment',
    mode: 'onCall',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'treeData', type: 'array'},
      {name: 'value', type: 'any', pinned: true},
      {name: 'placeholder', type: 'string'},
      {name: 'multiple', type: 'toggle'},
      {name: 'treeCheckable', type: 'toggle'},
      {name: 'allowClear', type: 'toggle'},
      {name: 'disabled', type: 'toggle'},
      {name: 'size', type: 'select', options: treeSelectSizes},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: treeSelectOptional,
    optionalSuggestions: ['labelOutput', 'showSearch', 'treeDefaultExpandAll', 'onChange'],
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiTreeSelect}}
);
