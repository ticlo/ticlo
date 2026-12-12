import React from 'react';
import {ColorPicker, type ColorPickerProps} from 'antd';
import type {AggregationColor} from 'antd/es/color-picker/color.js';
import type {ColorFormatType, TriggerPlacement, TriggerType} from 'antd/es/color-picker/interface.js';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps, useControlValue} from '@ticlo/react';
import {useUiFormControl} from '../util/formField.tsx';
import {UiValues} from '../util/UiValues.ts';
import {emitUiEvent} from '../util/UiEvent.ts';
import {
  UiOptionalOpenFunction,
  mergeUiProps,
  uiClassProperty,
  uiLeafAttributes,
  uiHideProperty,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiShowProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useOptionalControlValue, useUiOptional} from '../util/useUiOptional.ts';

const colorFormats = ['hex', 'rgb', 'hsb'] as const;
const colorSizes = ['small', 'medium', 'large'] as const;
const colorTriggers = ['click', 'hover'] as const;
const colorPlacements = [
  'top',
  'topLeft',
  'topRight',
  'bottom',
  'bottomLeft',
  'bottomRight',
  'left',
  'leftTop',
  'leftBottom',
  'right',
  'rightTop',
  'rightBottom',
] as const;

const colorPickerPropMap = {
  value: {value: UiValues.any},
  format: {value: UiValues.optionalSelect, options: colorFormats},
  size: {value: UiValues.optionalSelect, options: colorSizes},
  showText: {value: UiValues.optionalBoolean},
  allowClear: {value: UiValues.optionalBoolean},
  disabled: {value: UiValues.optionalBoolean},
  disabledAlpha: {value: UiValues.optionalBoolean},
};

const colorPickerOptionalMap = {
  trigger: {value: UiValues.optionalSelect, options: colorTriggers},
  placement: {value: UiValues.optionalSelect, options: colorPlacements},
  open: {value: UiValues.optionalBoolean},
  presets: {value: UiValues.optionalArray},
  disabledFormat: {value: UiValues.optionalBoolean},
  onChange: UiOptional.event,
  onChangeComplete: UiOptional.event,
  onClear: UiOptional.event,
  onFormatChange: UiOptional.event,
  onOpenChange: UiOptional.event,
};

const colorPickerOmitKeys = new Set(['children', 'ref', 'style', 'className']);

function formatColorString(
  color: AggregationColor | null | undefined,
  format?: ColorFormatType,
  css?: string
): string | null {
  if (!color || color.cleared) return null;
  if (format === 'rgb') return color.toRgbString();
  if (format === 'hsb') return color.toHsbString();
  if (format === 'hex') return color.toHexString();
  return css ?? color.toHexString();
}

export function UiColorPicker({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp<HTMLSpanElement>(block, {noChildren: true});
  const {value, format, size, showText, allowClear, disabled, disabledAlpha} = useBlockProps(block, colorPickerPropMap);
  const {optional: opt, nativeProps, enabled} = useUiOptional(block, colorPickerOptionalMap);
  const hasOpen = enabled.has('open');

  const [controlValue, setValue, , formField] = useUiFormControl(block, 'value', value);
  const [controlFormat, setFormat] = useControlValue(block, 'format', format);
  const [controlOpen, setOpen] = useOptionalControlValue(block, 'open', opt.open, {enabled: hasOpen});

  const activeFormat = (controlFormat as ColorFormatType | undefined) ?? 'hex';

  const handleChange = (color: AggregationColor, css: string) => {
    const nextColor = formatColorString(color, activeFormat, css);
    setValue(nextColor);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(color, css);
    }
    if (opt.onChange) {
      emitUiEvent(block, 'onChange', 'change', {value: nextColor, format: activeFormat});
    }
  };

  const handleChangeComplete = (color: AggregationColor) => {
    const nextColor = formatColorString(color, activeFormat);
    if (typeof nativeProps?.onChangeComplete === 'function') {
      nativeProps.onChangeComplete(color);
    }
    emitUiEvent(block, 'onChangeComplete', 'changeComplete', {value: nextColor, format: activeFormat});
  };

  const handleClear = () => {
    setValue(null);
    if (typeof nativeProps?.onClear === 'function') {
      nativeProps.onClear();
    }
    if (opt.onClear) {
      emitUiEvent(block, 'onClear', 'clear', {});
    }
  };

  const handleFormatChange = (nextFormat?: ColorFormatType) => {
    setFormat(nextFormat);
    if (typeof nativeProps?.onFormatChange === 'function') {
      nativeProps.onFormatChange(nextFormat);
    }
    if (opt.onFormatChange) {
      emitUiEvent(block, 'onFormatChange', 'formatChange', {format: nextFormat});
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
    value: (formField && controlValue === undefined ? null : controlValue) as ColorPickerProps['value'],
    format: controlFormat as ColorFormatType | undefined,
    size: size as SizeType | undefined,
    showText,
    allowClear,
    disabled,
    disabledAlpha,
    disabledFormat: opt.disabledFormat,
    trigger: opt.trigger as TriggerType | undefined,
    placement: opt.placement as TriggerPlacement | undefined,
    presets: opt.presets as ColorPickerProps['presets'],
    onChange: handleChange,
    onChangeComplete: opt.onChangeComplete ? handleChangeComplete : undefined,
    onClear: handleClear,
    onFormatChange: handleFormatChange,
    onOpenChange: hasOpen || opt.onOpenChange ? handleOpenChange : undefined,
  };
  if (hasOpen && controlOpen !== undefined) {
    shortcuts.open = Boolean(controlOpen);
  }

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {omitKeys: colorPickerOmitKeys});
  const wrapperClass = [nativeProps?.className, className].filter(Boolean).join(' ') || undefined;
  const wrapperStyle: React.CSSProperties = {
    display: 'inline-block',
    ...(nativeProps?.style as React.CSSProperties),
    ...(style as React.CSSProperties),
  };

  return wrap(
    <span ref={ref} style={wrapperStyle} className={wrapperClass}>
      <ColorPicker {...(mergedProps as ColorPickerProps)} />
    </span>
  );
}

const colorPickerOptional: Record<string, PropDesc> = {
  trigger: {name: 'trigger', type: 'select', options: colorTriggers, default: 'click'},
  placement: {name: 'placement', type: 'select', options: colorPlacements},
  open: {name: 'open', type: 'toggle'},
  show: uiShowProperty,
  hide: uiHideProperty,
  presets: {name: 'presets', type: 'array'},
  disabledFormat: {name: 'disabledFormat', type: 'toggle'},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onChangeComplete: {name: 'onChangeComplete', type: 'event', readonly: true},
  onClear: {name: 'onClear', type: 'event', readonly: true},
  onFormatChange: {name: 'onFormatChange', type: 'event', readonly: true},
  onOpenChange: {name: 'onOpenChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  UiOptionalOpenFunction,
  {
    name: 'color-picker',
    icon: 'antd:bg-colors',
    mode: 'onCall',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      {name: 'value', type: 'color', pinned: true},
      {name: 'format', type: 'select', options: colorFormats, default: 'hex'},
      {name: 'size', type: 'select', options: colorSizes},
      {name: 'showText', type: 'toggle'},
      {name: 'allowClear', type: 'toggle'},
      {name: 'disabled', type: 'toggle'},
      {name: 'disabledAlpha', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: colorPickerOptional,
    optionalSuggestions: ['presets', 'onChange', 'onChangeComplete', 'onClear'],
    init: {value: '#1677ff'},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiColorPicker}}
);
