import React from 'react';
import {Spin, type SpinProps} from 'antd';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, renderChildren, useBlockProps} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {
  mergeUiProps,
  uiBlockSlot,
  uiClassProperty,
  uiCommonAttributes,
  uiCommonConfigs,
  uiNativePropsProperty,
  uiNodeSlot,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {useUiOptional} from '../util/useUiOptional.ts';

const spinSizes = ['small', 'medium', 'large'] as const;

const spinPropMap = {
  spinning: {value: UiValues.optionalBoolean},
  size: {value: UiValues.optionalSelect, options: spinSizes},
  description: {value: UiValues.any},
};

const spinOptionalMap = {
  delay: {value: UiValues.optionalNumber},
  percent: {value: UiValues.any},
  fullscreen: {value: UiValues.optionalBoolean},
  indicator: {value: UiValues.any},
};

const spinOmitKeys = new Set(['children', 'ref']);

export function UiSpin({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp(block);
  const {spinning, size, description} = useBlockProps(block, spinPropMap);
  const {
    optional: {delay, percent, fullscreen, indicator},
    nativeProps,
  } = useUiOptional(block, spinOptionalMap);

  const shortcuts: Record<string, unknown> = {
    spinning,
    size: size as SpinProps['size'],
    description: description !== undefined ? renderUiNode(description) : undefined,
    delay,
    percent,
    fullscreen,
    indicator: indicator !== undefined ? (renderUiNode(indicator) as SpinProps['indicator']) : undefined,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: spinOmitKeys});

  return wrap(
    <Spin ref={ref as React.Ref<any>} {...(mergedProps as SpinProps)}>
      {children.length ? renderChildren(children) : undefined}
    </Spin>
  );
}

const spinOptional: Record<string, PropDesc> = {
  delay: {name: 'delay', type: 'number', min: 0, step: 50},
  percent: {name: 'percent', type: 'any', types: ['number', 'string']},
  fullscreen: {name: 'fullscreen', type: 'toggle'},
  indicator: uiBlockSlot('indicator'),
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'spin',
    icon: 'antd:loading',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'spinning', type: 'toggle', default: true},
      {name: 'size', type: 'select', options: spinSizes},
      uiNodeSlot('description'),
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: spinOptional,
    optionalSuggestions: ['delay', 'percent', 'fullscreen', 'indicator'],
    init: {},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiSpin}}
);
