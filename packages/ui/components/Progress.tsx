import React from 'react';
import {Progress, type ProgressProps} from 'antd';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps} from '@ticlo/react';
import {UiValues} from '../util/UiValues.ts';
import {
  mergeUiProps,
  uiClassProperty,
  uiLeafAttributes,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {useUiOptional} from '../util/useUiOptional.ts';

const progressTypes = ['line', 'circle', 'dashboard'] as const;
const progressStatuses = ['normal', 'exception', 'active', 'success'] as const;
const progressLinecaps = ['round', 'butt', 'square'] as const;

const progressPropMap = {
  percent: {value: UiValues.optionalNumber},
  type: {value: UiValues.optionalSelect, options: progressTypes},
  status: {value: UiValues.optionalSelect, options: progressStatuses},
  showInfo: {value: UiValues.optionalBoolean},
  size: {value: UiValues.any},
};

const progressOptionalMap = {
  strokeColor: {value: UiValues.any},
  railColor: {value: UiValues.optionalString},
  strokeWidth: {value: UiValues.optionalNumber},
  strokeLinecap: {value: UiValues.optionalSelect, options: progressLinecaps},
  steps: {value: UiValues.any},
};

const progressOmitKeys = new Set(['children', 'ref']);

export function UiProgress({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp<HTMLDivElement>(block, {noChildren: true});
  const {percent, type, status, showInfo, size} = useBlockProps(block, progressPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, progressOptionalMap);

  const shortcuts: Record<string, unknown> = {
    percent,
    type: type as ProgressProps['type'],
    status: status as ProgressProps['status'],
    showInfo,
    strokeColor: opt.strokeColor,
    railColor: opt.railColor,
    strokeWidth: opt.strokeWidth,
    strokeLinecap: opt.strokeLinecap as ProgressProps['strokeLinecap'],
    size,
    steps: opt.steps,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: progressOmitKeys});

  return wrap(<Progress ref={ref} {...(mergedProps as ProgressProps)} />);
}

const progressOptional: Record<string, PropDesc> = {
  strokeColor: {name: 'strokeColor', type: 'color'},
  railColor: {name: 'railColor', type: 'color'},
  strokeWidth: {name: 'strokeWidth', type: 'number', min: 1, step: 1},
  strokeLinecap: {name: 'strokeLinecap', type: 'select', options: progressLinecaps},
  steps: {name: 'steps', type: 'any', types: ['number', 'object']},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'progress',
    icon: 'svg:bars-progress',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      {name: 'percent', type: 'number', default: 0, min: 0, max: 100},
      {name: 'type', type: 'select', options: progressTypes, default: 'line'},
      {name: 'status', type: 'select', options: progressStatuses},
      {name: 'showInfo', type: 'toggle', default: true},
      {name: 'size', type: 'any'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: progressOptional,
    optionalSuggestions: ['strokeColor', 'railColor', 'steps'],
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiProgress}}
);
