import React from 'react';
import {InputNumber, type InputNumberProps} from 'antd';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import type {Variant} from 'antd/es/config-provider/index.js';
import type {InputStatus} from 'antd/es/_util/statusUtils.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps} from '@ticlo/react';
import {useUiFormControl} from '../util/formField.tsx';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent, snapshotEvent} from '../util/UiEvent.ts';
import {
  mergeUiProps,
  uiClassProperty,
  uiLeafAttributes,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiNodeSlot,
  uiStyleProperty,
} from '../util/props.ts';
import {resolveDefaultElement, useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';

const inputNumberModes = ['input', 'spinner'] as const;
const inputNumberSizes = ['small', 'medium', 'large'] as const;
const inputNumberStatuses = ['error', 'warning'] as const;
const inputNumberVariants = ['outlined', 'borderless', 'filled', 'underlined'] as const;

const inputNumberPropMap = {
  value: {value: UiValues.any},
  mode: {value: UiValues.optionalSelect, options: inputNumberModes},
  min: {value: UiValues.any},
  max: {value: UiValues.any},
  step: {value: UiValues.any},
  precision: {value: UiValues.optionalNumber},
  placeholder: {value: UiValues.optionalString},
  size: {value: UiValues.optionalSelect, options: inputNumberSizes},
  disabled: {value: UiValues.optionalBoolean},
  allowClear: {value: UiValues.optionalBoolean},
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
  onClear: UiOptional.event,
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
  const {value, mode, min, max, step, precision, placeholder, size, disabled, allowClear} = useBlockProps(
    block,
    inputNumberPropMap
  );
  const {optional: opt, nativeProps} = useUiOptional(block, inputNumberOptionalMap);
  const [controlValue, setValue, , formField] = useUiFormControl(block, 'value', value);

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

  const handleClear = () => {
    if (typeof nativeProps?.onClear === 'function') {
      nativeProps.onClear();
    }
    emitUiEvent(block, 'onClear', 'clear', {});
  };

  const shortcuts: Record<string, unknown> = {
    id: nativeProps?.id === undefined ? formField?.id : undefined,
    value: controlValue ?? null,
    mode: mode as InputNumberProps['mode'],
    min,
    max,
    step,
    precision,
    stringMode: opt.stringMode,
    placeholder,
    size: size as SizeType | undefined,
    disabled,
    allowClear,
    readOnly: opt.readOnly,
    status: opt.status as InputStatus | undefined,
    variant: opt.variant as Variant | undefined,
    controls: opt.controls,
    prefix: opt.prefix !== undefined ? renderUiNode(opt.prefix) : undefined,
    suffix: opt.suffix !== undefined ? renderUiNode(opt.suffix) : undefined,
    onChange: handleChange,
    onStep: opt.onStep ? handleStep : undefined,
    onPressEnter: opt.onPressEnter ? handlePressEnter : undefined,
    onClear: opt.onClear ? handleClear : undefined,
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
  prefix: uiNodeSlot('prefix'),
  suffix: uiNodeSlot('suffix'),
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onStep: {name: 'onStep', type: 'event', readonly: true},
  onPressEnter: {name: 'onPressEnter', type: 'event', readonly: true},
  onClear: {name: 'onClear', type: 'event', readonly: true},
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
      {name: 'mode', type: 'select', options: inputNumberModes, default: 'input'},
      {name: 'min', type: 'any', types: ['number', 'string']},
      {name: 'max', type: 'any', types: ['number', 'string']},
      {name: 'step', type: 'any', types: ['number', 'string'], default: 1},
      {name: 'precision', type: 'number', min: 0, step: 1},
      {name: 'placeholder', type: 'string'},
      {name: 'size', type: 'select', options: inputNumberSizes},
      {name: 'disabled', type: 'toggle'},
      {name: 'allowClear', type: 'toggle'},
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
