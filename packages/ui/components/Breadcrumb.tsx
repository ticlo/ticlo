import React, {useMemo} from 'react';
import {Breadcrumb, type BreadcrumbProps, type BreadcrumbRef} from 'antd';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent} from '../util/UiEvent.ts';
import {applyUiCallbackRefs} from '../util/callbacks.ts';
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

type BreadcrumbItem = NonNullable<BreadcrumbProps['items']>[number];
type BreadcrumbMenu = NonNullable<BreadcrumbItem['menu']>;
type BreadcrumbMenuItem = NonNullable<BreadcrumbMenu['items']>[number];

const breadcrumbPropMap = {
  items: {value: UiValues.optionalArray},
  selectedIndex: {value: UiValues.optionalNumber},
  separator: {value: UiValues.any},
};

const breadcrumbOptionalMap = {
  dropdownIcon: {value: UiValues.any},
  params: {value: UiValues.optionalObject},
  selectedKey: UiOptional.output,
  onItemClick: UiOptional.event,
  onMenuClick: UiOptional.event,
  callbackRefs: {value: UiValues.optionalObject},
};

const breadcrumbOmitKeys = new Set(['children', 'ref']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizeBreadcrumbMenuItem(item: unknown): BreadcrumbMenuItem | undefined {
  if (!isPlainObject(item)) return undefined;
  const next: Record<string, unknown> = {...item};
  if (item.label !== undefined) next.label = renderUiNode(item.label);
  if (item.icon !== undefined) next.icon = renderUiNode(item.icon);
  if (item.extra !== undefined) next.extra = renderUiNode(item.extra);
  if (Array.isArray(item.children)) {
    next.children = item.children
      .map(normalizeBreadcrumbMenuItem)
      .filter((entry): entry is BreadcrumbMenuItem => entry !== undefined);
  }
  return next as BreadcrumbMenuItem;
}

export function UiBreadcrumb({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp<BreadcrumbRef>(block, {noChildren: true});
  const {items, selectedIndex, separator} = useBlockProps(block, breadcrumbPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, breadcrumbOptionalMap);
  const [, setSelectedIndex] = useControlValue(block, 'selectedIndex', selectedIndex);

  const rawItems = items ?? (Array.isArray(nativeProps?.items) ? nativeProps.items : undefined);

  const normalizedItems = useMemo<BreadcrumbItem[] | undefined>(() => {
    if (!rawItems) return undefined;
    let crumbIndex = 0;
    const mapped: BreadcrumbItem[] = [];

    for (const raw of rawItems) {
      if (!isPlainObject(raw)) continue;
      if (raw.type === 'separator') {
        mapped.push({
          type: 'separator',
          ...(raw.separator !== undefined ? {separator: renderUiNode(raw.separator)} : undefined),
        });
        continue;
      }

      const index = crumbIndex++;
      const key =
        typeof raw.key === 'string' && raw.key !== ''
          ? raw.key
          : typeof raw.key === 'number'
            ? String(raw.key)
            : String(index);
      const next: Record<string, unknown> = {...raw, key};
      if (raw.title !== undefined) {
        next.title = renderUiNode(raw.title);
      }

      if (isPlainObject(raw.menu)) {
        const rawMenu = raw.menu;
        const nativeMenuClick = typeof rawMenu.onClick === 'function' ? rawMenu.onClick : undefined;
        const menuItems = Array.isArray(rawMenu.items)
          ? rawMenu.items
              .map(normalizeBreadcrumbMenuItem)
              .filter((entry): entry is BreadcrumbMenuItem => entry !== undefined)
          : undefined;
        next.menu = {
          ...rawMenu,
          ...(menuItems !== undefined ? {items: menuItems} : undefined),
          onClick: (info: {key: string; keyPath?: string[]}) => {
            nativeMenuClick?.(info);
            if (opt.onMenuClick) {
              emitUiEvent(block, 'onMenuClick', 'menuClick', {
                key: String(info.key),
                keyPath: Array.isArray(info.keyPath) ? info.keyPath.map(String) : undefined,
                parentIndex: index,
                parentKey: key,
              });
            }
          },
        };
      }

      const nativeItemClick = typeof raw.onClick === 'function' ? raw.onClick : undefined;
      next.onClick = (event: React.MouseEvent<HTMLAnchorElement | HTMLSpanElement>) => {
        nativeItemClick?.(event);
        setSelectedIndex(index);
        if (opt.selectedKey) {
          block.updateValue('selectedKey', key);
        }
        if (opt.onItemClick) {
          emitUiEvent(block, 'onItemClick', 'itemClick', {
            index,
            selectedIndex: index,
            key,
            title: typeof raw.title === 'string' || typeof raw.title === 'number' ? raw.title : undefined,
            href: typeof raw.href === 'string' ? raw.href : undefined,
            path: typeof raw.path === 'string' ? raw.path : undefined,
          });
        }
      };

      mapped.push(next as BreadcrumbItem);
    }

    return mapped;
  }, [rawItems, block, opt.selectedKey, opt.onItemClick, opt.onMenuClick, setSelectedIndex]);

  const shortcuts: Record<string, unknown> = {
    items: normalizedItems,
    separator: separator !== undefined ? renderUiNode(separator) : undefined,
    dropdownIcon: opt.dropdownIcon !== undefined ? renderUiNode(opt.dropdownIcon) : undefined,
    params: opt.params,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: breadcrumbOmitKeys});
  if (opt.callbackRefs) {
    applyUiCallbackRefs(mergedProps, opt.callbackRefs);
  }

  return wrap(<Breadcrumb ref={ref} {...(mergedProps as BreadcrumbProps)} />);
}

const breadcrumbOptional: Record<string, PropDesc> = {
  dropdownIcon: uiNodeSlot('dropdownIcon'),
  params: {name: 'params', type: 'object'},
  selectedKey: {name: 'selectedKey', type: 'string', readonly: true},
  onItemClick: {name: 'onItemClick', type: 'event', readonly: true},
  onMenuClick: {name: 'onMenuClick', type: 'event', readonly: true},
  callbackRefs: {name: 'callbackRefs', type: 'object'},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'breadcrumb',
    icon: 'antd:right',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      {name: 'items', type: 'array', pinned: true},
      {name: 'selectedIndex', type: 'number', min: 0, step: 1, pinned: true},
      uiNodeSlot('separator', ['string', 'block'], {default: '/'}),
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: breadcrumbOptional,
    optionalSuggestions: ['onItemClick', 'onMenuClick', 'selectedKey', 'dropdownIcon', 'props'],
    init: {
      items: [
        {key: 'home', title: 'Home'},
        {key: 'section', title: 'Section'},
        {key: 'detail', title: 'Detail'},
      ],
      selectedIndex: 2,
    },
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiBreadcrumb}}
);
