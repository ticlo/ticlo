import React from 'react';
import {Statistic, type StatisticProps} from 'antd';
import type {StatisticTimerProps, TimerType} from 'antd/es/statistic/Timer.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent, useUiEvents} from '../util/UiEvent.ts';
import {
  mergeUiProps,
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
    optionalSuggestions: ['precision', 'prefix', 'suffix', 'loading'],
    init: {title: 'Statistic', value: 0},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiStatistic}}
);

const timerTypes = ['countdown', 'countup'] as const;

const statisticTimerPropMap = {
  type: {value: UiValues.optionalSelect, options: timerTypes},
  title: {value: UiValues.any},
  value: {value: UiValues.any},
  format: {value: UiValues.optionalString},
  prefix: {value: UiValues.any},
  suffix: {value: UiValues.any},
};

const timerOmitKeys = new Set(['children', 'ref', 'style', 'className']);

function resolveTimerValue(value: unknown): number | string | undefined {
  if (typeof value === 'number' || typeof value === 'string') return value;
  if (value && typeof value === 'object' && typeof (value as {toMillis?: () => number}).toMillis === 'function') {
    return (value as {toMillis: () => number}).toMillis();
  }
  return undefined;
}

const statisticTimerEvents = ['onFinish', 'onChange'] as const;

export function UiStatisticTimer({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp<HTMLDivElement>(block, {noChildren: true});
  const {type, title, value, format, prefix, suffix} = useBlockProps(block, statisticTimerPropMap);
  const events = useUiEvents(block, statisticTimerEvents);

  const handleFinish = () => {
    if (typeof nativeProps?.onFinish === 'function') {
      nativeProps.onFinish();
    }
    emitUiEvent(block, 'onFinish', 'finish', {});
  };

  const handleChange = (nextValue?: string | number) => {
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextValue);
    }
    emitUiEvent(block, 'onChange', 'change', {value: nextValue});
  };

  const shortcuts: Record<string, unknown> = {
    type: (type as TimerType | undefined) ?? 'countdown',
    title: title !== undefined ? renderUiNode(title) : undefined,
    value: resolveTimerValue(value),
    format,
    prefix: prefix !== undefined ? renderUiNode(prefix) : undefined,
    suffix: suffix !== undefined ? renderUiNode(suffix) : undefined,
    onFinish: events.onFinish ? handleFinish : undefined,
    onChange: events.onChange ? handleChange : undefined,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {omitKeys: timerOmitKeys});
  const wrapperClass = [nativeProps?.className, className].filter(Boolean).join(' ') || undefined;
  const wrapperStyle =
    nativeProps?.style || style
      ? ({...(nativeProps?.style as React.CSSProperties), ...(style as React.CSSProperties)} as React.CSSProperties)
      : undefined;

  return wrap(
    <div ref={ref} style={wrapperStyle} className={wrapperClass}>
      <Statistic.Timer {...(mergedProps as unknown as StatisticTimerProps)} />
    </div>
  );
}

globalFunctions.addFactory(
  null,
  {
    name: 'statistic-timer',
    icon: '^:tmr',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'type', type: 'select', options: timerTypes, default: 'countdown'},
      {name: 'title', type: 'any'},
      {name: 'value', type: 'any', types: ['number', 'string', 'date']},
      {name: 'format', type: 'string'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: {
      prefix: {name: 'prefix', type: 'any'},
      suffix: {name: 'suffix', type: 'any'},
      onFinish: {name: 'onFinish', type: 'event', readonly: true},
      onChange: {name: 'onChange', type: 'event', readonly: true},
      props: uiNativePropsProperty,
    },
    optionalSuggestions: ['prefix', 'suffix', 'onFinish', 'onChange'],
    init: {title: 'Timer'},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiStatisticTimer}}
);
