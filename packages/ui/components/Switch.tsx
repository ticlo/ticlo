import React from 'react';
import {Switch} from 'antd';
import type {SwitchSize} from 'antd/es/switch/index.js';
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
import {useUiComp} from '../util/useUiComp.tsx';

const switchSizes = ['small', 'medium'] as const;

const switchPropMap = {
  checked: {value: UiValues.optionalBoolean},
  defaultChecked: {value: UiValues.optionalBoolean},
  disabled: {value: UiValues.optionalBoolean},
  loading: {value: UiValues.optionalBoolean},
  size: {value: UiValues.optionalSelect, options: switchSizes},
  checkedChildren: {value: UiValues.any},
  unCheckedChildren: {value: UiValues.any},
};

const switchOmitKeys = new Set(['children', 'ref']);

export function UiSwitch({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp<HTMLButtonElement>(block, {noChildren: true});
  const {checked, defaultChecked, disabled, loading, size, checkedChildren, unCheckedChildren} = useBlockProps(
    block,
    switchPropMap
  );

  const handleChange = (nextChecked: boolean, event: React.MouseEvent<HTMLButtonElement>) => {
    block.updateValue('output', nextChecked);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextChecked, event);
    }
    emitUiEvent(block, 'onChange', 'change', {
      checked: nextChecked,
      event: snapshotEvent(event),
    });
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
    defaultChecked,
    disabled,
    loading,
    size: size as SwitchSize | undefined,
    checkedChildren: checkedChildren !== undefined ? renderUiNode(checkedChildren) : undefined,
    unCheckedChildren: unCheckedChildren !== undefined ? renderUiNode(unCheckedChildren) : undefined,
    onChange: handleChange,
    onClick: handleClick,
  };
  if (checked !== undefined) {
    shortcuts.checked = checked;
  }

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: switchOmitKeys});
  if (checked === undefined) {
    delete mergedProps.checked;
  }

  return wrap(<Switch ref={ref} {...mergedProps} />);
}

const switchOptional: Record<string, PropDesc> = {
  checkedChildren: {name: 'checkedChildren', type: 'any'},
  unCheckedChildren: {name: 'unCheckedChildren', type: 'any'},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onClick: {name: 'onClick', type: 'event', readonly: true},
  props: uiNativePropsProperty,
  addons: uiAddonsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'switch',
    icon: '14^:sw',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'checked', type: 'toggle'},
      {name: 'defaultChecked', type: 'toggle'},
      {name: 'disabled', type: 'toggle'},
      {name: 'loading', type: 'toggle'},
      {name: 'size', type: 'select', options: switchSizes},
      {name: 'output', type: 'toggle', readonly: true, pinned: true},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: switchOptional,
    optionalSuggestions: ['onChange', 'checkedChildren', 'unCheckedChildren', 'addons'],
    init: {'@d-seal': true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiSwitch}}
);
