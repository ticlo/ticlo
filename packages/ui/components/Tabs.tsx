import React, {useEffect, useMemo} from 'react';
import {Tabs, type TabsProps, type TabsRef} from 'antd';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {getChildren, metaKey, revealChildMetaKey, TicloComp, useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent, snapshotEvent} from '../util/UiEvent.ts';
import {applyUiCallbackRefs} from '../util/callbacks.ts';
import {
  mergeUiProps,
  uiClassProperty,
  uiCommonAttributes,
  uiCommonConfigs,
  uiNativePropsProperty,
  uiNodeSlot,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useOptionalControlValue, useUiOptional} from '../util/useUiOptional.ts';

const tabsTypes = ['line', 'card', 'editable-card'] as const;
const tabsPlacements = ['top', 'bottom', 'start', 'end'] as const;
const tabsSizes = ['small', 'medium', 'large'] as const;

type TabItem = NonNullable<TabsProps['items']>[number];

const tabsPropMap = {
  items: {value: UiValues.optionalArray},
  selectedIndex: {value: UiValues.optionalNumber},
  type: {value: UiValues.optionalSelect, options: tabsTypes},
  tabPlacement: {value: UiValues.optionalSelect, options: tabsPlacements},
  size: {value: UiValues.optionalSelect, options: tabsSizes},
  centered: {value: UiValues.optionalBoolean},
  destroyOnHidden: {value: UiValues.optionalBoolean},
};

const tabsOptionalMap = {
  activeKey: {value: UiValues.optionalString},
  hideAdd: {value: UiValues.optionalBoolean},
  tabBarGutter: {value: UiValues.optionalNumber},
  animated: {value: UiValues.any},
  indicator: {value: UiValues.optionalObject},
  tabBarExtraLeft: {value: UiValues.any},
  tabBarExtraRight: {value: UiValues.any},
  addIcon: {value: UiValues.any},
  removeIcon: {value: UiValues.any},
  moreIcon: {value: UiValues.any},
  onChange: UiOptional.event,
  onTabClick: UiOptional.event,
  onEdit: UiOptional.event,
  callbackRefs: {value: UiValues.optionalObject},
};

