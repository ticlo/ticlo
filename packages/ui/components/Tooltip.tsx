import React, {type Ref} from 'react';
import {Tooltip, type TooltipProps} from 'antd';
import type {TooltipPlacement, TooltipRef} from 'antd/es/tooltip/index.js';
import {defaultConfigs, globalFunctions, type PropDesc} from '@ticlo/core';
import {useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent, useUiEvents} from '../util/UiEvent.ts';
import {addonMetaKey, type UiAddonProps} from '../util/addons.tsx';
import {UiOpenFunction, mergeUiProps, uiHideProperty, uiNativePropsProperty, uiShowProperty} from '../util/props.ts';

const tooltipPlacements = [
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

const tooltipTriggers = ['hover', 'focus', 'click', 'contextMenu'] as const;

const tooltipPropMap = {
  title: {value: UiValues.any},
  placement: {value: UiValues.optionalSelect, options: tooltipPlacements},
  trigger: {value: UiValues.any},
  color: {value: UiValues.optionalString},
  open: {value: UiValues.optionalBoolean},
  arrow: {value: UiValues.optionalBoolean},
  destroyOnHidden: {value: UiValues.optionalBoolean},
  nativeProps: {value: UiValues.optionalObject, name: 'props'},
};

const tooltipOmitKeys = new Set(['children', 'ref']);
const tooltipEvents = ['onOpenChange', 'afterOpenChange'] as const;

export function TooltipAddon({block, children, ref: externalRef, ...rest}: UiAddonProps) {
  const {title, placement, trigger, color, open, arrow, destroyOnHidden, nativeProps} = useBlockProps(
    block,
    tooltipPropMap
  );
  const [controlOpen, setOpen] = useControlValue(block, 'open', open);
  const events = useUiEvents(block, tooltipEvents);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (typeof nativeProps?.onOpenChange === 'function') {
      nativeProps.onOpenChange(nextOpen);
    }
    if (events.onOpenChange) {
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
    placement: placement as TooltipPlacement | undefined,
    trigger: trigger as TooltipProps['trigger'],
    color,
    open: Boolean(controlOpen),
    arrow,
    destroyOnHidden,
    onOpenChange: handleOpenChange,
    afterOpenChange: events.afterOpenChange ? handleAfterOpenChange : undefined,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {omitKeys: tooltipOmitKeys});

  return (
    <Tooltip {...rest} ref={externalRef as Ref<TooltipRef> | undefined} {...(mergedProps as TooltipProps)}>
      {children}
    </Tooltip>
  );
}

const tooltipOptional: Record<string, PropDesc> = {
  arrow: {name: 'arrow', type: 'toggle'},
  destroyOnHidden: {name: 'destroyOnHidden', type: 'toggle'},
  onOpenChange: {name: 'onOpenChange', type: 'event', readonly: true},
  afterOpenChange: {name: 'afterOpenChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  UiOpenFunction,
  {
    name: 'tooltip',
    icon: '14^:tip',
    mode: 'onCall',
    tags: ['ui-addon'],
    configs: defaultConfigs,
    properties: [
      {name: 'title', type: 'any'},
      {name: 'placement', type: 'select', options: tooltipPlacements},
      {name: 'trigger', type: 'any', types: ['select', 'array'], options: tooltipTriggers},
      {name: 'color', type: 'color'},
      {name: 'open', type: 'toggle'},
      uiShowProperty,
      uiHideProperty,
    ],
    optional: tooltipOptional,
    optionalSuggestions: ['onOpenChange', 'afterOpenChange', 'arrow', 'props'],
    init: {title: 'Tooltip'},
  },
  'ui',
  undefined,
  {meta: {[addonMetaKey]: TooltipAddon}}
);
