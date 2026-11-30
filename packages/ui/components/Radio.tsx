import React, {useMemo} from 'react';
import {Radio, type RadioChangeEvent, type RadioGroupProps, type RadioProps} from 'antd';
import type {CheckboxRef} from 'antd/es/checkbox/index.js';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {
  metaKey,
  parseSelectOptions,
  renderChildren,
  selectOptionsProperty,
  useBlockProps,
  useControlValue,
} from '@ticlo/react';
import {UiValues} from '../util/UiValues.ts';
import {emitUiEvent, snapshotEvent} from '../util/UiEvent.ts';
import {
  mergeUiProps,
  uiAddonsProperty,
  uiClassProperty,
  uiCommonAttributes,
  uiCommonConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {resolveDefaultElement, useUiComp} from '../util/useUiComp.tsx';

const radioSizes = ['small', 'medium', 'large'] as const;
const radioOptionTypes = ['default', 'button'] as const;
const radioButtonStyles = ['outline', 'solid'] as const;
const radioOrientations = ['horizontal', 'vertical'] as const;

const radioPropMap = {
  value: {value: UiValues.any},
  checked: {value: UiValues.optionalBoolean},
  disabled: {value: UiValues.optionalBoolean},
};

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

function resolveRadioElement(instance: CheckboxRef | null): Element | null {
  const el = resolveDefaultElement(instance);
  return el?.closest('.ant-radio-wrapper, .ant-radio-button-wrapper') ?? el;
}

export function UiRadio({block}: {block: Block}) {
  const {style, className, nativeProps, children, ref, wrap} = useUiComp<CheckboxRef>(block, {
    resolveElement: resolveRadioElement,
  });
  const {value, checked, disabled} = useBlockProps(block, radioPropMap);
  const [controlChecked, setLocalChecked] = useControlValue(block, 'checked', checked);

  const handleChange = (event: RadioChangeEvent) => {
    const nextChecked = event.target.checked;
    setLocalChecked(nextChecked);
    block.updateValue('#output', nextChecked);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(event);
    }
    emitUiEvent(block, 'onChange', 'change', {
      checked: nextChecked,
      event: snapshotEvent(event),
    });
  };

  const shortcuts: Record<string, unknown> = {
    value: value !== undefined ? value : block._prop?._name,
    checked: Boolean(controlChecked),
    disabled,
    onChange: handleChange,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: radioOmitKeys});

  return wrap(
    <Radio ref={ref} {...(mergedProps as RadioProps)}>
      {children.length ? renderChildren(children) : undefined}
    </Radio>
  );
}

export function UiRadioGroup({block}: {block: Block}) {
  const {style, className, nativeProps, children, ref, wrap} = useUiComp<HTMLDivElement>(block);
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
    block.updateValue('#output', nextValue);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(event);
    }
    emitUiEvent(block, 'onChange', 'change', {
      value: nextValue,
      event: snapshotEvent(event),
    });
  };

  const groupStyle =
    !options?.length && children.length === 0
      ? {minWidth: 32, minHeight: 32, ...(style && typeof style === 'object' ? (style as object) : undefined)}
      : style;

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

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {
    style: groupStyle,
    className,
    omitKeys: radioOmitKeys,
  });

  return wrap(
    <Radio.Group ref={ref} {...(mergedProps as RadioGroupProps)}>
      {children.length ? renderChildren(children) : undefined}
    </Radio.Group>
  );
}

const radioOptional: Record<string, PropDesc> = {
  onChange: {name: 'onChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
  addons: uiAddonsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'radio',
    icon: '^:rad',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'content', type: 'any'},
      {name: 'value', type: 'any'},
      {name: 'checked', type: 'toggle'},
      {name: 'disabled', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
      {name: '#output', type: 'toggle', readonly: true, pinned: true},
    ],
    optional: radioOptional,
    optionalSuggestions: ['onChange', 'addons'],
    init: {'content': 'Radio', '@d-seal': true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiRadio}}
);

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
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      selectOptionsProperty,
      {name: 'value', type: 'any'},
      {name: 'optionType', type: 'select', options: radioOptionTypes},
      {name: 'disabled', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
      {name: '#output', type: 'any', readonly: true, pinned: true},
    ],
    optional: radioGroupOptional,
    optionalSuggestions: ['buttonStyle', 'size', 'orientation', 'onChange', 'addons'],
    init: {
      '#order': ['option1', 'option2'],
      'option1': {'#is': 'ui:radio', 'content': 'Option 1', 'value': 'option1', '@d-seal': true},
      'option2': {'#is': 'ui:radio', 'content': 'Option 2', 'value': 'option2', '@d-seal': true},
    },
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiRadioGroup}}
);
