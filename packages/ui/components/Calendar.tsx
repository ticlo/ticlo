import React, {useMemo} from 'react';
import type {CalendarMode, CalendarProps, SelectInfo} from 'antd/es/calendar/generateCalendar.js';
import type {DateTime} from 'luxon';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues} from '../util/UiValues.ts';
import {emitUiEvent} from '../util/UiEvent.ts';
import {LuxonCalendar, parseLuxonDate, parseLuxonRange} from '../util/luxonPicker.ts';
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

const calendarModes = ['month', 'year'] as const;

const calendarPropMap = {
  value: {value: UiValues.any},
  mode: {value: UiValues.optionalSelect, options: calendarModes},
  fullscreen: {value: UiValues.optionalBoolean},
  validRange: {value: UiValues.any},
};

const calendarOmitKeys = new Set(['children', 'ref']);

export function UiCalendar({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp(block, {noChildren: true});
  const {value: rawValue, mode, fullscreen, validRange: rawValidRange} = useBlockProps(block, calendarPropMap);

  const parsedValue = useMemo(() => parseLuxonDate(rawValue) ?? undefined, [rawValue]);
  const validRange = useMemo(() => {
    const pair = parseLuxonRange(rawValidRange);
    return pair && pair[0] && pair[1] ? ([pair[0], pair[1]] as [DateTime, DateTime]) : undefined;
  }, [rawValidRange]);

  const [controlValue, setLocalValue] = useControlValue(block, 'value', parsedValue);
  const [controlMode, setLocalMode] = useControlValue(block, 'mode', mode, {outputName: 'modeOutput'});

  const handleChange = (date: DateTime) => {
    setLocalValue(date);
    block.updateValue('#output', date);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(date);
    }
    emitUiEvent(block, 'onChange', 'change', {value: date});
  };

  const handleSelect = (date: DateTime, info: SelectInfo) => {
    block.updateValue('#output', date);
    if (typeof nativeProps?.onSelect === 'function') {
      nativeProps.onSelect(date, info);
    }
    emitUiEvent(block, 'onSelect', 'select', {value: date, source: info?.source});
  };

  const handlePanelChange = (date: DateTime, nextMode: CalendarMode) => {
    setLocalValue(date);
    setLocalMode(nextMode);
    block.updateValue('#output', date);
    block.updateValue('modeOutput', nextMode);
    if (typeof nativeProps?.onPanelChange === 'function') {
      nativeProps.onPanelChange(date, nextMode);
    }
    emitUiEvent(block, 'onPanelChange', 'panelChange', {value: date, mode: nextMode});
  };

  const shortcuts: Record<string, unknown> = {
    mode: controlMode as CalendarMode | undefined,
    fullscreen,
    validRange,
    onChange: handleChange,
    onSelect: handleSelect,
    onPanelChange: handlePanelChange,
  };
  if (controlValue) {
    shortcuts.value = controlValue;
  }

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: calendarOmitKeys});

  return wrap(<LuxonCalendar ref={ref} {...(mergedProps as CalendarProps<DateTime>)} />);
}

const calendarOptional: Record<string, PropDesc> = {
  validRange: {name: 'validRange', type: 'date-range'},
  modeOutput: {name: 'modeOutput', type: 'string', readonly: true},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onSelect: {name: 'onSelect', type: 'event', readonly: true},
  onPanelChange: {name: 'onPanelChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
  addons: uiAddonsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'calendar',
    icon: 'antd:calendar',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'value', type: 'date'},
      {name: 'mode', type: 'select', options: calendarModes, default: 'month'},
      {name: 'fullscreen', type: 'toggle', default: true},
      uiStyleProperty,
      uiClassProperty,
      {name: '#output', type: 'date', readonly: true, pinned: true},
    ],
    optional: calendarOptional,
    optionalSuggestions: ['validRange', 'modeOutput', 'onChange', 'onSelect', 'onPanelChange', 'addons'],
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiCalendar}}
);
