import React from 'react';
import {Slider, type SliderSingleProps} from 'antd';
import type {SliderRangeProps} from 'antd/es/slider/index.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps} from '@ticlo/react';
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

const sliderPropMap = {
  value: {value: UiValues.any},
  min: {value: UiValues.optionalNumber},
  max: {value: UiValues.optionalNumber},
  step: {value: UiValues.optionalNumber},
  range: {value: UiValues.optionalBoolean},
  marks: {value: UiValues.optionalObject},
  disabled: {value: UiValues.optionalBoolean},
};

const sliderOptionalMap = {
  dots: {value: UiValues.optionalBoolean},
  included: {value: UiValues.optionalBoolean},
  reverse: {value: UiValues.optionalBoolean},
  vertical: {value: UiValues.optionalBoolean},
  onChange: UiOptional.event,
  onChangeComplete: UiOptional.event,
};

const sliderOmitKeys = new Set(['children', 'ref', 'style', 'className']);

export function UiSlider({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp<HTMLDivElement>(block, {noChildren: true});
  const {value, min, max, step, range, marks, disabled} = useBlockProps(block, sliderPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, sliderOptionalMap);
  const [controlValue, setValue] = useUiFormControl(block, 'value', value);

  const handleChange = (nextValue: number | number[]) => {
    setValue(nextValue);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextValue);
    }
    if (opt.onChange) {
      emitUiEvent(block, 'onChange', 'change', {value: nextValue});
    }
  };

  const handleChangeComplete = (nextValue: number | number[]) => {
    if (typeof nativeProps?.onChangeComplete === 'function') {
      nativeProps.onChangeComplete(nextValue);
    }
    emitUiEvent(block, 'onChangeComplete', 'changeComplete', {value: nextValue});
  };

  const resolvedMin = min ?? 0;
  const shortcuts: Record<string, unknown> = {
    value: range
      ? Array.isArray(controlValue)
        ? controlValue
        : [resolvedMin, resolvedMin]
      : typeof controlValue === 'number'
        ? controlValue
        : resolvedMin,
    min,
    max,
    step,
    range,
    marks,
    dots: opt.dots,
    included: opt.included,
    reverse: opt.reverse,
    vertical: opt.vertical,
    disabled,
    onChange: handleChange,
    onChangeComplete: opt.onChangeComplete ? handleChangeComplete : undefined,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {omitKeys: sliderOmitKeys});
  const wrapperClass = [nativeProps?.className, className].filter(Boolean).join(' ') || undefined;
  const wrapperStyle =
    nativeProps?.style || style
      ? ({...(nativeProps?.style as React.CSSProperties), ...style} as React.CSSProperties)
      : undefined;

  return wrap(
    <div ref={ref} style={wrapperStyle} className={wrapperClass}>
      <Slider {...(mergedProps as SliderSingleProps | SliderRangeProps)} />
    </div>
  );
}

const sliderOptional: Record<string, PropDesc> = {
  dots: {name: 'dots', type: 'toggle'},
  included: {name: 'included', type: 'toggle', default: true},
  reverse: {name: 'reverse', type: 'toggle'},
  vertical: {name: 'vertical', type: 'toggle'},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onChangeComplete: {name: 'onChangeComplete', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'slider',
    icon: 'antd:sliders',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      {name: 'value', type: 'any', pinned: true},
      {name: 'min', type: 'number', default: 0},
      {name: 'max', type: 'number', default: 100},
      {name: 'step', type: 'number', default: 1, min: 0},
      {name: 'range', type: 'toggle'},
      {name: 'marks', type: 'object'},
      {name: 'disabled', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: sliderOptional,
    optionalSuggestions: ['onChange', 'onChangeComplete'],
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiSlider}}
);
