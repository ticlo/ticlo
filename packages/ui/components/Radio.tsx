import React, {useMemo} from 'react';
import {Radio, type RadioChangeEvent, type RadioGroupProps, type RadioProps} from 'antd';
import type {CheckboxRef} from 'antd/es/checkbox/index.js';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, parseSelectOptions, renderChildren, selectOptionsProperty, useBlockProps} from '@ticlo/react';
import {UiFormFieldContext, useUiFormControl} from '../util/formField.tsx';
import {UiValues} from '../util/UiValues.ts';
import {emitUiEvent, snapshotEvent} from '../util/UiEvent.ts';
import {
  mergeUiProps,
  uiClassProperty,
  uiCommonAttributes,
  uiCommonConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {resolveDefaultElement, useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';

const radioSizes = ['small', 'medium', 'large'] as const;
const radioOptionTypes = ['default', 'button'] as const;
const radioButtonStyles = ['outline', 'solid'] as const;
const radioOrientations = ['horizontal', 'vertical'] as const;

const radioPropMap = {
  value: {value: UiValues.any},
  checked: {value: UiValues.optionalBoolean},
  disabled: {value: UiValues.optionalBoolean},
};

const radioOptionalMap = {
  onChange: UiOptional.event,
};

const radioGroupPropMap = {
  options: {value: UiValues.any},
  value: {value: UiValues.any},
  optionType: {value: UiValues.optionalSelect, options: radioOptionTypes},
  buttonStyle: {value: UiValues.optionalSelect, options: radioButtonStyles},
  size: {value: UiValues.optionalSelect, options: radioSizes},
  disabled: {value: UiValues.optionalBoolean},
};

const radioGroupOptionalMap = {
  block: {value: UiValues.optionalBoolean},
  orientation: {value: UiValues.optionalSelect, options: radioOrientations},
  onChange: UiOptional.event,
};

const radioOmitKeys = new Set(['children', 'ref']);

function resolveRadioElement(instance: CheckboxRef | null): Element | null {
  const el = resolveDefaultElement(instance);
  return el?.closest('.ant-radio-wrapper, .ant-radio-button-wrapper') ?? el;
}

export function UiRadio({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<CheckboxRef>(block, {
    resolveElement: resolveRadioElement,
  });
  const {value, checked, disabled} = useBlockProps(block, radioPropMap);
  const {
    optional: {onChange: emitOnChange},
    nativeProps,
  } = useUiOptional(block, radioOptionalMap);
  const [controlChecked, setChecked, , formField] = useUiFormControl(block, 'checked', checked);

  const handleChange = (event: RadioChangeEvent) => {
    const nextChecked = event.target.checked;
    setChecked(nextChecked);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(event);
    }
    if (emitOnChange) {
      emitUiEvent(block, 'onChange', 'change', {
        checked: nextChecked,
        event: snapshotEvent(event),
      });
    }
  };

  const shortcuts: Record<string, unknown> = {
    id: nativeProps?.id === undefined ? formField?.id : undefined,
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
  const {style, className, children, ref, wrap} = useUiComp<HTMLDivElement>(block);
  const {options: rawOptions, value, optionType, buttonStyle, size, disabled} = useBlockProps(block, radioGroupPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, radioGroupOptionalMap);
  const [controlValue, setValue, , formField] = useUiFormControl(block, 'value', value);
  const options = useMemo(() => parseSelectOptions(rawOptions), [rawOptions]);

  const handleChange = (event: RadioChangeEvent) => {
    const nextValue = event.target.value;
    setValue(nextValue);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(event);
    }
    if (opt.onChange) {
      emitUiEvent(block, 'onChange', 'change', {
        value: nextValue,
        event: snapshotEvent(event),
      });
    }
  };

  const groupStyle =
    !options?.length && children.length === 0
      ? {minWidth: 32, minHeight: 32, ...(style && typeof style === 'object' ? (style as object) : undefined)}
      : style;

  const shortcuts: Record<string, unknown> = {
    id: nativeProps?.id === undefined ? formField?.id : undefined,
    options: options as RadioGroupProps['options'],
    value: controlValue ?? null,
    optionType: optionType as RadioGroupProps['optionType'],
    buttonStyle: buttonStyle as RadioGroupProps['buttonStyle'],
    size: size as SizeType | undefined,
    disabled,
    block: opt.block,
    orientation: opt.orientation as RadioGroupProps['orientation'],
    onChange: handleChange,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {
    style: groupStyle,
    className,
    omitKeys: radioOmitKeys,
  });

  return wrap(
    <Radio.Group ref={ref} {...(mergedProps as RadioGroupProps)}>
      <UiFormFieldContext.Provider value={null}>
        {children.length ? renderChildren(children) : undefined}
      </UiFormFieldContext.Provider>
    </Radio.Group>
  );
}

const radioOptional: Record<string, PropDesc> = {
  onChange: {name: 'onChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'radio',
    icon: 'svg:circle-dot',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'content', type: 'any'},
      {name: 'value', type: 'any'},
      {name: 'checked', type: 'toggle', pinned: true},
      {name: 'disabled', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: radioOptional,
    optionalSuggestions: ['onChange'],
    init: {'content': 'Radio', '@d-seal': true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiRadio}}
);

const radioGroupOptional: Record<string, PropDesc> = {
  block: {name: 'block', type: 'toggle'},
  orientation: {name: 'orientation', type: 'select', options: radioOrientations},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'radio-group',
    icon: 'svg:circle-dot',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      selectOptionsProperty,
      {name: 'value', type: 'any', pinned: true},
      {name: 'optionType', type: 'select', options: radioOptionTypes},
      {name: 'buttonStyle', type: 'select', options: radioButtonStyles},
      {name: 'size', type: 'select', options: radioSizes},
      {name: 'disabled', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: radioGroupOptional,
    optionalSuggestions: ['orientation', 'onChange'],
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
