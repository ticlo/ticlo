import React from 'react';
import {InputNumber, type InputNumberProps} from 'antd';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import type {Variant} from 'antd/es/config-provider/index.js';
import type {InputStatus} from 'antd/es/_util/statusUtils.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent, snapshotEvent} from '../util/UiEvent.ts';
import {
  mergeUiProps,
  uiClassProperty,
  uiLeafAttributes,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {resolveDefaultElement, useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';

const inputNumberSizes = ['small', 'medium', 'large'] as const;
const inputNumberStatuses = ['error', 'warning'] as const;
const inputNumberVariants = ['outlined', 'borderless', 'filled', 'underlined'] as const;

const inputNumberPropMap = {
  value: {value: UiValues.any},
  min: {value: UiValues.any},
  max: {value: UiValues.any},
  step: {value: UiValues.any},
  precision: {value: UiValues.optionalNumber},
  placeholder: {value: UiValues.optionalString},
  size: {value: UiValues.optionalSelect, options: inputNumberSizes},
  disabled: {value: UiValues.optionalBoolean},
};

const inputNumberOptionalMap = {
  stringMode: {value: UiValues.optionalBoolean},
  readOnly: {value: UiValues.optionalBoolean},
  status: {value: UiValues.optionalSelect, options: inputNumberStatuses},
  variant: {value: UiValues.optionalSelect, options: inputNumberVariants},
  controls: {value: UiValues.optionalBoolean},
  prefix: {value: UiValues.any},
  suffix: {value: UiValues.any},
  onChange: UiOptional.event,
  onStep: UiOptional.event,
  onPressEnter: UiOptional.event,
};

const inputNumberOmitKeys = new Set(['children', 'ref']);

function resolveInputNumberElement(instance: unknown): Element | null {
  const el = resolveDefaultElement(instance);
  return el?.closest('.ant-input-number') ?? el;
}

export function UiInputNumber({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp(block, {
    noChildren: true,
    resolveElement: resolveInputNumberElement,
  });
  const {value, min, max, step, precision, placeholder, size, disabled} = useBlockProps(block, inputNumberPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, inputNumberOptionalMap);
  const [controlValue, setValue] = useControlValue(block, 'value', value);

  const handleChange = (nextValue: string | number | null) => {
    setValue(nextValue);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextValue);
    }
    if (opt.onChange) {
      emitUiEvent(block, 'onChange', 'change', {value: nextValue});
    }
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
    value: controlValue ?? null,
    min,
    max,
    step,
    precision,
    stringMode: opt.stringMode,
    placeholder,
    size: size as SizeType | undefined,
    disabled,
    readOnly: opt.readOnly,
    status: opt.status as InputStatus | undefined,
    variant: opt.variant as Variant | undefined,
    controls: opt.controls,
    prefix: opt.prefix !== undefined ? renderUiNode(opt.prefix) : undefined,
    suffix: opt.suffix !== undefined ? renderUiNode(opt.suffix) : undefined,
    onChange: handleChange,
    onStep: opt.onStep ? handleStep : undefined,
    onPressEnter: opt.onPressEnter ? handlePressEnter : undefined,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: inputNumberOmitKeys});

  return wrap(<InputNumber ref={ref as React.Ref<any>} {...(mergedProps as InputNumberProps)} />);
}

const inputNumberOptional: Record<string, PropDesc> = {
  stringMode: {name: 'stringMode', type: 'toggle'},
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
};

globalFunctions.addFactory(
  null,
  {
    name: 'input-number',
    icon: 'antd:number',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      {name: 'value', type: 'any', types: ['number', 'string'], pinned: true},
      {name: 'min', type: 'any', types: ['number', 'string']},
      {name: 'max', type: 'any', types: ['number', 'string']},
      {name: 'step', type: 'any', types: ['number', 'string'], default: 1},
      {name: 'precision', type: 'number', min: 0, step: 1},
      {name: 'placeholder', type: 'string'},
      {name: 'size', type: 'select', options: inputNumberSizes},
      {name: 'disabled', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: inputNumberOptional,
    optionalSuggestions: ['stringMode', 'onChange', 'onStep'],
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiInputNumber}}
);
