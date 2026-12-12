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
};

const commonTimeOptionalMap = {
  needConfirm: {value: UiValues.optionalBoolean},
  status: {value: UiValues.optionalSelect, options: timePickerStatuses},
  variant: {value: UiValues.optionalSelect, options: timePickerVariants},
  placement: {value: UiValues.optionalSelect, options: timePickerPlacements},
  suffix: {value: UiValues.any},
  open: {value: UiValues.optionalBoolean},
  textOutput: UiOptional.output,
  onChange: UiOptional.event,
  onOpenChange: UiOptional.event,
};

const timePickerOptionalMap = {
  ...commonTimeOptionalMap,
  showNow: {value: UiValues.optionalBoolean},
};

const timeRangePickerOptionalMap = {
  ...commonTimeOptionalMap,
  order: {value: UiValues.optionalBoolean},
};

const timeOmitKeys = new Set(['children', 'ref', 'picker']);

export function UiTimePicker({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp(block, {noChildren: true});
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
  } = useBlockProps(block, timePickerPropMap);
  const {optional: opt, nativeProps, enabled} = useUiOptional(block, timePickerOptionalMap);
  const hasOpen = enabled.has('open');

  const parsedValue = useMemo(() => (rawValue !== undefined ? parseLuxonDate(rawValue) : undefined), [rawValue]);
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

  const shortcuts: Record<string, unknown> = {
    id: nativeProps?.id === undefined ? formField?.id : undefined,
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
    needConfirm: opt.needConfirm,
    showNow: opt.showNow,
    status: opt.status as PickerProps<DateTime>['status'],
    variant: opt.variant as PickerProps<DateTime>['variant'],
    placement: opt.placement as PickerProps<DateTime>['placement'],
    suffix: opt.suffix !== undefined ? renderUiNode(opt.suffix) : undefined,
    onChange: handleChange,
    onOpenChange: hasOpen || opt.onOpenChange ? handleOpenChange : undefined,
  };
  if (controlValue !== undefined) {
    shortcuts.value = controlValue;
  } else if (formField) {
    shortcuts.value = null;
  }
  if (hasOpen && controlOpen !== undefined) {
    shortcuts.open = Boolean(controlOpen);
  }

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: timeOmitKeys});

  return wrap(<LuxonDatePicker ref={ref} {...(mergedProps as PickerProps<DateTime>)} picker="time" mode={undefined} />);
}

export function UiTimeRangePicker({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp(block, {noChildren: true});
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
  } = useBlockProps(block, timeRangePickerPropMap);
  const {optional: opt, nativeProps, enabled} = useUiOptional(block, timeRangePickerOptionalMap);
  const hasOpen = enabled.has('open');

  const parsedValue = useMemo(() => (rawValue !== undefined ? parseLuxonRange(rawValue) : undefined), [rawValue]);
  const [controlValue, setValue, , formField] = useUiFormControl(block, 'value', parsedValue, {
    parse: parseLuxonRange,
  });
  const [controlOpen, setOpen] = useOptionalControlValue(block, 'open', opt.open, {enabled: hasOpen});

  const handleChange = (dates: [DateTime | null, DateTime | null] | null, dateStrings: [string, string]) => {
    const nextRange: [DateTime | null, DateTime | null] | null = dates
      ? [
          dates[0] && DateTime.isDateTime(dates[0]) && dates[0].isValid ? dates[0] : null,
          dates[1] && DateTime.isDateTime(dates[1]) && dates[1].isValid ? dates[1] : null,
        ]
      : null;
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

  const handleOpenChange = (nextOpen: boolean) => {
    if (hasOpen) setOpen(nextOpen);
    if (typeof nativeProps?.onOpenChange === 'function') {
      nativeProps.onOpenChange(nextOpen);
    }
    if (opt.onOpenChange) {
      emitUiEvent(block, 'onOpenChange', 'openChange', {open: nextOpen});
    }
  };

  const shortcuts: Record<string, unknown> = {
    id: nativeProps?.id === undefined ? formField?.id : undefined,
    picker: 'time',
    format,
    use12Hours,
    hourStep,
    minuteStep,
    secondStep,
    allowClear,
    disabled,
    size: size as SizeType | undefined,
    order: opt.order,
    needConfirm: opt.needConfirm,
    status: opt.status as RangePickerProps<DateTime>['status'],
    variant: opt.variant as RangePickerProps<DateTime>['variant'],
    placement: opt.placement as RangePickerProps<DateTime>['placement'],
    suffix: opt.suffix !== undefined ? renderUiNode(opt.suffix) : undefined,
    onChange: handleChange,
    onOpenChange: hasOpen || opt.onOpenChange ? handleOpenChange : undefined,
  };
  if (controlValue !== undefined) {
    shortcuts.value = controlValue;
  } else if (formField) {
    shortcuts.value = null;
  }
  if (hasOpen && controlOpen !== undefined) {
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
  suffix: uiNodeSlot('suffix'),
  open: {name: 'open', type: 'toggle'},
  show: uiShowProperty,
  hide: uiHideProperty,
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onOpenChange: {name: 'onOpenChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  UiOptionalOpenFunction,
  {
    name: 'time-picker',
    icon: 'antd:clock-circle',
    mode: 'onCall',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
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
  UiOptionalOpenFunction,
  {
    name: 'time-range-picker',
    icon: 'antd:clock-circle',
    mode: 'onCall',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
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
