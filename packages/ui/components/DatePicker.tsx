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

const pickerKinds = ['date', 'week', 'month', 'quarter', 'year'] as const;
const pickerSizes = ['small', 'medium', 'large'] as const;
const pickerStatuses = ['error', 'warning'] as const;
const pickerVariants = ['outlined', 'borderless', 'filled', 'underlined'] as const;
const pickerPlacements = ['bottomLeft', 'bottomRight', 'topLeft', 'topRight'] as const;

const datePickerPropMap = {
  value: {value: UiValues.any},
  picker: {value: UiValues.optionalSelect, options: pickerKinds},
  showTime: {value: UiValues.any},
  format: {value: UiValues.optionalString},
  placeholder: {value: UiValues.optionalString},
  allowClear: {value: UiValues.optionalBoolean},
  disabled: {value: UiValues.optionalBoolean},
  size: {value: UiValues.optionalSelect, options: pickerSizes},
  minDate: {value: UiValues.any},
  maxDate: {value: UiValues.any},
  status: {value: UiValues.optionalSelect, options: pickerStatuses},
  variant: {value: UiValues.optionalSelect, options: pickerVariants},
  placement: {value: UiValues.optionalSelect, options: pickerPlacements},
  needConfirm: {value: UiValues.optionalBoolean},
  open: {value: UiValues.optionalBoolean},
};

const dateRangePickerPropMap = {
  value: {value: UiValues.any},
  picker: {value: UiValues.optionalSelect, options: pickerKinds},
  showTime: {value: UiValues.any},
  format: {value: UiValues.optionalString},
  allowEmpty: {value: UiValues.any},
  placeholder: {value: UiValues.optionalArray},
  allowClear: {value: UiValues.optionalBoolean},
  disabled: {value: UiValues.optionalBoolean},
  size: {value: UiValues.optionalSelect, options: pickerSizes},
  minDate: {value: UiValues.any},
  maxDate: {value: UiValues.any},
  status: {value: UiValues.optionalSelect, options: pickerStatuses},
  variant: {value: UiValues.optionalSelect, options: pickerVariants},
  placement: {value: UiValues.optionalSelect, options: pickerPlacements},
  needConfirm: {value: UiValues.optionalBoolean},
  open: {value: UiValues.optionalBoolean},
};

const pickerOmitKeys = new Set(['children', 'ref']);

const datePickerEvents = ['onChange', 'onOpenChange', 'onOk'] as const;
const dateRangePickerEvents = ['onChange', 'onCalendarChange', 'onOpenChange', 'onOk'] as const;

export function UiDatePicker({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp(block, {noChildren: true});
  const {
    value: rawValue,
    picker,
    showTime,
    format,
    placeholder,
    allowClear,
    disabled,
    size,
    minDate: rawMinDate,
    maxDate: rawMaxDate,
    status,
    variant,
    placement,
    needConfirm,
    open,
  } = useBlockProps(block, datePickerPropMap);
  const events = useUiEvents(block, datePickerEvents);

  const parsedValue = useMemo(() => (rawValue !== undefined ? parseLuxonDate(rawValue) : undefined), [rawValue]);
  const minDate = useMemo(() => parseLuxonDate(rawMinDate) ?? undefined, [rawMinDate]);
  const maxDate = useMemo(() => parseLuxonDate(rawMaxDate) ?? undefined, [rawMaxDate]);
  const [controlValue, setValue] = useControlValue(block, 'value', parsedValue);
  const [controlOpen, setOpen] = useControlValue(block, 'open', open);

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

  const handleOk = (date: DateTime) => {
    if (typeof nativeProps?.onOk === 'function') {
      nativeProps.onOk(date);
    }
    emitUiEvent(block, 'onOk', 'ok', {value: date && DateTime.isDateTime(date) && date.isValid ? date : null});
  };

  const shortcuts: Record<string, unknown> = {
    picker: picker as PickerProps<DateTime>['picker'],
    showTime: showTime as PickerProps<DateTime>['showTime'],
    format,
    placeholder,
    allowClear,
    disabled,
    size: size as SizeType | undefined,
    minDate,
    maxDate,
    status: status as PickerProps<DateTime>['status'],
    variant: variant as PickerProps<DateTime>['variant'],
    placement: placement as PickerProps<DateTime>['placement'],
    needConfirm,
    onChange: handleChange,
    onOpenChange: handleOpenChange,
    onOk: events.onOk ? handleOk : undefined,
  };
  if (controlValue !== undefined) {
    shortcuts.value = controlValue;
  }
  if (controlOpen !== undefined) {
    shortcuts.open = Boolean(controlOpen);
  }

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: pickerOmitKeys});

  return wrap(<LuxonDatePicker ref={ref} {...(mergedProps as PickerProps<DateTime>)} />);
}

function normalizeRangeTuple(dates: (DateTime | null)[] | null | undefined): [DateTime | null, DateTime | null] | null {
  if (!dates) return null;
  return [
    dates[0] && DateTime.isDateTime(dates[0]) && dates[0].isValid ? dates[0] : null,
    dates[1] && DateTime.isDateTime(dates[1]) && dates[1].isValid ? dates[1] : null,
  ];
}

