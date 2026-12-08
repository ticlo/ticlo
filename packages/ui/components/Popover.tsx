import React, {type Ref} from 'react';
import {Popover, type PopoverProps} from 'antd';
import type {TooltipPlacement, TooltipRef} from 'antd/es/tooltip/index.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {renderChildren, revealChildMetaKey, useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent} from '../util/UiEvent.ts';
import {addonMetaKey, type UiAddonProps} from '../util/addons.tsx';
import {
  UiOpenFunction,
  mergeUiProps,
  uiCommonConfigs,
  uiHideProperty,
  uiNativePropsProperty,
  uiNodeSlot,
  uiShowProperty,
} from '../util/props.ts';
import {useUiChildren} from '../util/useUiComp.tsx';
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';

const popoverPlacements = [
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

const popoverTriggers = ['hover', 'focus', 'click', 'contextMenu'] as const;

const popoverPropMap = {
  title: {value: UiValues.any},
  placement: {value: UiValues.optionalSelect, options: popoverPlacements},
  trigger: {value: UiValues.any},
  open: {value: UiValues.optionalBoolean},
};

const popoverOptionalMap = {
  color: {value: UiValues.optionalString},
  arrow: {value: UiValues.optionalBoolean},
  destroyOnHidden: {value: UiValues.optionalBoolean},
  onOpenChange: UiOptional.event,
  afterOpenChange: UiOptional.event,
};

const popoverOmitKeys = new Set(['children', 'ref']);

export function PopoverAddon({block, children, ref: externalRef, ...rest}: UiAddonProps) {
  const {title, placement, trigger, open} = useBlockProps(block, popoverPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, popoverOptionalMap);
  const popupChildren = useUiChildren(block, true);
  const [controlOpen, setOpen, isControlled] = useControlValue(block, 'open', open);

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
    content: popupChildren.length ? renderChildren(popupChildren) : undefined,
    placement: placement as TooltipPlacement | undefined,
    trigger: trigger as PopoverProps['trigger'],
    color: opt.color,
    open: controlOpen !== undefined ? Boolean(controlOpen) : isControlled ? false : undefined,
    arrow: opt.arrow,
    destroyOnHidden: opt.destroyOnHidden,
    onOpenChange: handleOpenChange,
    afterOpenChange: opt.afterOpenChange ? handleAfterOpenChange : undefined,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {omitKeys: popoverOmitKeys});

  return (
    <Popover {...rest} ref={externalRef as Ref<TooltipRef> | undefined} {...(mergedProps as PopoverProps)}>
      {children}
    </Popover>
  );
}

const popoverOptional: Record<string, PropDesc> = {
  color: {name: 'color', type: 'color'},
  arrow: {name: 'arrow', type: 'toggle'},
  destroyOnHidden: {name: 'destroyOnHidden', type: 'toggle'},
  onOpenChange: {name: 'onOpenChange', type: 'event', readonly: true},
  afterOpenChange: {name: 'afterOpenChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  UiOpenFunction,
  {
    name: 'popover',
    icon: 'antd:message',
    mode: 'onCall',
    tags: ['ui-addon'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    properties: [
      uiNodeSlot('title'),
      {name: 'content', type: 'any'},
      {name: 'placement', type: 'select', options: popoverPlacements},
      {name: 'trigger', type: 'any', types: ['select', 'array'], options: popoverTriggers},
      {name: 'open', type: 'toggle'},
      uiShowProperty,
      uiHideProperty,
    ],
    optional: popoverOptional,
    optionalSuggestions: ['color', 'arrow', 'onOpenChange', 'props'],
    init: {title: 'Popover', content: 'Content'},
  },
  'ui',
  undefined,
  {
    meta: {
      [addonMetaKey]: PopoverAddon,
      [revealChildMetaKey](block: Block) {
        block.updateValue('open', true);
      },
    },
  }
);
