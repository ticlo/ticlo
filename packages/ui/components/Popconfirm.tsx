import React, {type Ref} from 'react';
import {Popconfirm, type PopconfirmProps} from 'antd';
import type {LegacyButtonType} from 'antd/es/button/Button.js';
import type {TooltipPlacement, TooltipRef} from 'antd/es/tooltip/index.js';
import {defaultConfigs, globalFunctions, type PropDesc} from '@ticlo/core';
import {useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent, snapshotEvent} from '../util/UiEvent.ts';
import {addonMetaKey, type UiAddonProps} from '../util/addons.tsx';
import {UiOpenFunction, mergeUiProps, uiHideProperty, uiNativePropsProperty, uiShowProperty} from '../util/props.ts';
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';

const popconfirmPlacements = [
  'top',
  'left',
  'right',
  'bottom',
  'topLeft',
  'topRight',
  'bottomLeft',
  'bottomRight',
  'leftTop',
  'leftBottom',
  'rightTop',
  'rightBottom',
] as const;

const popconfirmTriggers = ['click', 'hover', 'focus', 'contextMenu'] as const;
const popconfirmOkTypes = ['primary', 'default', 'dashed', 'link', 'text'] as const;

const popconfirmPropMap = {
  title: {value: UiValues.any},
  description: {value: UiValues.any},
  placement: {value: UiValues.optionalSelect, options: popconfirmPlacements},
  okText: {value: UiValues.any},
  cancelText: {value: UiValues.any},
  open: {value: UiValues.optionalBoolean},
};

const popconfirmOptionalMap = {
  trigger: {value: UiValues.any},
  okType: {value: UiValues.optionalSelect, options: popconfirmOkTypes},
  showCancel: {value: UiValues.optionalBoolean},
  disabled: {value: UiValues.optionalBoolean},
  icon: {value: UiValues.any},
  arrow: {value: UiValues.optionalBoolean},
  destroyOnHidden: {value: UiValues.optionalBoolean},
  onConfirm: UiOptional.event,
  onCancel: UiOptional.event,
  onOpenChange: UiOptional.event,
  afterOpenChange: UiOptional.event,
};

const popconfirmOmitKeys = new Set(['children', 'ref']);

export function PopconfirmAddon({block, children, ref: externalRef, ...rest}: UiAddonProps) {
  const {title, description, placement, okText, cancelText, open} = useBlockProps(block, popconfirmPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, popconfirmOptionalMap);
  const [controlOpen, setOpen, isControlled] = useControlValue(block, 'open', open);

  const handleConfirm = (event?: React.MouseEvent<HTMLElement>) => {
    if (typeof nativeProps?.onConfirm === 'function') {
      nativeProps.onConfirm(event);
    }
    emitUiEvent(block, 'onConfirm', 'confirm', {event: snapshotEvent(event)});
  };

  const handleCancel = (event?: React.MouseEvent<HTMLElement>) => {
    if (typeof nativeProps?.onCancel === 'function') {
      nativeProps.onCancel(event);
    }
    emitUiEvent(block, 'onCancel', 'cancel', {event: snapshotEvent(event)});
  };

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (typeof nativeProps?.onOpenChange === 'function') {
      nativeProps.onOpenChange(nextOpen);
    }
    if (opt.onOpenChange) {
      emitUiEvent(block, 'onOpenChange', 'openChange', {open: nextOpen});
    }
  };

  const handleAfterOpenChange = (nextOpen: boolean) => {
    if (typeof nativeProps?.afterOpenChange === 'function') {
      nativeProps.afterOpenChange(nextOpen);
    }
    emitUiEvent(block, 'afterOpenChange', 'afterOpenChange', {open: nextOpen});
  };

  const shortcuts: Record<string, unknown> = {
    title: title !== undefined ? renderUiNode(title) : undefined,
    description: description !== undefined ? renderUiNode(description) : undefined,
    placement: placement as TooltipPlacement | undefined,
    trigger: opt.trigger as PopconfirmProps['trigger'],
    okText: okText !== undefined ? renderUiNode(okText) : undefined,
    cancelText: cancelText !== undefined ? renderUiNode(cancelText) : undefined,
    okType: opt.okType as LegacyButtonType | undefined,
    showCancel: opt.showCancel,
    disabled: opt.disabled,
    icon: opt.icon !== undefined ? renderUiNode(opt.icon) : undefined,
    open: controlOpen !== undefined ? Boolean(controlOpen) : isControlled ? false : undefined,
    arrow: opt.arrow,
    destroyOnHidden: opt.destroyOnHidden,
    onConfirm: opt.onConfirm ? handleConfirm : undefined,
    onCancel: opt.onCancel ? handleCancel : undefined,
    onOpenChange: handleOpenChange,
    afterOpenChange: opt.afterOpenChange ? handleAfterOpenChange : undefined,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {omitKeys: popconfirmOmitKeys});

  return (
    <Popconfirm
      {...rest}
      ref={externalRef as Ref<TooltipRef> | undefined}
      {...(mergedProps as unknown as PopconfirmProps)}
    >
      {children}
    </Popconfirm>
  );
}

const popconfirmOptional: Record<string, PropDesc> = {
  trigger: {name: 'trigger', type: 'any', types: ['select', 'array'], options: popconfirmTriggers},
  okType: {name: 'okType', type: 'select', options: popconfirmOkTypes, default: 'primary'},
  showCancel: {name: 'showCancel', type: 'toggle', default: true},
  disabled: {name: 'disabled', type: 'toggle'},
  icon: {name: 'icon', type: 'any'},
  arrow: {name: 'arrow', type: 'toggle'},
  destroyOnHidden: {name: 'destroyOnHidden', type: 'toggle'},
  onConfirm: {name: 'onConfirm', type: 'event', readonly: true},
  onCancel: {name: 'onCancel', type: 'event', readonly: true},
  onOpenChange: {name: 'onOpenChange', type: 'event', readonly: true},
  afterOpenChange: {name: 'afterOpenChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  UiOpenFunction,
  {
    name: 'popconfirm',
    icon: 'antd:exclamation-circle',
    mode: 'onCall',
    tags: ['ui-addon'],
    configs: defaultConfigs,
    properties: [
      {name: 'title', type: 'any'},
      {name: 'description', type: 'any'},
      {name: 'placement', type: 'select', options: popconfirmPlacements},
      {name: 'okText', type: 'any'},
      {name: 'cancelText', type: 'any'},
      {name: 'open', type: 'toggle'},
      uiShowProperty,
      uiHideProperty,
    ],
    optional: popconfirmOptional,
    optionalSuggestions: ['onConfirm', 'onCancel', 'onOpenChange', 'showCancel', 'props'],
    init: {title: 'Are you sure?'},
  },
  'ui',
  undefined,
  {meta: {[addonMetaKey]: PopconfirmAddon}}
);
