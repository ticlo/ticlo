import React, {useMemo} from 'react';
import {Checkbox, type CheckboxChangeEvent, type CheckboxProps, type CheckboxRef} from 'antd';
import type {CheckboxGroupProps} from 'antd/es/checkbox/Group.js';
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

const checkboxPropMap = {
  value: {value: UiValues.any},
  checked: {value: UiValues.optionalBoolean},
  indeterminate: {value: UiValues.optionalBoolean},
  disabled: {value: UiValues.optionalBoolean},
};

const checkboxGroupPropMap = {
  options: {value: UiValues.any},
  value: {value: UiValues.optionalArray},
  disabled: {value: UiValues.optionalBoolean},
};

const checkboxOmitKeys = new Set(['children', 'ref']);
const checkboxGroupOmitKeys = new Set(['children', 'ref']);

function resolveCheckboxElement(instance: CheckboxRef | null): Element | null {
  const el = resolveDefaultElement(instance);
  return el?.closest('.ant-checkbox-wrapper') ?? el;
}

export function UiCheckbox({block}: {block: Block}) {
  const {style, className, nativeProps, children, ref, wrap} = useUiComp<CheckboxRef>(block, {
    resolveElement: resolveCheckboxElement,
  });
  const {value, checked, indeterminate, disabled} = useBlockProps(block, checkboxPropMap);
  const [controlChecked, setLocalChecked] = useControlValue(block, 'checked', checked);

  const handleChange = (event: CheckboxChangeEvent) => {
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
  const {style, className, nativeProps, children, ref, wrap} = useUiComp<HTMLDivElement>(block);
  const {options: rawOptions, value, disabled} = useBlockProps(block, checkboxGroupPropMap);
  const [controlValue, setLocalValue] = useControlValue(block, 'value', value);
  const options = useMemo(() => parseSelectOptions(rawOptions), [rawOptions]);

  const handleChange = (checkedValues: unknown[]) => {
    setLocalValue(checkedValues);
    block.updateValue('#output', checkedValues);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(checkedValues);
    }
    emitUiEvent(block, 'onChange', 'change', {value: checkedValues});
  };

  const groupStyle =
    !options?.length && children.length === 0
      ? {minWidth: 32, minHeight: 32, ...(style && typeof style === 'object' ? (style as object) : undefined)}
      : style;

  const shortcuts: Record<string, unknown> = {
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
      {children.length ? renderChildren(children) : undefined}
    </Checkbox.Group>
  );
}

const checkboxOptional: Record<string, PropDesc> = {
  indeterminate: {name: 'indeterminate', type: 'toggle'},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
  addons: uiAddonsProperty,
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
      {name: 'checked', type: 'toggle'},
      {name: 'disabled', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
      {name: '#output', type: 'toggle', readonly: true, pinned: true},
    ],
    optional: checkboxOptional,
    optionalSuggestions: ['indeterminate', 'onChange', 'addons'],
    init: {'content': 'Checkbox', '@d-seal': true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiCheckbox}}
);

const checkboxGroupOptional: Record<string, PropDesc> = {
  onChange: {name: 'onChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
  addons: uiAddonsProperty,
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
      {name: 'value', type: 'array'},
      {name: 'disabled', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
      {name: '#output', type: 'array', readonly: true, pinned: true},
    ],
    optional: checkboxGroupOptional,
    optionalSuggestions: ['onChange', 'addons'],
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
