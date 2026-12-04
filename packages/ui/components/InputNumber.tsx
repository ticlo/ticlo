import React from 'react';
import {InputNumber, type InputNumberProps} from 'antd';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import type {Variant} from 'antd/es/config-provider/index.js';
import type {InputStatus} from 'antd/es/_util/statusUtils.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent, snapshotEvent, useUiEvents} from '../util/UiEvent.ts';
import {
  mergeUiProps,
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

const inputNumberEvents = ['onChange', 'onStep', 'onPressEnter'] as const;

export function UiInputNumber({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp(block, {
    noChildren: true,
    resolveElement: resolveInputNumberElement,
  });
  const {
    value,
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
  const events = useUiEvents(block, inputNumberEvents);
  const [controlValue, setValue] = useControlValue(block, 'value', value);

  const handleChange = (nextValue: string | number | null) => {
    setValue(nextValue);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextValue);
    }
    if (events.onChange) {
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
    onStep: events.onStep ? handleStep : undefined,
    onPressEnter: events.onPressEnter ? handlePressEnter : undefined,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: inputNumberOmitKeys});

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
      {name: 'value', type: 'any', types: ['number', 'string'], pinned: true},
      {name: 'min', type: 'any', types: ['number', 'string']},
      {name: 'max', type: 'any', types: ['number', 'string']},
      {name: 'step', type: 'any', types: ['number', 'string'], default: 1},
      {name: 'disabled', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: inputNumberOptional,
    optionalSuggestions: ['precision', 'stringMode', 'onChange', 'onStep'],
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiInputNumber}}
);
