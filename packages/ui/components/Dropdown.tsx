import React, {useMemo, type Ref} from 'react';
import {Dropdown, type DropdownProps} from 'antd';
import type {ItemType} from 'antd/es/menu/interface.js';
import {defaultConfigs, globalFunctions, type PropDesc} from '@ticlo/core';
import {useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent, snapshotEvent} from '../util/UiEvent.ts';
import {addonMetaKey, cloneWithAddonProps, type UiAddonProps} from '../util/addons.tsx';
import {UiOpenFunction, mergeUiProps, uiHideProperty, uiNativePropsProperty, uiShowProperty} from '../util/props.ts';
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';

const dropdownPlacements = [
  'bottomLeft',
  'bottom',
  'bottomRight',
  'bottomCenter',
  'topLeft',
  'top',
  'topRight',
  'topCenter',
  'left',
  'leftTop',
  'leftBottom',
  'right',
  'rightTop',
  'rightBottom',
] as const;

const dropdownTriggers = ['click', 'hover', 'contextMenu'] as const;
type DropdownTrigger = (typeof dropdownTriggers)[number];
const dropdownTriggerSet = new Set<string>(dropdownTriggers);

const dropdownPropMap = {
  items: {value: UiValues.optionalArray},
  placement: {value: UiValues.optionalSelect, options: dropdownPlacements},
  trigger: {value: UiValues.any},
  open: {value: UiValues.optionalBoolean},
  disabled: {value: UiValues.optionalBoolean},
};

const dropdownOptionalMap = {
  arrow: {value: UiValues.any},
  autoFocus: {value: UiValues.optionalBoolean},
  destroyOnHidden: {value: UiValues.optionalBoolean},
  selectable: {value: UiValues.optionalBoolean},
  selectedKeys: {value: UiValues.optionalArray},
  clickedKey: UiOptional.output,
  onMenuClick: UiOptional.event,
  onOpenChange: UiOptional.event,
};

const dropdownOmitKeys = new Set(['children', 'ref']);

function normalizeMenuItem(item: unknown): ItemType | undefined {
  if (!item || typeof item !== 'object') return undefined;
  const src = item as Record<string, unknown>;
  const next: Record<string, unknown> = {...src};
  if (src.label !== undefined) next.label = renderUiNode(src.label);
  if (src.icon !== undefined) next.icon = renderUiNode(src.icon);
  if (src.extra !== undefined) next.extra = renderUiNode(src.extra);
  if (Array.isArray(src.children)) {
    next.children = src.children.map(normalizeMenuItem).filter((entry): entry is ItemType => entry !== undefined);
  }
  return next as unknown as ItemType;
}

function normalizeTrigger(trigger: unknown): DropdownTrigger[] | undefined {
  if (typeof trigger === 'string' && dropdownTriggerSet.has(trigger)) {
    return [trigger as DropdownTrigger];
  }
  if (Array.isArray(trigger)) {
    const valid = trigger.filter(
      (entry): entry is DropdownTrigger => typeof entry === 'string' && dropdownTriggerSet.has(entry)
    );
    return valid.length ? valid : undefined;
  }
  return undefined;
}

const sampleDropdownItems = [
  {key: '1', label: 'Item 1'},
  {key: '2', label: 'Item 2'},
];

