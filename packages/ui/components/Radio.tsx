import React, {useMemo} from 'react';
import {Radio, type RadioChangeEvent, type RadioGroupProps} from 'antd';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, parseSelectOptions, selectOptionsProperty, useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues} from '../util/UiValues.ts';
import {emitUiEvent, snapshotEvent} from '../util/UiEvent.ts';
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

const radioSizes = ['small', 'medium', 'large'] as const;
const radioOptionTypes = ['default', 'button'] as const;
const radioButtonStyles = ['outline', 'solid'] as const;
const radioOrientations = ['horizontal', 'vertical'] as const;

const radioGroupPropMap = {
  options: {value: UiValues.any},
  value: {value: UiValues.any},
  optionType: {value: UiValues.optionalSelect, options: radioOptionTypes},
  buttonStyle: {value: UiValues.optionalSelect, options: radioButtonStyles},
  size: {value: UiValues.optionalSelect, options: radioSizes},
  disabled: {value: UiValues.optionalBoolean},
  block: {value: UiValues.optionalBoolean},
  orientation: {value: UiValues.optionalSelect, options: radioOrientations},
};

const radioOmitKeys = new Set(['children', 'ref']);

export function UiRadioGroup({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp<HTMLDivElement>(block, {noChildren: true});
  const {
    options: rawOptions,
    value,
    optionType,
    buttonStyle,
    size,
    disabled,
    block: isBlock,
    orientation,
  } = useBlockProps(block, radioGroupPropMap);
  const [controlValue, setLocalValue] = useControlValue(block, 'value', value);
  const options = useMemo(() => parseSelectOptions(rawOptions), [rawOptions]);

  const handleChange = (event: RadioChangeEvent) => {
    const nextValue = event.target.value;
    setLocalValue(nextValue);
    block.updateValue('output', nextValue);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(event);
    }
    emitUiEvent(block, 'onChange', 'change', {
      value: nextValue,
      event: snapshotEvent(event),
    });
  };

  const shortcuts: Record<string, unknown> = {
    options: options as RadioGroupProps['options'],
    value: controlValue ?? null,
    optionType: optionType as RadioGroupProps['optionType'],
    buttonStyle: buttonStyle as RadioGroupProps['buttonStyle'],
    size: size as SizeType | undefined,
    disabled,
    block: isBlock,
    orientation: orientation as RadioGroupProps['orientation'],
    onChange: handleChange,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: radioOmitKeys});

  return wrap(<Radio.Group ref={ref} {...(mergedProps as RadioGroupProps)} />);
}

const radioGroupOptional: Record<string, PropDesc> = {
  buttonStyle: {name: 'buttonStyle', type: 'select', options: radioButtonStyles},
  size: {name: 'size', type: 'select', options: radioSizes},
  block: {name: 'block', type: 'toggle'},
  orientation: {name: 'orientation', type: 'select', options: radioOrientations},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
  addons: uiAddonsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'radio-group',
    icon: '^:rad',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: [
      selectOptionsProperty,
      {name: 'value', type: 'any'},
      {name: 'optionType', type: 'select', options: radioOptionTypes},
      {name: 'disabled', type: 'toggle'},
      {name: 'output', type: 'any', readonly: true, pinned: true},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: radioGroupOptional,
    optionalSuggestions: ['buttonStyle', 'size', 'orientation', 'onChange', 'addons'],
    init: {'@d-seal': true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiRadioGroup}}
);
