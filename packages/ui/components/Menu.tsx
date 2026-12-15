import React, {useEffect, useMemo} from 'react';
import {Menu, type MenuProps, type MenuRef} from 'antd';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent, snapshotEvent} from '../util/UiEvent.ts';
import {applyUiCallbackRefs} from '../util/callbacks.ts';
import {normalizeMenuItems} from '../util/menuItems.ts';
import {
  mergeUiProps,
  uiClassProperty,
  uiLeafAttributes,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiNodeSlot,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';

const menuModes = ['vertical', 'horizontal', 'inline'] as const;
const menuThemes = ['light', 'dark'] as const;
const subMenuTriggerActions = ['hover', 'click'] as const;

type MenuItem = NonNullable<MenuProps['items']>[number];

const menuPropMap = {
  items: {value: UiValues.optionalArray},
  mode: {value: UiValues.optionalSelect, options: menuModes},
  theme: {value: UiValues.optionalSelect, options: menuThemes},
  selectedKeys: {value: UiValues.optionalArray},
  openKeys: {value: UiValues.optionalArray},
  inlineCollapsed: {value: UiValues.optionalBoolean},
  selectable: {value: UiValues.optionalBoolean},
  multiple: {value: UiValues.optionalBoolean},
};

const menuOptionalMap = {
  selectedKey: UiOptional.output,
  clickedKey: UiOptional.output,
  inlineIndent: {value: UiValues.optionalNumber},
  triggerSubMenuAction: {value: UiValues.optionalSelect, options: subMenuTriggerActions},
  expandIcon: {value: UiValues.any},
  overflowedIndicator: {value: UiValues.any},
  subMenuOpenDelay: {value: UiValues.optionalNumber},
  subMenuCloseDelay: {value: UiValues.optionalNumber},
  tooltip: {value: UiValues.any},
  onClick: UiOptional.event,
  onSelect: UiOptional.event,
  onDeselect: UiOptional.event,
  onOpenChange: UiOptional.event,
  callbackRefs: {value: UiValues.optionalObject},
};

const menuOmitKeys = new Set(['children', 'ref']);

export function UiMenu({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp<MenuRef>(block, {
    noChildren: true,
    resolveElement: (instance) => instance?.menu?.list ?? null,
  });
  const {items, mode, theme, selectedKeys, openKeys, inlineCollapsed, selectable, multiple} = useBlockProps(
    block,
    menuPropMap
  );
  const {optional: opt, nativeProps} = useUiOptional(block, menuOptionalMap);
  const [controlSelectedKeys, setSelectedKeys] = useControlValue(block, 'selectedKeys', selectedKeys);
  const [controlOpenKeys, setOpenKeys] = useControlValue(block, 'openKeys', openKeys);

  const rawItems = items ?? (Array.isArray(nativeProps?.items) ? nativeProps.items : undefined);
  const normalizedItems = useMemo(() => normalizeMenuItems<MenuItem>(rawItems), [rawItems]);

  const normalizedSelectedKeys = useMemo(
    () => (Array.isArray(controlSelectedKeys) ? controlSelectedKeys.map(String) : undefined),
    [controlSelectedKeys]
  );

  const normalizedOpenKeys = useMemo(
    () => (Array.isArray(controlOpenKeys) ? controlOpenKeys.map(String) : undefined),
    [controlOpenKeys]
  );

  useEffect(() => {
    if (opt.selectedKey) {
      block.updateValue('selectedKey', normalizedSelectedKeys?.[0]);
    }
  }, [block, opt.selectedKey, normalizedSelectedKeys]);

  const effectiveMode = mode ?? (typeof nativeProps?.mode === 'string' ? nativeProps.mode : undefined);
  const isInline = effectiveMode === 'inline';
  const effectiveInlineCollapsed = isInline ? inlineCollapsed : undefined;
  const resolvedOpenKeys =
    isInline && effectiveInlineCollapsed && !block.getProperty('openKeys').isBound() ? undefined : normalizedOpenKeys;

  const nativeClick = typeof nativeProps?.onClick === 'function' ? nativeProps.onClick : undefined;
  const handleClick: NonNullable<MenuProps['onClick']> = (info) => {
    const key = String(info.key);
    if (opt.clickedKey) {
      block.updateValue('clickedKey', key);
    }
    nativeClick?.(info);
    if (opt.onClick) {
      emitUiEvent(block, 'onClick', 'click', {
        key,
        keyPath: Array.isArray(info.keyPath) ? info.keyPath.map(String) : [],
        event: snapshotEvent(info.domEvent),
      });
    }
  };

  const nativeSelect = typeof nativeProps?.onSelect === 'function' ? nativeProps.onSelect : undefined;
  const handleSelect: NonNullable<MenuProps['onSelect']> = (info) => {
    const nextKeys = Array.isArray(info.selectedKeys) ? info.selectedKeys.map(String) : [];
    setSelectedKeys(nextKeys);
    if (opt.selectedKey) {
      block.updateValue('selectedKey', nextKeys[0]);
    }
    nativeSelect?.(info);
    if (opt.onSelect) {
      emitUiEvent(block, 'onSelect', 'select', {
        key: String(info.key),
        keyPath: Array.isArray(info.keyPath) ? info.keyPath.map(String) : [],
        selectedKeys: nextKeys,
        event: snapshotEvent(info.domEvent),
      });
    }
  };

  const nativeDeselect = typeof nativeProps?.onDeselect === 'function' ? nativeProps.onDeselect : undefined;
  const handleDeselect: NonNullable<MenuProps['onDeselect']> = (info) => {
    const nextKeys = Array.isArray(info.selectedKeys) ? info.selectedKeys.map(String) : [];
    setSelectedKeys(nextKeys);
    if (opt.selectedKey) {
      block.updateValue('selectedKey', nextKeys[0]);
    }
    nativeDeselect?.(info);
    if (opt.onDeselect) {
      emitUiEvent(block, 'onDeselect', 'deselect', {
        key: String(info.key),
        keyPath: Array.isArray(info.keyPath) ? info.keyPath.map(String) : [],
        selectedKeys: nextKeys,
        event: snapshotEvent(info.domEvent),
      });
    }
  };

  const nativeOpenChange = typeof nativeProps?.onOpenChange === 'function' ? nativeProps.onOpenChange : undefined;
  const handleOpenChange: NonNullable<MenuProps['onOpenChange']> = (nextKeys) => {
    const nextOpenKeys = Array.isArray(nextKeys) ? nextKeys.map(String) : [];
    setOpenKeys(nextOpenKeys);
    nativeOpenChange?.(nextOpenKeys);
    if (opt.onOpenChange) {
      emitUiEvent(block, 'onOpenChange', 'openChange', {openKeys: nextOpenKeys});
    }
  };

  const shortcuts: Record<string, unknown> = {
    items: normalizedItems,
    mode: mode as MenuProps['mode'],
    theme: theme as MenuProps['theme'],
    selectedKeys: normalizedSelectedKeys,
    openKeys: resolvedOpenKeys,
    inlineCollapsed: effectiveInlineCollapsed,
    selectable,
    multiple,
    inlineIndent: opt.inlineIndent,
    triggerSubMenuAction: opt.triggerSubMenuAction as MenuProps['triggerSubMenuAction'],
    expandIcon:
      opt.expandIcon !== undefined
        ? typeof opt.expandIcon === 'function'
          ? opt.expandIcon
          : renderUiNode(opt.expandIcon)
        : undefined,
    overflowedIndicator: opt.overflowedIndicator !== undefined ? renderUiNode(opt.overflowedIndicator) : undefined,
    subMenuOpenDelay: opt.subMenuOpenDelay,
    subMenuCloseDelay: opt.subMenuCloseDelay,
    tooltip: opt.tooltip as MenuProps['tooltip'],
    onClick: handleClick,
    onSelect: handleSelect,
    onDeselect: handleDeselect,
    onOpenChange: handleOpenChange,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: menuOmitKeys});
  if (opt.callbackRefs) {
    applyUiCallbackRefs(mergedProps, opt.callbackRefs);
  }
  if (effectiveMode !== 'inline') {
    delete mergedProps.inlineCollapsed;
  }

  return wrap(<Menu ref={ref} {...(mergedProps as MenuProps)} />);
}

const menuOptional: Record<string, PropDesc> = {
  selectedKey: {name: 'selectedKey', type: 'string', readonly: true},
  clickedKey: {name: 'clickedKey', type: 'string', readonly: true},
  inlineIndent: {name: 'inlineIndent', type: 'number', default: 24, min: 0, step: 2},
  triggerSubMenuAction: {
    name: 'triggerSubMenuAction',
    type: 'select',
    options: subMenuTriggerActions,
    default: 'hover',
  },
  expandIcon: uiNodeSlot('expandIcon'),
  overflowedIndicator: uiNodeSlot('overflowedIndicator'),
  subMenuOpenDelay: {name: 'subMenuOpenDelay', type: 'number', default: 0, min: 0, step: 0.05},
  subMenuCloseDelay: {name: 'subMenuCloseDelay', type: 'number', default: 0.1, min: 0, step: 0.05},
  tooltip: {name: 'tooltip', type: 'any', types: ['toggle', 'object']},
  onClick: {name: 'onClick', type: 'event', readonly: true},
  onSelect: {name: 'onSelect', type: 'event', readonly: true},
  onDeselect: {name: 'onDeselect', type: 'event', readonly: true},
  onOpenChange: {name: 'onOpenChange', type: 'event', readonly: true},
  callbackRefs: {name: 'callbackRefs', type: 'object'},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'menu',
    icon: 'antd:menu',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      {name: 'items', type: 'array', pinned: true},
      {name: 'mode', type: 'select', options: menuModes, default: 'vertical'},
      {name: 'theme', type: 'select', options: menuThemes, default: 'light'},
      {name: 'selectedKeys', type: 'array', pinned: true},
      {name: 'openKeys', type: 'array'},
      {name: 'inlineCollapsed', type: 'toggle'},
      {name: 'selectable', type: 'toggle', default: true},
      {name: 'multiple', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: menuOptional,
    optionalSuggestions: ['selectedKey', 'clickedKey', 'onClick', 'onSelect', 'onOpenChange', 'props'],
    init: {
      mode: 'vertical',
      theme: 'light',
      selectable: true,
      selectedKeys: ['home'],
      items: [
        {key: 'home', label: 'Home'},
        {
          key: 'workspace',
          label: 'Workspace',
          children: [
            {key: 'projects', label: 'Projects'},
            {key: 'members', label: 'Members'},
          ],
        },
        {key: 'settings', label: 'Settings'},
      ],
    },
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiMenu}}
);
