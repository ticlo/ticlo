import React from 'react';
import {ColorPicker, type ColorPickerProps} from 'antd';
import type {AggregationColor} from 'antd/es/color-picker/color.js';
import type {ColorFormatType, TriggerPlacement, TriggerType} from 'antd/es/color-picker/interface.js';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues} from '../util/UiValues.ts';
import {emitUiEvent} from '../util/UiEvent.ts';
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
  disabledFormat: {value: UiValues.optionalBoolean},
  trigger: {value: UiValues.optionalSelect, options: colorTriggers},
  placement: {value: UiValues.optionalSelect, options: colorPlacements},
  open: {value: UiValues.optionalBoolean},
  presets: {value: UiValues.optionalArray},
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
  const {style, className, nativeProps, ref, wrap} = useUiComp<HTMLSpanElement>(block, {noChildren: true});
  const {
    value,
    format,
    size,
    showText,
    allowClear,
    disabled,
    disabledAlpha,
    disabledFormat,
    trigger,
    placement,
    open,
    presets,
  } = useBlockProps(block, colorPickerPropMap);

  const [controlValue, setLocalValue] = useControlValue(block, 'value', value);
  const [controlFormat, setLocalFormat] = useControlValue(block, 'format', format, {outputName: false});
  const [controlOpen, setLocalOpen] = useControlValue(block, 'open', open, {outputName: false});

  const activeFormat = (controlFormat as ColorFormatType | undefined) ?? 'hex';

  const handleChange = (color: AggregationColor, css: string) => {
    const nextColor = formatColorString(color, activeFormat, css);
    setLocalValue(nextColor);
    block.updateValue('#output', nextColor);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(color, css);
    }
    emitUiEvent(block, 'onChange', 'change', {value: nextColor, format: activeFormat});
  };

  const handleChangeComplete = (color: AggregationColor) => {
    const nextColor = formatColorString(color, activeFormat);
    if (typeof nativeProps?.onChangeComplete === 'function') {
      nativeProps.onChangeComplete(color);
    }
    emitUiEvent(block, 'onChangeComplete', 'changeComplete', {value: nextColor, format: activeFormat});
  };

  const handleClear = () => {
    setLocalValue(null);
    block.updateValue('#output', null);
    if (typeof nativeProps?.onClear === 'function') {
      nativeProps.onClear();
    }
    emitUiEvent(block, 'onClear', 'clear', {});
  };

  const handleFormatChange = (nextFormat?: ColorFormatType) => {
    setLocalFormat(nextFormat);
    if (typeof nativeProps?.onFormatChange === 'function') {
      nativeProps.onFormatChange(nextFormat);
    }
    emitUiEvent(block, 'onFormatChange', 'formatChange', {format: nextFormat});
  };

  const handleOpenChange = (nextOpen: boolean) => {
    setLocalOpen(nextOpen);
    if (typeof nativeProps?.onOpenChange === 'function') {
      nativeProps.onOpenChange(nextOpen);
    }
    emitUiEvent(block, 'onOpenChange', 'openChange', {open: nextOpen});
  };

  const shortcuts: Record<string, unknown> = {
    value: controlValue as ColorPickerProps['value'],
    format: controlFormat as ColorFormatType | undefined,
    size: size as SizeType | undefined,
    showText,
    allowClear,
    disabled,
    disabledAlpha,
    disabledFormat,
    trigger: trigger as TriggerType | undefined,
    placement: placement as TriggerPlacement | undefined,
    presets: presets as ColorPickerProps['presets'],
    onChange: handleChange,
    onChangeComplete: handleChangeComplete,
    onClear: handleClear,
    onFormatChange: handleFormatChange,
    onOpenChange: handleOpenChange,
  };
  if (controlOpen !== undefined) {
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
  presets: {name: 'presets', type: 'array'},
  disabledFormat: {name: 'disabledFormat', type: 'toggle'},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onChangeComplete: {name: 'onChangeComplete', type: 'event', readonly: true},
  onClear: {name: 'onClear', type: 'event', readonly: true},
  onFormatChange: {name: 'onFormatChange', type: 'event', readonly: true},
  onOpenChange: {name: 'onOpenChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
  addons: uiAddonsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'color-picker',
    icon: 'antd:bg-colors',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'value', type: 'color'},
      {name: 'format', type: 'select', options: colorFormats, default: 'hex'},
      {name: 'size', type: 'select', options: colorSizes},
      {name: 'showText', type: 'toggle'},
      {name: 'allowClear', type: 'toggle'},
      {name: 'disabled', type: 'toggle'},
      {name: 'disabledAlpha', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
      {name: '#output', type: 'color', readonly: true, pinned: true},
    ],
    optional: colorPickerOptional,
    optionalSuggestions: ['presets', 'onChange', 'onChangeComplete', 'onClear', 'addons'],
    init: {value: '#1677ff'},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiColorPicker}}
);
