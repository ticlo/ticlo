import React, {useMemo} from 'react';
import {Checkbox, type CheckboxChangeEvent, type CheckboxProps, type CheckboxRef} from 'antd';
import type {CheckboxGroupProps} from 'antd/es/checkbox/Group.js';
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

const checkboxPropMap = {
  value: {value: UiValues.any},
  checked: {value: UiValues.optionalBoolean},
  disabled: {value: UiValues.optionalBoolean},
};

const checkboxOptionalMap = {
  indeterminate: {value: UiValues.optionalBoolean},
  onChange: UiOptional.event,
};

const checkboxGroupPropMap = {
  options: {value: UiValues.any},
  value: {value: UiValues.optionalArray},
  disabled: {value: UiValues.optionalBoolean},
};

const checkboxGroupOptionalMap = {
  onChange: UiOptional.event,
};

const checkboxOmitKeys = new Set(['children', 'ref']);
const checkboxGroupOmitKeys = new Set(['children', 'ref']);

function resolveCheckboxElement(instance: CheckboxRef | null): Element | null {
  const el = resolveDefaultElement(instance);
  return el?.closest('.ant-checkbox-wrapper') ?? el;
}

export function UiCheckbox({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<CheckboxRef>(block, {
    resolveElement: resolveCheckboxElement,
  });
  const {value, checked, disabled} = useBlockProps(block, checkboxPropMap);
  const {
    optional: {indeterminate, onChange: emitOnChange},
    nativeProps,
  } = useUiOptional(block, checkboxOptionalMap);
  const [controlChecked, setChecked, , formField] = useUiFormControl(block, 'checked', checked);

  const handleChange = (event: CheckboxChangeEvent) => {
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
    indeterminate,
    disabled,
    onChange: handleChange,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: checkboxOmitKeys});

  return wrap(
    <Checkbox ref={ref} {...(mergedProps as CheckboxProps)}>
      {children.length ? renderChildren(children) : undefined}
    </Checkbox>
  );
}

export function UiCheckboxGroup({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<HTMLDivElement>(block);
  const {options: rawOptions, value, disabled} = useBlockProps(block, checkboxGroupPropMap);
  const {
    optional: {onChange: emitOnChange},
    nativeProps,
  } = useUiOptional(block, checkboxGroupOptionalMap);
  const [controlValue, setValue, , formField] = useUiFormControl(block, 'value', value);
  const options = useMemo(() => parseSelectOptions(rawOptions), [rawOptions]);

  const handleChange = (checkedValues: unknown[]) => {
    setValue(checkedValues);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(checkedValues);
    }
    if (emitOnChange) {
      emitUiEvent(block, 'onChange', 'change', {value: checkedValues});
    }
  };

  const groupStyle =
    !options?.length && children.length === 0
      ? {minWidth: 32, minHeight: 32, ...(style && typeof style === 'object' ? (style as object) : undefined)}
      : style;

  const shortcuts: Record<string, unknown> = {
    id: nativeProps?.id === undefined ? formField?.id : undefined,
    options: options as CheckboxGroupProps['options'],
    value: Array.isArray(controlValue) ? controlValue : [],
    disabled,
    onChange: handleChange,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {
    style: groupStyle,
    className,
    omitKeys: checkboxGroupOmitKeys,
  });

  return wrap(
    <Checkbox.Group ref={ref} {...(mergedProps as CheckboxGroupProps)}>
      <UiFormFieldContext.Provider value={null}>
        {children.length ? renderChildren(children) : undefined}
      </UiFormFieldContext.Provider>
    </Checkbox.Group>
  );
}

const checkboxOptional: Record<string, PropDesc> = {
  indeterminate: {name: 'indeterminate', type: 'toggle'},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'checkbox',
    icon: 'antd:check-square',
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
    optional: checkboxOptional,
    optionalSuggestions: ['indeterminate', 'onChange'],
    init: {'content': 'Checkbox', '@d-seal': true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiCheckbox}}
);

const checkboxGroupOptional: Record<string, PropDesc> = {
  onChange: {name: 'onChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'checkbox-group',
    icon: 'antd:check-square',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      selectOptionsProperty,
      {name: 'value', type: 'array', pinned: true},
      {name: 'disabled', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: checkboxGroupOptional,
    optionalSuggestions: ['onChange'],
    init: {
      '#order': ['option1', 'option2'],
      'option1': {'#is': 'ui:checkbox', 'content': 'Option 1', 'value': 'option1', '@d-seal': true},
      'option2': {'#is': 'ui:checkbox', 'content': 'Option 2', 'value': 'option2', '@d-seal': true},
    },
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiCheckboxGroup}}
);
