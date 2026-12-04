import React from 'react';
import {Slider, type SliderSingleProps} from 'antd';
import type {SliderRangeProps} from 'antd/es/slider/index.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues} from '../util/UiValues.ts';
import {emitUiEvent, useUiEvents} from '../util/UiEvent.ts';
import {
  mergeUiProps,
  uiClassProperty,
  uiCommonAttributes,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';

const sliderPropMap = {
  value: {value: UiValues.any},
  min: {value: UiValues.optionalNumber},
  max: {value: UiValues.optionalNumber},
  step: {value: UiValues.optionalNumber},
  range: {value: UiValues.optionalBoolean},
  marks: {value: UiValues.optionalObject},
  dots: {value: UiValues.optionalBoolean},
  included: {value: UiValues.optionalBoolean},
  reverse: {value: UiValues.optionalBoolean},
  vertical: {value: UiValues.optionalBoolean},
  disabled: {value: UiValues.optionalBoolean},
};

const sliderOmitKeys = new Set(['children', 'ref', 'style', 'className']);
const sliderEvents = ['onChange', 'onChangeComplete'] as const;

export function UiSlider({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp<HTMLDivElement>(block, {noChildren: true});
  const {value, min, max, step, range, marks, dots, included, reverse, vertical, disabled} = useBlockProps(
    block,
    sliderPropMap
  );
  const [controlValue, setValue] = useControlValue(block, 'value', value);
  const events = useUiEvents(block, sliderEvents);

  const handleChange = (nextValue: number | number[]) => {
    setValue(nextValue);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextValue);
    }
    if (events.onChange) {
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
    dots,
    included,
    reverse,
    vertical,
    disabled,
    onChange: handleChange,
    onChangeComplete: events.onChangeComplete ? handleChangeComplete : undefined,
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
  range: {name: 'range', type: 'toggle'},
  marks: {name: 'marks', type: 'object'},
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
    attributes: uiCommonAttributes,
    properties: [
      {name: 'value', type: 'any', pinned: true},
      {name: 'min', type: 'number', default: 0},
      {name: 'max', type: 'number', default: 100},
      {name: 'step', type: 'number', default: 1, min: 0},
      {name: 'disabled', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: sliderOptional,
    optionalSuggestions: ['range', 'marks', 'onChange', 'onChangeComplete'],
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiSlider}}
);