const tabsOmitKeys = new Set(['children', 'ref']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

interface ResolvedTabEntry {
  key: string;
  raw: Record<string, unknown>;
  childBlock?: Block;
}

/**
 * Pair `items` entries with `#order` child Blocks by matching `child._prop._name === item.key` first,
 * then falling back positionally for unmatched children, and appending extra `#order` children.
 */
function resolveTabEntries(rawItems: unknown[] | undefined, childBlocks: Block[]): ResolvedTabEntry[] {
  const childByName = new Map<string, Block>();
  for (const child of childBlocks) {
    childByName.set(child._prop._name, child);
  }
  const claimed = new Set<Block>();
  const entries: ResolvedTabEntry[] = [];

  if (Array.isArray(rawItems)) {
    for (let i = 0; i < rawItems.length; ++i) {
      const raw = rawItems[i];
      if (!isPlainObject(raw)) continue;
      const key =
        typeof raw.key === 'string' && raw.key !== ''
          ? raw.key
          : typeof raw.key === 'number'
            ? String(raw.key)
            : String(i);
      const matched = childByName.get(key);
      if (matched && !claimed.has(matched)) {
        claimed.add(matched);
        entries.push({key, raw, childBlock: matched});
      } else {
        entries.push({key, raw});
      }
    }
  }

  let nextUnclaimed = 0;
  const getNextUnclaimed = () => {
    while (nextUnclaimed < childBlocks.length && claimed.has(childBlocks[nextUnclaimed])) {
      nextUnclaimed++;
    }
    if (nextUnclaimed < childBlocks.length) {
      const candidate = childBlocks[nextUnclaimed++];
      claimed.add(candidate);
      return candidate;
    }
    return undefined;
  };

  for (const entry of entries) {
    if (!entry.childBlock && entry.raw.children === undefined) {
      const fallbackChild = getNextUnclaimed();
      if (fallbackChild) entry.childBlock = fallbackChild;
    }
  }

  for (const child of childBlocks) {
    if (!claimed.has(child)) {
      const name = child._prop._name;
      entries.push({
        key: name,
        raw: {key: name, label: name},
        childBlock: child,
      });
    }
  }

  return entries;
}

export function UiTabs({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<TabsRef>(block, {ignoreContent: true});
  const {items, selectedIndex, type, tabPlacement, size, centered, destroyOnHidden} = useBlockProps(block, tabsPropMap);
  const {optional: opt, nativeProps, enabled} = useUiOptional(block, tabsOptionalMap);
  const [controlSelectedIndex, setSelectedIndex] = useControlValue(block, 'selectedIndex', selectedIndex);

  const activeKeyEnabled = enabled.has('activeKey');
  const [controlActiveKey, setActiveKey] = useOptionalControlValue(block, 'activeKey', opt.activeKey, {
    enabled: activeKeyEnabled,
  });
  const activeKeyBound = activeKeyEnabled && block.getProperty('activeKey').isBound();

  const rawItems = items ?? (Array.isArray(nativeProps?.items) ? nativeProps.items : undefined);
  const childBlocks = useMemo(() => children.filter((child): child is Block => child instanceof Block), [children]);

  const entries = useMemo(() => resolveTabEntries(rawItems, childBlocks), [rawItems, childBlocks]);

  const normalizedItems = useMemo<TabItem[]>(
    () =>
      entries.map(({key, raw, childBlock}) => {
        const next: Record<string, unknown> = {
          ...raw,
          key,
          label: renderUiNode(raw.label ?? key),
          children: childBlock ? (
            <TicloComp block={childBlock} />
          ) : raw.children !== undefined ? (
            renderUiNode(raw.children)
          ) : undefined,
        };
        if (raw.icon !== undefined) next.icon = renderUiNode(raw.icon);
        if (raw.closeIcon !== undefined) next.closeIcon = renderUiNode(raw.closeIcon);
        return next as unknown as TabItem;
      }),
    [entries]
  );

  let resolvedIndex = -1;
  let resolvedActiveKey: string | undefined;
  if (entries.length > 0) {
    if (
      activeKeyEnabled &&
      (activeKeyBound || (controlActiveKey !== undefined && controlSelectedIndex === undefined))
    ) {
      const byKey = controlActiveKey !== undefined ? entries.findIndex((entry) => entry.key === controlActiveKey) : -1;
      resolvedIndex = byKey >= 0 ? byKey : 0;
    } else {
      const rawIdx =
        typeof controlSelectedIndex === 'number' && Number.isFinite(controlSelectedIndex)
          ? Math.trunc(controlSelectedIndex)
          : 0;
      resolvedIndex = Math.max(0, Math.min(entries.length - 1, rawIdx));
    }
    resolvedActiveKey = entries[resolvedIndex]?.key;
  }

  useEffect(() => {
    if (
      activeKeyEnabled &&
      !activeKeyBound &&
      resolvedActiveKey !== undefined &&
      resolvedActiveKey !== controlActiveKey
    ) {
      setActiveKey(resolvedActiveKey);
    }
  }, [activeKeyEnabled, activeKeyBound, resolvedActiveKey, controlActiveKey, setActiveKey]);

  useEffect(() => {
    if (activeKeyBound && resolvedIndex >= 0 && resolvedIndex !== controlSelectedIndex) {
      setSelectedIndex(resolvedIndex);
    }
  }, [activeKeyBound, resolvedIndex, controlSelectedIndex, setSelectedIndex]);

  const handleChange: NonNullable<TabsProps['onChange']> = (nextKey) => {
    const nextIndex = entries.findIndex((entry) => entry.key === nextKey);
    if (nextIndex >= 0) {
      setSelectedIndex(nextIndex);
    }
    if (activeKeyEnabled) {
      setActiveKey(nextKey);
    }
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextKey);
    }
    if (opt.onChange) {
      emitUiEvent(block, 'onChange', 'change', {
        selectedIndex: nextIndex >= 0 ? nextIndex : undefined,
        activeKey: nextKey,
      });
    }
  };

  const nativeTabClick = typeof nativeProps?.onTabClick === 'function' ? nativeProps.onTabClick : undefined;
  const handleTabClick =
    opt.onTabClick || nativeTabClick
      ? (key: string, event: React.KeyboardEvent | React.MouseEvent) => {
          nativeTabClick?.(key, event);
          if (opt.onTabClick) {
            const idx = entries.findIndex((entry) => entry.key === key);
            emitUiEvent(block, 'onTabClick', 'tabClick', {
              key,
              selectedIndex: idx >= 0 ? idx : undefined,
              event: snapshotEvent(event),
            });
          }
        }
      : undefined;

  const nativeEdit = typeof nativeProps?.onEdit === 'function' ? nativeProps.onEdit : undefined;
  const handleEdit =
    opt.onEdit || nativeEdit
      ? (targetKey: React.MouseEvent | React.KeyboardEvent | string, action: 'add' | 'remove') => {
          nativeEdit?.(targetKey, action);
          if (opt.onEdit) {
            emitUiEvent(
              block,
              'onEdit',
              action === 'remove' ? 'remove' : 'add',
              action === 'remove'
                ? {action: 'remove', key: typeof targetKey === 'string' ? targetKey : undefined}
                : {action: 'add'}
            );
          }
        }
      : undefined;

  const hasExtraContent = opt.tabBarExtraLeft !== undefined || opt.tabBarExtraRight !== undefined;
  const tabBarExtraContent = hasExtraContent
    ? {
        ...(opt.tabBarExtraLeft !== undefined ? {left: renderUiNode(opt.tabBarExtraLeft)} : undefined),
        ...(opt.tabBarExtraRight !== undefined ? {right: renderUiNode(opt.tabBarExtraRight)} : undefined),
      }
    : undefined;

  const shortcuts: Record<string, unknown> = {
    items: normalizedItems,
    activeKey: resolvedActiveKey,
    type: type as TabsProps['type'],
    tabPlacement: tabPlacement as TabsProps['tabPlacement'],
    size: size as TabsProps['size'],
    centered,
    destroyOnHidden,
    hideAdd: opt.hideAdd,
    tabBarGutter: opt.tabBarGutter,
    animated: opt.animated as TabsProps['animated'],
    indicator: opt.indicator as TabsProps['indicator'],
    tabBarExtraContent,
    addIcon: opt.addIcon !== undefined ? renderUiNode(opt.addIcon) : undefined,
    removeIcon: opt.removeIcon !== undefined ? renderUiNode(opt.removeIcon) : undefined,
    moreIcon: opt.moreIcon !== undefined ? renderUiNode(opt.moreIcon) : undefined,
    onChange: handleChange,
    ...(handleTabClick ? {onTabClick: handleTabClick} : undefined),
    ...(handleEdit ? {onEdit: handleEdit} : undefined),
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: tabsOmitKeys});
  if (opt.callbackRefs) {
    applyUiCallbackRefs(mergedProps, opt.callbackRefs);
  }

  return wrap(<Tabs ref={ref} {...(mergedProps as TabsProps)} />);
}