export function DropdownAddon({block, children, ref: externalRef, ...rest}: UiAddonProps) {
  const {items, placement, trigger, open, disabled} = useBlockProps(block, dropdownPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, dropdownOptionalMap);
  const [controlOpen, setOpen, isControlled] = useControlValue(block, 'open', open);

  const normalizedItems = useMemo(
    () => (items ? items.map(normalizeMenuItem).filter((entry): entry is ItemType => entry !== undefined) : undefined),
    [items]
  );

  const normalizedTrigger = useMemo(() => normalizeTrigger(trigger), [trigger]);

  const handleOpenChange: NonNullable<DropdownProps['onOpenChange']> = (nextOpen, info) => {
    setOpen(nextOpen);
    if (typeof nativeProps?.onOpenChange === 'function') {
      nativeProps.onOpenChange(nextOpen, info);
    }
    if (opt.onOpenChange) {
      emitUiEvent(block, 'onOpenChange', 'openChange', {open: nextOpen, source: info?.source});
    }
  };

  const nativeMenu =
    nativeProps?.menu && typeof nativeProps.menu === 'object'
      ? (nativeProps.menu as Record<string, unknown>)
      : undefined;
  const nativeMenuClick = typeof nativeMenu?.onClick === 'function' ? nativeMenu.onClick : undefined;
  const hasMenuClick = Boolean(nativeMenuClick || opt.clickedKey || opt.onMenuClick);
  const mergedMenu: NonNullable<DropdownProps['menu']> = {
    ...(nativeMenu as DropdownProps['menu']),
    ...(normalizedItems !== undefined ? {items: normalizedItems} : undefined),
    ...(opt.selectable !== undefined ? {selectable: opt.selectable} : undefined),
    ...(opt.selectedKeys !== undefined ? {selectedKeys: opt.selectedKeys.map(String)} : undefined),
    ...(hasMenuClick
      ? {
          onClick: (info) => {
            nativeMenuClick?.(info);
            if (opt.clickedKey) {
              block.updateValue('clickedKey', info.key);
            }
            if (opt.onMenuClick) {
              emitUiEvent(block, 'onMenuClick', 'menuClick', {
                key: info.key,
                keyPath: Array.isArray(info.keyPath) ? [...info.keyPath] : [],
                event: snapshotEvent(info.domEvent),
              });
            }
          },
        }
      : undefined),
  };

  const shortcuts: Record<string, unknown> = {
    menu: mergedMenu,
    placement: placement as DropdownProps['placement'],
    trigger: normalizedTrigger,
    open: controlOpen !== undefined ? Boolean(controlOpen) : isControlled ? false : undefined,
    disabled,
    arrow: opt.arrow as DropdownProps['arrow'],
    autoFocus: opt.autoFocus,
    destroyOnHidden: opt.destroyOnHidden,
    onOpenChange: handleOpenChange,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {omitKeys: dropdownOmitKeys});

  return (
    <Dropdown ref={externalRef as Ref<HTMLElement> | undefined} {...(mergedProps as DropdownProps)}>
      {cloneWithAddonProps(children, rest)}
    </Dropdown>
  );
}

const dropdownOptional: Record<string, PropDesc> = {
  arrow: {name: 'arrow', type: 'any', types: ['toggle', 'object']},
  autoFocus: {name: 'autoFocus', type: 'toggle'},
  destroyOnHidden: {name: 'destroyOnHidden', type: 'toggle'},
  selectable: {name: 'selectable', type: 'toggle'},
  selectedKeys: {name: 'selectedKeys', type: 'array'},
  clickedKey: {name: 'clickedKey', type: 'string', readonly: true},
  onMenuClick: {name: 'onMenuClick', type: 'event', readonly: true},
  onOpenChange: {name: 'onOpenChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  UiOpenFunction,
  {
    name: 'dropdown',
    icon: 'antd:caret-down',
    mode: 'onCall',
    tags: ['ui-addon'],
    configs: defaultConfigs,
    properties: [
      {name: 'items', type: 'array'},
      {name: 'placement', type: 'select', options: dropdownPlacements},
      {name: 'trigger', type: 'any', types: ['select', 'array'], options: dropdownTriggers},
      {name: 'open', type: 'toggle'},
      uiShowProperty,
      uiHideProperty,
      {name: 'disabled', type: 'toggle'},
    ],
    optional: dropdownOptional,
    optionalSuggestions: ['clickedKey', 'onMenuClick', 'onOpenChange', 'arrow', 'props'],
    init: {items: sampleDropdownItems},
  },
  'ui',
  undefined,
  {meta: {[addonMetaKey]: DropdownAddon}}
);
