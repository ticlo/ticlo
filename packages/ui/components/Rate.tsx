import React from 'react';
import {Rate, type RateProps} from 'antd';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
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

const rateSizes = ['small', 'medium', 'large'] as const;

const ratePropMap = {
  value: {value: UiValues.optionalNumber},
  count: {value: UiValues.optionalNumber},
  allowHalf: {value: UiValues.optionalBoolean},
  allowClear: {value: UiValues.optionalBoolean},
  disabled: {value: UiValues.optionalBoolean},
  size: {value: UiValues.optionalSelect, options: rateSizes},
  character: {value: UiValues.any},
};

const rateOmitKeys = new Set(['children', 'ref', 'style', 'className']);

const rateEvents = ['onChange', 'onHoverChange'] as const;

export function UiRate({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp<HTMLSpanElement>(block, {noChildren: true});
  const {value, count, allowHalf, allowClear, disabled, size, character} = useBlockProps(block, ratePropMap);
  const events = useUiEvents(block, rateEvents);
  const [controlValue, setValue] = useControlValue(block, 'value', value);

  const handleChange = (nextValue: number) => {
    setValue(nextValue);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextValue);
    }
    if (events.onChange) {
      emitUiEvent(block, 'onChange', 'change', {value: nextValue});
    }
  };

  const handleHoverChange = (hoverValue: number) => {
    if (typeof nativeProps?.onHoverChange === 'function') {
      nativeProps.onHoverChange(hoverValue);
    }
    emitUiEvent(block, 'onHoverChange', 'hoverChange', {value: hoverValue});
  };

  const shortcuts: Record<string, unknown> = {
    value: typeof controlValue === 'number' ? controlValue : 0,
    count,
    allowHalf,
    allowClear,
    disabled,
    size: size as SizeType | undefined,
    character: character !== undefined ? renderUiNode(character) : undefined,
    onChange: handleChange,
    onHoverChange: events.onHoverChange ? handleHoverChange : undefined,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {omitKeys: rateOmitKeys});
  const wrapperClass = [nativeProps?.className, className].filter(Boolean).join(' ') || undefined;
  const wrapperStyle: React.CSSProperties = {
    display: 'inline-block',
    ...(nativeProps?.style as React.CSSProperties),
    ...style,
  };

  return wrap(
    <span ref={ref} style={wrapperStyle} className={wrapperClass}>
      <Rate {...(mergedProps as RateProps)} />
    </span>
  );
}

const rateOptional: Record<string, PropDesc> = {
  size: {name: 'size', type: 'select', options: rateSizes},
  character: {name: 'character', type: 'any'},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onHoverChange: {name: 'onHoverChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'rate',
    icon: 'antd:star',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'value', type: 'number', default: 0, pinned: true},
      {name: 'count', type: 'number', default: 5, min: 1, step: 1},
      {name: 'allowHalf', type: 'toggle'},
      {name: 'allowClear', type: 'toggle', default: true},
      {name: 'disabled', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: rateOptional,
    optionalSuggestions: ['size', 'character', 'onChange', 'onHoverChange'],
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiRate}}
);