const tabsOptional: Record<string, PropDesc> = {
  activeKey: {name: 'activeKey', type: 'string'},
  hideAdd: {name: 'hideAdd', type: 'toggle'},
  tabBarGutter: {name: 'tabBarGutter', type: 'number', min: 0, step: 2},
  animated: {name: 'animated', type: 'any', types: ['toggle', 'object']},
  indicator: {name: 'indicator', type: 'object'},
  tabBarExtraLeft: uiNodeSlot('tabBarExtraLeft'),
  tabBarExtraRight: uiNodeSlot('tabBarExtraRight'),
  addIcon: uiNodeSlot('addIcon'),
  removeIcon: uiNodeSlot('removeIcon'),
  moreIcon: uiNodeSlot('moreIcon'),
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onTabClick: {name: 'onTabClick', type: 'event', readonly: true},
  onEdit: {name: 'onEdit', type: 'event', readonly: true},
  callbackRefs: {name: 'callbackRefs', type: 'object'},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'tabs',
    icon: 'antd:folder',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'items', type: 'array', pinned: true},
      {name: 'selectedIndex', type: 'number', default: 0, min: 0, step: 1, pinned: true},
      {name: 'type', type: 'select', options: tabsTypes, default: 'line'},
      {name: 'tabPlacement', type: 'select', options: tabsPlacements, default: 'top'},
      {name: 'size', type: 'select', options: tabsSizes, default: 'medium'},
      {name: 'centered', type: 'toggle'},
      {name: 'destroyOnHidden', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: tabsOptional,
    optionalSuggestions: ['activeKey', 'onChange', 'onTabClick', 'onEdit', 'tabBarExtraRight', 'props'],
    init: {
      'selectedIndex': 0,
      'items': [
        {key: 'tab1', label: 'Tab 1'},
        {key: 'tab2', label: 'Tab 2'},
      ],
      '#order': ['tab1', 'tab2'],
      'tab1': {'#is': 'react:div', 'content': 'Tab 1 Content', 'style': {padding: 12}},
      'tab2': {'#is': 'react:div', 'content': 'Tab 2 Content', 'style': {padding: 12}},
    },
  },
  'ui',
  undefined,
  {
    meta: {
      [metaKey]: UiTabs,
      [revealChildMetaKey](block: Block, child: Block) {
        const rawItems = UiValues.optionalArray.convert(block.getValue('items'));
        const childBlocks = getChildren(block, block.getValue('#order'), undefined).filter(
          (entry): entry is Block => entry instanceof Block
        );
        const entries = resolveTabEntries(rawItems, childBlocks);
        const index = entries.findIndex((entry) => entry.childBlock === child);
        if (index >= 0) {
          block.updateValue('selectedIndex', index);
          if (block.getOptionalProps().includes('activeKey')) {
            block.updateValue('activeKey', entries[index].key);
          }
        }
      },
    },
  }
);
