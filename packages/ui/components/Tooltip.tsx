import React, {type ReactElement} from 'react';
import {Tooltip, type TooltipProps} from 'antd';
import type {TooltipPlacement} from 'antd/es/tooltip/index.js';
import {Block, defaultConfigs, globalFunctions, type PropDesc} from '@ticlo/core';
import {useBlockProps} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent} from '../util/UiEvent.ts';
import {addonMetaKey} from '../util/addons.tsx';
import {mergeUiProps, uiNativePropsProperty} from '../util/props.ts';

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
  defaultOpen: {value: UiValues.optionalBoolean},
  arrow: {value: UiValues.optionalBoolean},
  destroyOnHidden: {value: UiValues.optionalBoolean},
  nativeProps: {value: UiValues.optionalObject, name: 'props'},
};

const tooltipOmitKeys = new Set(['children', 'ref']);

export function TooltipAddon({block, children}: {block: Block; children: ReactElement}) {
  const {title, placement, trigger, color, open, defaultOpen, arrow, destroyOnHidden, nativeProps} = useBlockProps(
    block,
    tooltipPropMap
  );

  const handleOpenChange = (nextOpen: boolean) => {
    block.updateValue('output', nextOpen);
    if (typeof nativeProps?.onOpenChange === 'function') {
      nativeProps.onOpenChange(nextOpen);
    }
    emitUiEvent(block, 'onOpenChange', 'openChange', {open: nextOpen});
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
    defaultOpen,
    arrow,
    destroyOnHidden,
    onOpenChange: handleOpenChange,
    afterOpenChange: handleAfterOpenChange,
  };
  if (open !== undefined) {
    shortcuts.open = open;
  }

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {omitKeys: tooltipOmitKeys});
  if (open === undefined) {
    delete mergedProps.open;
  }

  return <Tooltip {...mergedProps}>{children}</Tooltip>;
}

const tooltipOptional: Record<string, PropDesc> = {
  arrow: {name: 'arrow', type: 'toggle'},
  destroyOnHidden: {name: 'destroyOnHidden', type: 'toggle'},
  onOpenChange: {name: 'onOpenChange', type: 'event', readonly: true},
  afterOpenChange: {name: 'afterOpenChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'tooltip',
    icon: '14^:tip',
    tags: ['ui-addon'],
    configs: defaultConfigs,
    properties: [
      {name: 'title', type: 'any'},
      {name: 'placement', type: 'select', options: tooltipPlacements},
      {name: 'trigger', type: 'any', types: ['select', 'array'], options: tooltipTriggers},
      {name: 'color', type: 'color'},
      {name: 'open', type: 'toggle'},
      {name: 'defaultOpen', type: 'toggle'},
      {name: 'output', type: 'toggle', readonly: true},
    ],
    optional: tooltipOptional,
    optionalSuggestions: ['onOpenChange', 'afterOpenChange', 'arrow', 'props'],
    init: {title: 'Tooltip'},
  },
  'ui',
  undefined,
  {meta: {[addonMetaKey]: TooltipAddon}}
);
