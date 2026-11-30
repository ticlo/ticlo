import React from 'react';
import {Statistic, type StatisticProps} from 'antd';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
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

const statisticPropMap = {
  title: {value: UiValues.any},
  value: {value: UiValues.optionalStrOrNum},
  precision: {value: UiValues.optionalNumber},
  prefix: {value: UiValues.any},
  suffix: {value: UiValues.any},
  loading: {value: UiValues.optionalBoolean},
  groupSeparator: {value: UiValues.optionalString},
  decimalSeparator: {value: UiValues.optionalString},
};

const statisticOmitKeys = new Set(['children', 'ref']);

export function UiStatistic({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp(block, {noChildren: true});
  const {title, value, precision, prefix, suffix, loading, groupSeparator, decimalSeparator} = useBlockProps(
    block,
    statisticPropMap
  );

  const shortcuts: Record<string, unknown> = {
    title: title !== undefined ? renderUiNode(title) : undefined,
    value,
    precision,
    prefix: prefix !== undefined ? renderUiNode(prefix) : undefined,
    suffix: suffix !== undefined ? renderUiNode(suffix) : undefined,
    loading,
    groupSeparator,
    decimalSeparator,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: statisticOmitKeys});

  return wrap(<Statistic ref={ref as React.Ref<any>} {...(mergedProps as StatisticProps)} />);
}

const statisticOptional: Record<string, PropDesc> = {
  precision: {name: 'precision', type: 'number', min: 0, step: 1},
  prefix: {name: 'prefix', type: 'any'},
  suffix: {name: 'suffix', type: 'any'},
  loading: {name: 'loading', type: 'toggle'},
  groupSeparator: {name: 'groupSeparator', type: 'string'},
  decimalSeparator: {name: 'decimalSeparator', type: 'string'},
  props: uiNativePropsProperty,
  addons: uiAddonsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'statistic',
    icon: 'antd:stock',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'title', type: 'any'},
      {name: 'value', type: 'any', types: ['number', 'string']},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: statisticOptional,
    optionalSuggestions: ['precision', 'prefix', 'suffix', 'loading', 'addons'],
    init: {'@d-seal': true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiStatistic}}
);
