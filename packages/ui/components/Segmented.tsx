import React, {useMemo} from 'react';
import {Segmented, type SegmentedProps} from 'antd';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, parseSelectOptions, selectOptionsProperty, useBlockProps} from '@ticlo/react';
import {useUiFormControl} from '../util/formField.tsx';
import {UiValues} from '../util/UiValues.ts';
import {emitUiEvent} from '../util/UiEvent.ts';
import {
  mergeUiProps,
  uiClassProperty,
  uiLeafAttributes,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';

const segmentedSizes = ['small', 'medium', 'large'] as const;
const segmentedOrientations = ['horizontal', 'vertical'] as const;
const segmentedShapes = ['default', 'round'] as const;

const segmentedPropMap = {
  options: {value: UiValues.any},
  value: {value: UiValues.any},
  size: {value: UiValues.optionalSelect, options: segmentedSizes},
  disabled: {value: UiValues.optionalBoolean},
};

const segmentedOptionalMap = {
  block: {value: UiValues.optionalBoolean},
  orientation: {value: UiValues.optionalSelect, options: segmentedOrientations},
  shape: {value: UiValues.optionalSelect, options: segmentedShapes},
  onChange: UiOptional.event,
};

const segmentedOmitKeys = new Set(['children', 'ref']);

export function UiSegmented({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp<HTMLDivElement>(block, {noChildren: true});
  const {options: rawOptions, value, size, disabled} = useBlockProps(block, segmentedPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, segmentedOptionalMap);
  const [controlValue, setValue, isControlled, formField] = useUiFormControl(block, 'value', value);
  const options = useMemo(() => parseSelectOptions(rawOptions), [rawOptions]);
  const firstOpt = options?.[0];
  const firstOptionValue =
    firstOpt && typeof firstOpt === 'object' ? (firstOpt as {value?: string | number}).value : firstOpt;

  const handleChange = (nextValue: string | number) => {
    setValue(nextValue);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextValue);
    }
    if (opt.onChange) {
      emitUiEvent(block, 'onChange', 'change', {value: nextValue});
    }
  };

  const resolvedValue =
    controlValue !== undefined ? controlValue : !isControlled && !formField ? firstOptionValue : undefined;

  const shortcuts: Record<string, unknown> = {
    options: (options ?? []) as SegmentedProps['options'],
    size: size as SizeType | undefined,
    block: opt.block,
    disabled,
    orientation: opt.orientation as SegmentedProps['orientation'],
    shape: opt.shape as SegmentedProps['shape'],
    onChange: handleChange,
  };
  if (resolvedValue !== undefined) {
    shortcuts.value = resolvedValue;
  }

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: segmentedOmitKeys});
  if (resolvedValue === undefined) {
    if (formField && nativeProps?.value === undefined) {
      mergedProps.value = null;
    } else {
      delete mergedProps.value;
    }
  }

  return wrap(<Segmented ref={ref} {...(mergedProps as unknown as SegmentedProps)} />);
}

const segmentedOptional: Record<string, PropDesc> = {
  block: {name: 'block', type: 'toggle'},
  orientation: {name: 'orientation', type: 'select', options: segmentedOrientations},
  shape: {name: 'shape', type: 'select', options: segmentedShapes},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'segmented',
    icon: 'antd:menu',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      selectOptionsProperty,
      {name: 'value', type: 'any', pinned: true},
      {name: 'size', type: 'select', options: segmentedSizes},
      {name: 'disabled', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: segmentedOptional,
    optionalSuggestions: ['block', 'shape', 'orientation', 'onChange'],
    init: {options: ['Option 1', 'Option 2']},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiSegmented}}
);
