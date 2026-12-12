import React from 'react';
import {QRCode, type QRCodeProps} from 'antd';
import type {QRCodeRef} from 'antd/es/qr-code/index.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps, useResolvedFilePath} from '@ticlo/react';
import {UiValues} from '../util/UiValues.ts';
import {emitUiEvent} from '../util/UiEvent.ts';
import {
  composeCallbacks,
  mergeUiProps,
  uiClassProperty,
  uiLeafAttributes,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';

const qrCodeTypes = ['canvas', 'svg'] as const;
const qrCodeStatuses = ['active', 'expired', 'loading', 'scanned'] as const;
const qrCodeErrorLevels = ['L', 'M', 'Q', 'H'] as const;

const qrCodePropMap = {
  value: {value: UiValues.optionalString},
  type: {value: UiValues.optionalSelect, options: qrCodeTypes},
  size: {value: UiValues.optionalNumber},
  status: {value: UiValues.optionalSelect, options: qrCodeStatuses},
};

const qrCodeOptionalMap = {
  icon: {value: UiValues.optionalString},
  iconSize: {value: UiValues.any},
  color: {value: UiValues.optionalString},
  bgColor: {value: UiValues.optionalString},
  bordered: {value: UiValues.optionalBoolean},
  errorLevel: {value: UiValues.optionalSelect, options: qrCodeErrorLevels},
  onRefresh: UiOptional.event,
};

const qrCodeOmitKeys = new Set(['children', 'ref']);

export function UiQRCode({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp<QRCodeRef>(block, {noChildren: true});
  const {value, type, size, status} = useBlockProps(block, qrCodePropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, qrCodeOptionalMap);
  const resolvedIcon = useResolvedFilePath(block, opt.icon);

  const onRefresh = composeCallbacks(
    nativeProps?.onRefresh,
    opt.onRefresh
      ? () => {
          emitUiEvent(block, 'onRefresh', 'refresh', {});
        }
      : undefined
  );

  const shortcuts: Record<string, unknown> = {
    value: value ?? '',
    type: type as QRCodeProps['type'],
    size,
    status: status as QRCodeProps['status'],
    icon: resolvedIcon,
    iconSize: opt.iconSize as QRCodeProps['iconSize'],
    color: opt.color,
    bgColor: opt.bgColor,
    bordered: opt.bordered,
    errorLevel: opt.errorLevel as QRCodeProps['errorLevel'],
    onRefresh,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: qrCodeOmitKeys});

  return wrap(<QRCode ref={ref} {...(mergedProps as unknown as QRCodeProps)} />);
}

const qrCodeOptional: Record<string, PropDesc> = {
  icon: {name: 'icon', type: 'file-path'},
  iconSize: {name: 'iconSize', type: 'any', types: ['number', 'object']},
  color: {name: 'color', type: 'color'},
  bgColor: {name: 'bgColor', type: 'color'},
  bordered: {name: 'bordered', type: 'toggle', default: true},
  errorLevel: {name: 'errorLevel', type: 'select', options: qrCodeErrorLevels, default: 'M'},
  onRefresh: {name: 'onRefresh', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'qrcode',
    icon: 'antd:appstore',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      {name: 'value', type: 'string'},
      {name: 'type', type: 'select', options: qrCodeTypes, default: 'canvas'},
      {name: 'size', type: 'number', default: 160, min: 40},
      {name: 'status', type: 'select', options: qrCodeStatuses, default: 'active'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: qrCodeOptional,
    optionalSuggestions: ['icon', 'color', 'errorLevel', 'onRefresh'],
    init: {value: 'https://ticlo.org'},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiQRCode}}
);
