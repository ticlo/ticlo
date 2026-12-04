import React, {useMemo} from 'react';
import type {PickerProps} from 'antd/es/date-picker/generatePicker/index.js';
import type {RangePickerProps} from 'antd/es/date-picker/generatePicker/interface.js';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import {DateTime} from 'luxon';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues} from '../util/UiValues.ts';
import {emitUiEvent, useUiEvents} from '../util/UiEvent.ts';
import {LuxonDatePicker, LuxonRangePicker, parseLuxonDate, parseLuxonRange} from '../util/luxonPicker.ts';
import {
  UiOpenFunction,
  mergeUiProps,
  uiClassProperty,
  uiCommonAttributes,
  uiHideProperty,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiShowProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';

const timePickerSizes = ['small', 'medium', 'large'] as const;
const timePickerStatuses = ['error', 'warning'] as const;
const timePickerVariants = ['outlined', 'borderless', 'filled', 'underlined'] as const;
const timePickerPlacements = ['bottomLeft', 'bottomRight', 'topLeft', 'topRight'] as const;

const timePickerPropMap = {
  value: {value: UiValues.any},
  format: {value: UiValues.optionalString},
  use12Hours: {value: UiValues.optionalBoolean},
  hourStep: {value: UiValues.optionalNumber},
  minuteStep: {value: UiValues.optionalNumber},
  secondStep: {value: UiValues.optionalNumber},
  placeholder: {value: UiValues.optionalString},
  allowClear: {value: UiValues.optionalBoolean},
  disabled: {value: UiValues.optionalBoolean},
  size: {value: UiValues.optionalSelect, options: timePickerSizes},
  needConfirm: {value: UiValues.optionalBoolean},
  showNow: {value: UiValues.optionalBoolean},
  status: {value: UiValues.optionalSelect, options: timePickerStatuses},
  variant: {value: UiValues.optionalSelect, options: timePickerVariants},
  placement: {value: UiValues.optionalSelect, options: timePickerPlacements},
  open: {value: UiValues.optionalBoolean},
};

const timeRangePickerPropMap = {
  value: {value: UiValues.any},
  format: {value: UiValues.optionalString},
  use12Hours: {value: UiValues.optionalBoolean},
  hourStep: {value: UiValues.optionalNumber},
  minuteStep: {value: UiValues.optionalNumber},
  secondStep: {value: UiValues.optionalNumber},
  allowClear: {value: UiValues.optionalBoolean},
  disabled: {value: UiValues.optionalBoolean},
  size: {value: UiValues.optionalSelect, options: timePickerSizes},
  order: {value: UiValues.optionalBoolean},
  needConfirm: {value: UiValues.optionalBoolean},
  status: {value: UiValues.optionalSelect, options: timePickerStatuses},
  variant: {value: UiValues.optionalSelect, options: timePickerVariants},
  placement: {value: UiValues.optionalSelect, options: timePickerPlacements},
  open: {value: UiValues.optionalBoolean},
};

const timeOmitKeys = new Set(['children', 'ref', 'picker']);
const timePickerEvents = ['onChange', 'onOpenChange'] as const;

export function UiTimePicker({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp(block, {noChildren: true});
  const {
    value: rawValue,
    format,
    use12Hours,
    hourStep,
    minuteStep,
    secondStep,
    placeholder,
    allowClear,
    disabled,
    size,
    needConfirm,
    showNow,
    status,
    variant,
    placement,
    open,
  } = useBlockProps(block, timePickerPropMap);

  const parsedValue = useMemo(() => (rawValue !== undefined ? parseLuxonDate(rawValue) : undefined), [rawValue]);
  const [controlValue, setValue] = useControlValue(block, 'value', parsedValue);
  const [controlOpen, setOpen] = useControlValue(block, 'open', open);
  const events = useUiEvents(block, timePickerEvents);

  const handleChange = (date: DateTime | null, dateString: string | string[]) => {
    const nextDate = date && DateTime.isDateTime(date) && date.isValid ? date : null;
    const nextText = typeof dateString === 'string' ? dateString : (dateString?.[0] ?? '');
    setValue(nextDate);
    block.updateValue('textOutput', nextText);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(date, dateString);
    }
    if (events.onChange) {
      emitUiEvent(block, 'onChange', 'change', {value: nextDate, text: nextText});
    }
  };

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (typeof nativeProps?.onOpenChange === 'function') {
      nativeProps.onOpenChange(nextOpen);
    }
    if (events.onOpenChange) {
      emitUiEvent(block, 'onOpenChange', 'openChange', {open: nextOpen});
    }
  };

  const shortcuts: Record<string, unknown> = {
    picker: 'time',
    format,
    use12Hours,
    hourStep,
    minuteStep,
    secondStep,
    placeholder,
    allowClear,
    disabled,
    size: size as SizeType | undefined,
    needConfirm,
    showNow,
    status: status as PickerProps<DateTime>['status'],
    variant: variant as PickerProps<DateTime>['variant'],
    placement: placement as PickerProps<DateTime>['placement'],
    onChange: handleChange,
    onOpenChange: handleOpenChange,
  };
  if (controlValue !== undefined) {
    shortcuts.value = controlValue;
  }
  if (controlOpen !== undefined) {
    shortcuts.open = Boolean(controlOpen);
  }

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: timeOmitKeys});

  return wrap(<LuxonDatePicker ref={ref} {...(mergedProps as PickerProps<DateTime>)} picker="time" mode={undefined} />);
}

