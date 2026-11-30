import React from 'react';
import {InputNumber, type InputNumberProps} from 'antd';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import type {Variant} from 'antd/es/config-provider/index.js';
import type {InputStatus} from 'antd/es/_util/statusUtils.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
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
import {resolveDefaultElement, useUiComp} from '../util/useUiComp.tsx';

const inputNumberSizes = ['small', 'medium', 'large'] as const;
const inputNumberStatuses = ['error', 'warning'] as const;
const inputNumberVariants = ['outlined', 'borderless', 'filled', 'underlined'] as const;

const inputNumberPropMap = {
  value: {value: UiValues.any},
  defaultValue: {value: UiValues.any},
  min: {value: UiValues.any},
  max: {value: UiValues.any},
  step: {value: UiValues.any},
  precision: {value: UiValues.optionalNumber},
  stringMode: {value: UiValues.optionalBoolean},
  placeholder: {value: UiValues.optionalString},
  size: {value: UiValues.optionalSelect, options: inputNumberSizes},
  disabled: {value: UiValues.optionalBoolean},
  readOnly: {value: UiValues.optionalBoolean},
  status: {value: UiValues.optionalSelect, options: inputNumberStatuses},
  variant: {value: UiValues.optionalSelect, options: inputNumberVariants},
  controls: {value: UiValues.optionalBoolean},
  prefix: {value: UiValues.any},
  suffix: {value: UiValues.any},
};

const inputNumberOmitKeys = new Set(['children', 'ref']);

function resolveInputNumberElement(instance: unknown): Element | null {
  const el = resolveDefaultElement(instance);
  return el?.closest('.ant-input-number') ?? el;
}

export function UiInputNumber({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp(block, {
    noChildren: true,
    resolveElement: resolveInputNumberElement,
  });
  const {
    value,
    defaultValue,
    min,
    max,
    step,
    precision,
    stringMode,
    placeholder,
    size,
    disabled,
    readOnly,
    status,
    variant,
    controls,
    prefix,
    suffix,
  } = useBlockProps(block, inputNumberPropMap);

  const handleChange = (nextValue: string | number | null) => {
    block.updateValue('output', nextValue);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextValue);
    }
    emitUiEvent(block, 'onChange', 'change', {value: nextValue});
  };

  const handleStep = (nextValue: string | number, info: {offset: string | number; type: 'up' | 'down'}) => {
    if (typeof nativeProps?.onStep === 'function') {
      nativeProps.onStep(nextValue, info);
    }
    emitUiEvent(block, 'onStep', 'step', {
      value: nextValue,
      offset: info.offset,
      stepType: info.type,
    });
  };

  const handlePressEnter = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof nativeProps?.onPressEnter === 'function') {
      nativeProps.onPressEnter(event);
    }
    emitUiEvent(block, 'onPressEnter', 'pressEnter', {event: snapshotEvent(event)});
  };

  const shortcuts: Record<string, unknown> = {
    defaultValue,
    min,
    max,
    step,
    precision,
    stringMode,
    placeholder,
    size: size as SizeType | undefined,
    disabled,
    readOnly,
    status: status as InputStatus | undefined,
    variant: variant as Variant | undefined,
    controls,
    prefix: prefix !== undefined ? renderUiNode(prefix) : undefined,
    suffix: suffix !== undefined ? renderUiNode(suffix) : undefined,
    onChange: handleChange,
    onStep: handleStep,
    onPressEnter: handlePressEnter,
  };
  if (value !== undefined) {
    shortcuts.value = value;
  }

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: inputNumberOmitKeys});
  if (value === undefined) {
    delete mergedProps.value;
  }

  return wrap(<InputNumber ref={ref as React.Ref<any>} {...(mergedProps as InputNumberProps)} />);
}

const inputNumberOptional: Record<string, PropDesc> = {
  precision: {name: 'precision', type: 'number', min: 0, step: 1},
  stringMode: {name: 'stringMode', type: 'toggle'},
  placeholder: {name: 'placeholder', type: 'string'},
  size: {name: 'size', type: 'select', options: inputNumberSizes},
  readOnly: {name: 'readOnly', type: 'toggle'},
  status: {name: 'status', type: 'select', options: inputNumberStatuses},
  variant: {name: 'variant', type: 'select', options: inputNumberVariants},
  controls: {name: 'controls', type: 'toggle', default: true},
  prefix: {name: 'prefix', type: 'any'},
  suffix: {name: 'suffix', type: 'any'},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onStep: {name: 'onStep', type: 'event', readonly: true},
  onPressEnter: {name: 'onPressEnter', type: 'event', readonly: true},
  props: uiNativePropsProperty,
  addons: uiAddonsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'input-number',
    icon: 'antd:number',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'value', type: 'any', types: ['number', 'string']},
      {name: 'defaultValue', type: 'any', types: ['number', 'string']},
      {name: 'min', type: 'any', types: ['number', 'string']},
      {name: 'max', type: 'any', types: ['number', 'string']},
      {name: 'step', type: 'any', types: ['number', 'string'], default: 1},
      {name: 'disabled', type: 'toggle'},
      {name: 'output', type: 'any', readonly: true, pinned: true},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: inputNumberOptional,
    optionalSuggestions: ['precision', 'stringMode', 'onChange', 'onStep', 'addons'],
    init: {'@d-seal': true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiInputNumber}}
);
