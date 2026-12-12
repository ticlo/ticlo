import React, {useMemo} from 'react';
import type {PickerProps} from 'antd/es/date-picker/generatePicker/index.js';
import type {RangePickerProps} from 'antd/es/date-picker/generatePicker/interface.js';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import {DateTime} from 'luxon';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps} from '@ticlo/react';
import {useUiFormControl} from '../util/formField.tsx';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent} from '../util/UiEvent.ts';
import {LuxonDatePicker, LuxonRangePicker, parseLuxonDate, parseLuxonRange} from '../util/luxonPicker.ts';
import {
  UiOptionalOpenFunction,
  mergeUiProps,
  uiClassProperty,
  uiLeafAttributes,
  uiHideProperty,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiNodeSlot,
  uiShowProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useOptionalControlValue, useUiOptional} from '../util/useUiOptional.ts';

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
};

const dateRangePickerPropMap = {
  value: {value: UiValues.any},
  picker: {value: UiValues.optionalSelect, options: pickerKinds},
  showTime: {value: UiValues.any},
  format: {value: UiValues.optionalString},
  allowClear: {value: UiValues.optionalBoolean},
  disabled: {value: UiValues.optionalBoolean},
  size: {value: UiValues.optionalSelect, options: pickerSizes},
};

const commonDatePickerOptionalMap = {
  minDate: {value: UiValues.any},
  maxDate: {value: UiValues.any},
  status: {value: UiValues.optionalSelect, options: pickerStatuses},
  variant: {value: UiValues.optionalSelect, options: pickerVariants},
  placement: {value: UiValues.optionalSelect, options: pickerPlacements},
  suffix: {value: UiValues.any},
  needConfirm: {value: UiValues.optionalBoolean},
  open: {value: UiValues.optionalBoolean},
  textOutput: UiOptional.output,
  onChange: UiOptional.event,
  onOpenChange: UiOptional.event,
  onOk: UiOptional.event,
};

const dateRangePickerOptionalMap = {
  ...commonDatePickerOptionalMap,
  allowEmpty: {value: UiValues.any},
  placeholder: {value: UiValues.optionalArray},
  onCalendarChange: UiOptional.event,
};

const pickerOmitKeys = new Set(['children', 'ref']);