export function UiTimeRangePicker({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp(block, {noChildren: true});
  const {
    value: rawValue,
    format,
    use12Hours,
    hourStep,
    minuteStep,
    secondStep,
    allowClear,
    disabled,
    size,
    order,
    needConfirm,
    status,
    variant,
    placement,
    open,
  } = useBlockProps(block, timeRangePickerPropMap);

  const parsedValue = useMemo(() => (rawValue !== undefined ? parseLuxonRange(rawValue) : undefined), [rawValue]);
  const [controlValue, setValue] = useControlValue(block, 'value', parsedValue);
  const [controlOpen, setOpen] = useControlValue(block, 'open', open);
  const events = useUiEvents(block, timePickerEvents);

  const handleChange = (dates: [DateTime | null, DateTime | null] | null, dateStrings: [string, string]) => {
    const nextRange: [DateTime | null, DateTime | null] | null = dates
      ? [
          dates[0] && DateTime.isDateTime(dates[0]) && dates[0].isValid ? dates[0] : null,
          dates[1] && DateTime.isDateTime(dates[1]) && dates[1].isValid ? dates[1] : null,
        ]
      : null;
    const nextText = Array.isArray(dateStrings) ? dateStrings : ['', ''];
    setValue(nextRange);
    block.updateValue('textOutput', nextText);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(dates, dateStrings);
    }
    if (events.onChange) {
      emitUiEvent(block, 'onChange', 'change', {value: nextRange, text: nextText});
    }
  };

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (typeof nativeProps?.onOpenChange === 'function') {
      nativeProps.onOpenChange(nextOpen);
    }
    if (events.onOpenChange) {
      emitUiEvent(block, 'onOpenChange', 'openChange', {open: nextOpen});
    }
  };

  const shortcuts: Record<string, unknown> = {
    picker: 'time',
    format,
    use12Hours,
    hourStep,
    minuteStep,
    secondStep,
    allowClear,
    disabled,
    size: size as SizeType | undefined,
    order,
    needConfirm,
    status: status as RangePickerProps<DateTime>['status'],
    variant: variant as RangePickerProps<DateTime>['variant'],
    placement: placement as RangePickerProps<DateTime>['placement'],
    onChange: handleChange,
    onOpenChange: handleOpenChange,
  };
  if (controlValue !== undefined) {
    shortcuts.value = controlValue;
  }
  if (controlOpen !== undefined) {
    shortcuts.open = Boolean(controlOpen);
  }

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: timeOmitKeys});

  return wrap(<LuxonRangePicker ref={ref} {...(mergedProps as RangePickerProps<DateTime>)} picker="time" />);
}

const commonTimeOptional: Record<string, PropDesc> = {
  needConfirm: {name: 'needConfirm', type: 'toggle'},
  status: {name: 'status', type: 'select', options: timePickerStatuses},
  variant: {name: 'variant', type: 'select', options: timePickerVariants},
  placement: {name: 'placement', type: 'select', options: timePickerPlacements},
  open: {name: 'open', type: 'toggle'},
  show: uiShowProperty,
  hide: uiHideProperty,
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onOpenChange: {name: 'onOpenChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  UiOpenFunction,
  {
    name: 'time-picker',
    icon: 'antd:clock-circle',
    mode: 'onCall',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'value', type: 'date', pinned: true},
      {name: 'format', type: 'string'},
      {name: 'use12Hours', type: 'toggle'},
      {name: 'hourStep', type: 'number', min: 1, step: 1},
      {name: 'minuteStep', type: 'number', min: 1, step: 1},
      {name: 'secondStep', type: 'number', min: 1, step: 1},
      {name: 'placeholder', type: 'string'},
      {name: 'allowClear', type: 'toggle', default: true},
      {name: 'disabled', type: 'toggle'},
      {name: 'size', type: 'select', options: timePickerSizes},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: {
      ...commonTimeOptional,
      showNow: {name: 'showNow', type: 'toggle', default: true},
      textOutput: {name: 'textOutput', type: 'string', readonly: true},
    },
    optionalSuggestions: ['textOutput', 'onChange', 'status'],
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiTimePicker}}
);

globalFunctions.addFactory(
  UiOpenFunction,
  {
    name: 'time-range-picker',
    icon: 'antd:clock-circle',
    mode: 'onCall',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'value', type: 'date-range', pinned: true},
      {name: 'format', type: 'string'},
      {name: 'use12Hours', type: 'toggle'},
      {name: 'hourStep', type: 'number', min: 1, step: 1},
      {name: 'minuteStep', type: 'number', min: 1, step: 1},
      {name: 'secondStep', type: 'number', min: 1, step: 1},
      {name: 'allowClear', type: 'toggle', default: true},
      {name: 'disabled', type: 'toggle'},
      {name: 'size', type: 'select', options: timePickerSizes},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: {
      ...commonTimeOptional,
      order: {name: 'order', type: 'toggle', default: true},
      textOutput: {name: 'textOutput', type: 'array', readonly: true},
    },
    optionalSuggestions: ['textOutput', 'order', 'onChange'],
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiTimeRangePicker}}
);