export function UiDateRangePicker({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp(block, {noChildren: true});
  const {
    value: rawValue,
    picker,
    showTime,
    format,
    allowEmpty,
    placeholder,
    allowClear,
    disabled,
    size,
    minDate: rawMinDate,
    maxDate: rawMaxDate,
    status,
    variant,
    placement,
    needConfirm,
    open,
  } = useBlockProps(block, dateRangePickerPropMap);

  const parsedValue = useMemo(() => (rawValue !== undefined ? parseLuxonRange(rawValue) : undefined), [rawValue]);
  const minDate = useMemo(() => parseLuxonDate(rawMinDate) ?? undefined, [rawMinDate]);
  const maxDate = useMemo(() => parseLuxonDate(rawMaxDate) ?? undefined, [rawMaxDate]);
  const events = useUiEvents(block, dateRangePickerEvents);
  const [controlValue, setValue] = useControlValue(block, 'value', parsedValue);
  const [controlOpen, setOpen] = useControlValue(block, 'open', open);

  const handleChange = (dates: [DateTime | null, DateTime | null] | null, dateStrings: [string, string]) => {
    const nextRange = normalizeRangeTuple(dates);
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

  const handleCalendarChange = (
    dates: [DateTime | null, DateTime | null],
    dateStrings: [string, string],
    info: {range: 'start' | 'end'}
  ) => {
    if (typeof nativeProps?.onCalendarChange === 'function') {
      nativeProps.onCalendarChange(dates, dateStrings, info);
    }
    emitUiEvent(block, 'onCalendarChange', 'calendarChange', {
      value: normalizeRangeTuple(dates),
      text: dateStrings,
      range: info?.range,
    });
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

  const handleOk = (dates: [DateTime | null, DateTime | null]) => {
    if (typeof nativeProps?.onOk === 'function') {
      nativeProps.onOk(dates);
    }
    emitUiEvent(block, 'onOk', 'ok', {value: normalizeRangeTuple(dates)});
  };

  const shortcuts: Record<string, unknown> = {
    picker: picker as RangePickerProps<DateTime>['picker'],
    showTime: showTime as RangePickerProps<DateTime>['showTime'],
    format,
    allowEmpty: allowEmpty as RangePickerProps<DateTime>['allowEmpty'],
    placeholder: placeholder as RangePickerProps<DateTime>['placeholder'],
    allowClear,
    disabled,
    size: size as SizeType | undefined,
    minDate,
    maxDate,
    status: status as RangePickerProps<DateTime>['status'],
    variant: variant as RangePickerProps<DateTime>['variant'],
    placement: placement as RangePickerProps<DateTime>['placement'],
    needConfirm,
    onChange: handleChange,
    onCalendarChange: events.onCalendarChange ? handleCalendarChange : undefined,
    onOpenChange: handleOpenChange,
    onOk: events.onOk ? handleOk : undefined,
  };
  if (controlValue !== undefined) {
    shortcuts.value = controlValue;
  }
  if (controlOpen !== undefined) {
    shortcuts.open = Boolean(controlOpen);
  }

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: pickerOmitKeys});

  return wrap(<LuxonRangePicker ref={ref} {...(mergedProps as RangePickerProps<DateTime>)} />);
}

const commonDatePickerOptional: Record<string, PropDesc> = {
  minDate: {name: 'minDate', type: 'date'},
  maxDate: {name: 'maxDate', type: 'date'},
  status: {name: 'status', type: 'select', options: pickerStatuses},
  variant: {name: 'variant', type: 'select', options: pickerVariants},
  placement: {name: 'placement', type: 'select', options: pickerPlacements},
  needConfirm: {name: 'needConfirm', type: 'toggle'},
  open: {name: 'open', type: 'toggle'},
  show: uiShowProperty,
  hide: uiHideProperty,
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onOpenChange: {name: 'onOpenChange', type: 'event', readonly: true},
  onOk: {name: 'onOk', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  UiOpenFunction,
  {
    name: 'date-picker',
    icon: 'antd:calendar',
    mode: 'onCall',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'value', type: 'date', pinned: true},
      {name: 'picker', type: 'select', options: pickerKinds, default: 'date'},
      {name: 'showTime', type: 'any', types: ['toggle', 'object']},
      {name: 'format', type: 'string'},
      {name: 'placeholder', type: 'string'},
      {name: 'allowClear', type: 'toggle', default: true},
      {name: 'disabled', type: 'toggle'},
      {name: 'size', type: 'select', options: pickerSizes},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: {
      ...commonDatePickerOptional,
      textOutput: {name: 'textOutput', type: 'string', readonly: true},
    },
    optionalSuggestions: ['textOutput', 'onChange', 'status', 'variant'],
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiDatePicker}}
);

globalFunctions.addFactory(
  UiOpenFunction,
  {
    name: 'date-range-picker',
    icon: 'antd:calendar',
    mode: 'onCall',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'value', type: 'date-range', pinned: true},
      {name: 'picker', type: 'select', options: pickerKinds, default: 'date'},
      {name: 'showTime', type: 'any', types: ['toggle', 'object']},
      {name: 'format', type: 'string'},
      {name: 'allowClear', type: 'toggle', default: true},
      {name: 'disabled', type: 'toggle'},
      {name: 'size', type: 'select', options: pickerSizes},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: {
      ...commonDatePickerOptional,
      allowEmpty: {name: 'allowEmpty', type: 'any', types: ['toggle', 'array']},
      placeholder: {name: 'placeholder', type: 'array'},
      textOutput: {name: 'textOutput', type: 'array', readonly: true},
      onCalendarChange: {name: 'onCalendarChange', type: 'event', readonly: true},
    },
    optionalSuggestions: ['textOutput', 'allowEmpty', 'onChange', 'onCalendarChange'],
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiDateRangePicker}}
);
