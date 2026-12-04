import React, {useMemo} from 'react';
import type {CalendarMode, CalendarProps, SelectInfo} from 'antd/es/calendar/generateCalendar.js';
import type {DateTime} from 'luxon';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues} from '../util/UiValues.ts';
import {emitUiEvent, useUiEvents} from '../util/UiEvent.ts';
import {LuxonCalendar, parseLuxonDate, parseLuxonRange} from '../util/luxonPicker.ts';
import {
  mergeUiProps,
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

const calendarEvents = ['onChange', 'onSelect', 'onPanelChange'] as const;

export function UiCalendar({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp(block, {noChildren: true});
  const {value: rawValue, mode, fullscreen, validRange: rawValidRange} = useBlockProps(block, calendarPropMap);
  const events = useUiEvents(block, calendarEvents);

  const parsedValue = useMemo(() => parseLuxonDate(rawValue) ?? undefined, [rawValue]);
  const validRange = useMemo(() => {
    const pair = parseLuxonRange(rawValidRange);
    return pair && pair[0] && pair[1] ? ([pair[0], pair[1]] as [DateTime, DateTime]) : undefined;
  }, [rawValidRange]);

  const [controlValue, setValue] = useControlValue(block, 'value', parsedValue);
  const [controlMode, setMode] = useControlValue(block, 'mode', mode, {outputName: 'modeOutput'});

  const handleChange = (date: DateTime) => {
    setValue(date);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(date);
    }
    if (events.onChange) {
      emitUiEvent(block, 'onChange', 'change', {value: date});
    }
  };

  const handleSelect = (date: DateTime, info: SelectInfo) => {
    setValue(date);
    if (typeof nativeProps?.onSelect === 'function') {
      nativeProps.onSelect(date, info);
    }
    if (events.onSelect) {
      emitUiEvent(block, 'onSelect', 'select', {value: date, source: info?.source});
    }
  };

  const handlePanelChange = (date: DateTime, nextMode: CalendarMode) => {
    setValue(date);
    setMode(nextMode);
    block.updateValue('modeOutput', nextMode);
    if (typeof nativeProps?.onPanelChange === 'function') {
      nativeProps.onPanelChange(date, nextMode);
    }
    if (events.onPanelChange) {
      emitUiEvent(block, 'onPanelChange', 'panelChange', {value: date, mode: nextMode});
    }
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
      {name: 'value', type: 'date', pinned: true},
      {name: 'mode', type: 'select', options: calendarModes, default: 'month'},
      {name: 'fullscreen', type: 'toggle', default: true},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: calendarOptional,
    optionalSuggestions: ['validRange', 'modeOutput', 'onChange', 'onSelect', 'onPanelChange'],
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiCalendar}}
);
