import React from 'react';
import {Rate, type RateProps} from 'antd';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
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

const rateSizes = ['small', 'medium', 'large'] as const;

const ratePropMap = {
  value: {value: UiValues.optionalNumber},
  defaultValue: {value: UiValues.optionalNumber},
  count: {value: UiValues.optionalNumber},
  allowHalf: {value: UiValues.optionalBoolean},
  allowClear: {value: UiValues.optionalBoolean},
  disabled: {value: UiValues.optionalBoolean},
  size: {value: UiValues.optionalSelect, options: rateSizes},
  character: {value: UiValues.any},
};

const rateOmitKeys = new Set(['children', 'ref', 'style', 'className']);

export function UiRate({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp<HTMLSpanElement>(block, {noChildren: true});
  const {value, defaultValue, count, allowHalf, allowClear, disabled, size, character} = useBlockProps(
    block,
    ratePropMap
  );

  const handleChange = (nextValue: number) => {
    block.updateValue('output', nextValue);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextValue);
    }
    emitUiEvent(block, 'onChange', 'change', {value: nextValue});
  };

  const handleHoverChange = (hoverValue: number) => {
    if (typeof nativeProps?.onHoverChange === 'function') {
      nativeProps.onHoverChange(hoverValue);
    }
    emitUiEvent(block, 'onHoverChange', 'hoverChange', {value: hoverValue});
  };

  const shortcuts: Record<string, unknown> = {
    defaultValue,
    count,
    allowHalf,
    allowClear,
    disabled,
    size: size as SizeType | undefined,
    character: character !== undefined ? renderUiNode(character) : undefined,
    onChange: handleChange,
    onHoverChange: handleHoverChange,
  };
  if (value !== undefined) {
    shortcuts.value = value;
  }

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {omitKeys: rateOmitKeys});
  if (value === undefined) {
    delete mergedProps.value;
  }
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
  addons: uiAddonsProperty,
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
      {name: 'value', type: 'number'},
      {name: 'defaultValue', type: 'number', default: 0},
      {name: 'count', type: 'number', default: 5, min: 1, step: 1},
      {name: 'allowHalf', type: 'toggle'},
      {name: 'allowClear', type: 'toggle', default: true},
      {name: 'disabled', type: 'toggle'},
      {name: 'output', type: 'number', readonly: true, pinned: true},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: rateOptional,
    optionalSuggestions: ['size', 'character', 'onChange', 'onHoverChange', 'addons'],
    init: {'@d-seal': true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiRate}}
);
