import React from 'react';
import {Switch} from 'antd';
import type {SwitchSize} from 'antd/es/switch/index.js';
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
import {useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';

const switchSizes = ['small', 'medium'] as const;

const switchPropMap = {
  checked: {value: UiValues.optionalBoolean},
  disabled: {value: UiValues.optionalBoolean},
  loading: {value: UiValues.optionalBoolean},
  size: {value: UiValues.optionalSelect, options: switchSizes},
  checkedChildren: {value: UiValues.any},
  unCheckedChildren: {value: UiValues.any},
};

const switchOptionalMap = {
  onChange: UiOptional.event,
  onClick: UiOptional.event,
};

const switchOmitKeys = new Set(['children', 'ref']);

export function UiSwitch({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp<HTMLButtonElement>(block, {noChildren: true});
  const {checked, disabled, loading, size, checkedChildren, unCheckedChildren} = useBlockProps(block, switchPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, switchOptionalMap);
  const [controlChecked, setChecked, , formField] = useUiFormControl(block, 'checked', checked);

  const handleChange = (nextChecked: boolean, event: React.MouseEvent<HTMLButtonElement>) => {
    setChecked(nextChecked);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextChecked, event);
    }
    if (opt.onChange) {
      emitUiEvent(block, 'onChange', 'change', {
        checked: nextChecked,
        event: snapshotEvent(event),
      });
    }
  };

  const handleClick = (nextChecked: boolean, event: React.MouseEvent<HTMLButtonElement>) => {
    if (typeof nativeProps?.onClick === 'function') {
      nativeProps.onClick(nextChecked, event);
    }
    emitUiEvent(block, 'onClick', 'click', {
      checked: nextChecked,
      event: snapshotEvent(event),
    });
  };

  const shortcuts: Record<string, unknown> = {
    id: nativeProps?.id === undefined ? formField?.id : undefined,
    checked: Boolean(controlChecked),
    disabled,
    loading,
    size: size as SwitchSize | undefined,
    checkedChildren: checkedChildren !== undefined ? renderUiNode(checkedChildren) : undefined,
    unCheckedChildren: unCheckedChildren !== undefined ? renderUiNode(unCheckedChildren) : undefined,
    onChange: handleChange,
    onClick: opt.onClick ? handleClick : undefined,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: switchOmitKeys});

  return wrap(<Switch ref={ref} {...mergedProps} />);
}

const switchOptional: Record<string, PropDesc> = {
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onClick: {name: 'onClick', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'switch',
    icon: 'svg:toggle-on',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      {name: 'checked', type: 'toggle', pinned: true},
      {name: 'disabled', type: 'toggle'},
      {name: 'loading', type: 'toggle'},
      {name: 'size', type: 'select', options: switchSizes},
      uiNodeSlot('checkedChildren'),
      uiNodeSlot('unCheckedChildren'),
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: switchOptional,
    optionalSuggestions: ['onChange'],
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiSwitch}}
);
