import React, {useMemo} from 'react';
import {Segmented, type SegmentedProps} from 'antd';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, parseSelectOptions, selectOptionsProperty, useBlockProps, useControlValue} from '@ticlo/react';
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

const segmentedSizes = ['small', 'medium', 'large'] as const;
const segmentedOrientations = ['horizontal', 'vertical'] as const;
const segmentedShapes = ['default', 'round'] as const;

const segmentedPropMap = {
  options: {value: UiValues.any},
  value: {value: UiValues.any},
  size: {value: UiValues.optionalSelect, options: segmentedSizes},
  block: {value: UiValues.optionalBoolean},
  disabled: {value: UiValues.optionalBoolean},
  orientation: {value: UiValues.optionalSelect, options: segmentedOrientations},
  shape: {value: UiValues.optionalSelect, options: segmentedShapes},
};

const segmentedOmitKeys = new Set(['children', 'ref']);

export function UiSegmented({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp<HTMLDivElement>(block, {noChildren: true});
  const {
    options: rawOptions,
    value,
    size,
    block: isBlock,
    disabled,
    orientation,
    shape,
  } = useBlockProps(block, segmentedPropMap);
  const [controlValue, setLocalValue, isControlled] = useControlValue(block, 'value', value);
  const options = useMemo(() => parseSelectOptions(rawOptions), [rawOptions]);
  const firstOpt = options?.[0];
  const firstOptionValue =
    firstOpt && typeof firstOpt === 'object' ? (firstOpt as {value?: string | number}).value : firstOpt;

  const handleChange = (nextValue: string | number) => {
    setLocalValue(nextValue);
    block.updateValue('#output', nextValue);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextValue);
    }
    emitUiEvent(block, 'onChange', 'change', {value: nextValue});
  };

  const resolvedValue = controlValue !== undefined ? controlValue : !isControlled ? firstOptionValue : undefined;

  const shortcuts: Record<string, unknown> = {
    options: (options ?? []) as SegmentedProps['options'],
    size: size as SizeType | undefined,
    block: isBlock,
    disabled,
    orientation: orientation as SegmentedProps['orientation'],
    shape: shape as SegmentedProps['shape'],
    onChange: handleChange,
  };
  if (resolvedValue !== undefined) {
    shortcuts.value = resolvedValue;
  }

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: segmentedOmitKeys});
  if (resolvedValue === undefined) {
    delete mergedProps.value;
  }

  return wrap(<Segmented ref={ref} {...(mergedProps as unknown as SegmentedProps)} />);
}

const segmentedOptional: Record<string, PropDesc> = {
  block: {name: 'block', type: 'toggle'},
  orientation: {name: 'orientation', type: 'select', options: segmentedOrientations},
  shape: {name: 'shape', type: 'select', options: segmentedShapes},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
  addons: uiAddonsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'segmented',
    icon: 'antd:menu',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: [
      selectOptionsProperty,
      {name: 'value', type: 'any'},
      {name: 'size', type: 'select', options: segmentedSizes},
      {name: 'disabled', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
      {name: '#output', type: 'any', readonly: true, pinned: true},
    ],
    optional: segmentedOptional,
    optionalSuggestions: ['block', 'shape', 'orientation', 'onChange', 'addons'],
    init: {options: ['Option 1', 'Option 2']},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiSegmented}}
);