export function UiDatePicker({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp(block, {noChildren: true});
  const {
    value: rawValue,
    picker,
    showTime,
    format,
    placeholder,
    allowClear,
    disabled,
    size,
  } = useBlockProps(block, datePickerPropMap);
  const {optional: opt, nativeProps, enabled} = useUiOptional(block, commonDatePickerOptionalMap);
  const hasOpen = enabled.has('open');

  const parsedValue = useMemo(() => (rawValue !== undefined ? parseLuxonDate(rawValue) : undefined), [rawValue]);
  const minDate = useMemo(() => parseLuxonDate(opt.minDate) ?? undefined, [opt.minDate]);
  const maxDate = useMemo(() => parseLuxonDate(opt.maxDate) ?? undefined, [opt.maxDate]);
  const [controlValue, setValue, , formField] = useUiFormControl(block, 'value', parsedValue, {
    parse: parseLuxonDate,
  });
  const [controlOpen, setOpen] = useOptionalControlValue(block, 'open', opt.open, {enabled: hasOpen});

  const handleChange = (date: DateTime | null, dateString: string | string[]) => {
    const nextDate = date && DateTime.isDateTime(date) && date.isValid ? date : null;
    const nextText = typeof dateString === 'string' ? dateString : (dateString?.[0] ?? '');
    setValue(nextDate);
    if (opt.textOutput) {
      block.updateValue('textOutput', nextText);
    }
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(date, dateString);
    }
    if (opt.onChange) {
      emitUiEvent(block, 'onChange', 'change', {value: nextDate, text: nextText});
    }
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (hasOpen) setOpen(nextOpen);
    if (typeof nativeProps?.onOpenChange === 'function') {
      nativeProps.onOpenChange(nextOpen);
    }
    if (opt.onOpenChange) {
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
    id: nativeProps?.id === undefined ? formField?.id : undefined,
    picker: picker as PickerProps<DateTime>['picker'],
    showTime: showTime as PickerProps<DateTime>['showTime'],
    format,
    placeholder,
    allowClear,
    disabled,
    size: size as SizeType | undefined,
    minDate,
    maxDate,
    status: opt.status as PickerProps<DateTime>['status'],
    variant: opt.variant as PickerProps<DateTime>['variant'],
    placement: opt.placement as PickerProps<DateTime>['placement'],
    suffix: opt.suffix !== undefined ? renderUiNode(opt.suffix) : undefined,
    needConfirm: opt.needConfirm,
    onChange: handleChange,
    onOpenChange: hasOpen || opt.onOpenChange ? handleOpenChange : undefined,
    onOk: opt.onOk ? handleOk : undefined,
  };
  if (controlValue !== undefined) {
    shortcuts.value = controlValue;
  } else if (formField) {
    shortcuts.value = null;
  }
  if (hasOpen && controlOpen !== undefined) {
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
  const {style, className, ref, wrap} = useUiComp(block, {noChildren: true});
  const {
    value: rawValue,
    picker,
    showTime,
    format,
    allowClear,
    disabled,
    size,
  } = useBlockProps(block, dateRangePickerPropMap);
  const {optional: opt, nativeProps, enabled} = useUiOptional(block, dateRangePickerOptionalMap);
  const hasOpen = enabled.has('open');

  const parsedValue = useMemo(() => (rawValue !== undefined ? parseLuxonRange(rawValue) : undefined), [rawValue]);
  const minDate = useMemo(() => parseLuxonDate(opt.minDate) ?? undefined, [opt.minDate]);
  const maxDate = useMemo(() => parseLuxonDate(opt.maxDate) ?? undefined, [opt.maxDate]);
  const [controlValue, setValue, , formField] = useUiFormControl(block, 'value', parsedValue, {
    parse: parseLuxonRange,
  });
  const [controlOpen, setOpen] = useOptionalControlValue(block, 'open', opt.open, {enabled: hasOpen});

  const handleChange = (dates: [DateTime | null, DateTime | null] | null, dateStrings: [string, string]) => {
    const nextRange = normalizeRangeTuple(dates);
    const nextText = Array.isArray(dateStrings) ? dateStrings : ['', ''];
    setValue(nextRange);
    if (opt.textOutput) {
      block.updateValue('textOutput', nextText);
    }
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(dates, dateStrings);
    }
    if (opt.onChange) {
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
    if (hasOpen) setOpen(nextOpen);
    if (typeof nativeProps?.onOpenChange === 'function') {
      nativeProps.onOpenChange(nextOpen);
    }
    if (opt.onOpenChange) {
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
    id: nativeProps?.id === undefined ? formField?.id : undefined,
    picker: picker as RangePickerProps<DateTime>['picker'],
    showTime: showTime as RangePickerProps<DateTime>['showTime'],
    format,
    allowEmpty: opt.allowEmpty as RangePickerProps<DateTime>['allowEmpty'],
    placeholder: opt.placeholder as RangePickerProps<DateTime>['placeholder'],
    allowClear,
    disabled,
    size: size as SizeType | undefined,
    minDate,
    maxDate,
    status: opt.status as RangePickerProps<DateTime>['status'],
    variant: opt.variant as RangePickerProps<DateTime>['variant'],
    placement: opt.placement as RangePickerProps<DateTime>['placement'],
    suffix: opt.suffix !== undefined ? renderUiNode(opt.suffix) : undefined,
    needConfirm: opt.needConfirm,
    onChange: handleChange,
    onCalendarChange: opt.onCalendarChange ? handleCalendarChange : undefined,
    onOpenChange: hasOpen || opt.onOpenChange ? handleOpenChange : undefined,
    onOk: opt.onOk ? handleOk : undefined,
  };
  if (controlValue !== undefined) {
    shortcuts.value = controlValue;
  } else if (formField) {
    shortcuts.value = null;
  }
  if (hasOpen && controlOpen !== undefined) {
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
  suffix: uiNodeSlot('suffix'),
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
  UiOptionalOpenFunction,
  {
    name: 'date-picker',
    icon: 'antd:calendar',
    mode: 'onCall',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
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
  UiOptionalOpenFunction,
  {
    name: 'date-range-picker',
    icon: 'antd:calendar',
    mode: 'onCall',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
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
