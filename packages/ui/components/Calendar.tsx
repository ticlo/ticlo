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
  uiClassProperty,
  uiLeafAttributes,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';

const calendarModes = ['month', 'year'] as const;

const calendarPropMap = {
  value: {value: UiValues.any},
  mode: {value: UiValues.optionalSelect, options: calendarModes},
  fullscreen: {value: UiValues.optionalBoolean},
};

const calendarOptionalMap = {
  validRange: {value: UiValues.any},
  modeOutput: UiOptional.output,
  onChange: UiOptional.event,
  onSelect: UiOptional.event,
  onPanelChange: UiOptional.event,
};

const calendarOmitKeys = new Set(['children', 'ref']);

export function UiCalendar({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp(block, {noChildren: true});
  const {value: rawValue, mode, fullscreen} = useBlockProps(block, calendarPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, calendarOptionalMap);

  const parsedValue = useMemo(() => parseLuxonDate(rawValue) ?? undefined, [rawValue]);
  const validRange = useMemo(() => {
    const pair = parseLuxonRange(opt.validRange);
    return pair && pair[0] && pair[1] ? ([pair[0], pair[1]] as [DateTime, DateTime]) : undefined;
  }, [opt.validRange]);

  const [controlValue, setValue] = useControlValue(block, 'value', parsedValue);
  const [controlMode, setMode] = useControlValue(block, 'mode', mode, {
    outputName: opt.modeOutput ? 'modeOutput' : false,
  });

  const handleChange = (date: DateTime) => {
    setValue(date);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(date);
    }
    if (opt.onChange) {
      emitUiEvent(block, 'onChange', 'change', {value: date});
    }
  };

  const handleSelect = (date: DateTime, info: SelectInfo) => {
    setValue(date);
    if (typeof nativeProps?.onSelect === 'function') {
      nativeProps.onSelect(date, info);
    }
    if (opt.onSelect) {
      emitUiEvent(block, 'onSelect', 'select', {value: date, source: info?.source});
    }
  };

  const handlePanelChange = (date: DateTime, nextMode: CalendarMode) => {
    setValue(date);
    setMode(nextMode);
    if (opt.modeOutput) {
      block.updateValue('modeOutput', nextMode);
    }
    if (typeof nativeProps?.onPanelChange === 'function') {
      nativeProps.onPanelChange(date, nextMode);
    }
    if (opt.onPanelChange) {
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
    attributes: uiLeafAttributes,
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
