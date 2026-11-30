import React from 'react';
import {Badge, type BadgeProps} from 'antd';
import type {RibbonProps, RibbonRef} from 'antd/es/badge/Ribbon.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, renderChildren, useBlockProps} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {
  mergeUiProps,
  uiAddonsProperty,
  uiClassProperty,
  uiCommonAttributes,
  uiCommonConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';

const badgeStatuses = ['success', 'processing', 'default', 'error', 'warning'] as const;
const badgeSizes = ['small', 'medium'] as const;
const ribbonPlacements = ['start', 'end'] as const;

const badgePropMap = {
  count: {value: UiValues.any},
  showZero: {value: UiValues.optionalBoolean},
  overflowCount: {value: UiValues.optionalNumber},
  dot: {value: UiValues.optionalBoolean},
  status: {value: UiValues.optionalSelect, options: badgeStatuses},
  color: {value: UiValues.optionalString},
  text: {value: UiValues.any},
  title: {value: UiValues.optionalString},
  size: {value: UiValues.optionalSelect, options: badgeSizes},
};

const badgeRibbonPropMap = {
  text: {value: UiValues.any},
  color: {value: UiValues.optionalString},
  placement: {value: UiValues.optionalSelect, options: ribbonPlacements},
};

const badgeOmitKeys = new Set(['children', 'ref']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function mergeRootStyles(nativeStyles: unknown, rootStyle: Record<string, unknown> | undefined) {
  if (!rootStyle) return undefined;
  const baseStyles = isPlainObject(nativeStyles) ? nativeStyles : undefined;
  const nativeRootStyle = isPlainObject(baseStyles?.root) ? baseStyles.root : undefined;
  return {
    ...baseStyles,
    root: {
      ...nativeRootStyle,
      ...rootStyle,
    },
  };
}

export function UiBadge({block}: {block: Block}) {
  const {style, className, nativeProps, children, ref, wrap} = useUiComp<HTMLSpanElement>(block);
  const {count, showZero, overflowCount, dot, status, color, text, title, size} = useBlockProps(block, badgePropMap);

  const rootStyle = isPlainObject(style) ? style : undefined;
  const shortcuts: Record<string, unknown> = {
    count: count !== undefined ? (typeof count === 'number' ? count : renderUiNode(count)) : undefined,
    showZero,
    overflowCount,
    dot,
    status: status as BadgeProps['status'],
    color,
    text: text !== undefined ? renderUiNode(text) : undefined,
    title,
    size: size as BadgeProps['size'],
    styles: mergeRootStyles(nativeProps?.styles, rootStyle),
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {className, omitKeys: badgeOmitKeys});

  return wrap(
    <Badge ref={ref} {...(mergedProps as BadgeProps)}>
      {children.length ? renderChildren(children) : undefined}
    </Badge>
  );
}

export function UiBadgeRibbon({block}: {block: Block}) {
  const {style, className, nativeProps, children, ref, wrap} = useUiComp<RibbonRef>(block);
  const {text, color, placement} = useBlockProps(block, badgeRibbonPropMap);

  const blockStyle = isPlainObject(style) ? style : undefined;
  const rootStyle = children.length === 0 ? {minWidth: 80, minHeight: 36, ...blockStyle} : blockStyle;
  const nativeRootClass =
    typeof nativeProps?.rootClassName === 'string' && nativeProps.rootClassName ? nativeProps.rootClassName : undefined;
  const rootClassName = [nativeRootClass, className].filter(Boolean).join(' ') || undefined;

  const shortcuts: Record<string, unknown> = {
    text: text !== undefined ? renderUiNode(text) : undefined,
    color,
    placement: placement as RibbonProps['placement'],
    styles: mergeRootStyles(nativeProps?.styles, rootStyle),
    rootClassName,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {omitKeys: badgeOmitKeys});

  return wrap(
    <Badge.Ribbon ref={ref} {...(mergedProps as RibbonProps)}>
      {children.length ? renderChildren(children) : undefined}
    </Badge.Ribbon>
  );
}

const badgeOptional: Record<string, PropDesc> = {
  overflowCount: {name: 'overflowCount', type: 'number', default: 99, min: 0, step: 1},
  text: {name: 'text', type: 'any'},
  title: {name: 'title', type: 'string'},
  size: {name: 'size', type: 'select', options: badgeSizes},
  props: uiNativePropsProperty,
  addons: uiAddonsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'badge',
    icon: 'antd:bell',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'count', type: 'any', types: ['number', 'string']},
      {name: 'showZero', type: 'toggle'},
      {name: 'dot', type: 'toggle'},
      {name: 'status', type: 'select', options: badgeStatuses},
      {name: 'color', type: 'color'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: badgeOptional,
    optionalSuggestions: ['overflowCount', 'text', 'size', 'addons'],
    init: {count: 5},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiBadge}}
);

const badgeRibbonOptional: Record<string, PropDesc> = {
  props: uiNativePropsProperty,
  addons: uiAddonsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'badge-ribbon',
    icon: 'antd:tag',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'text', type: 'any'},
      {name: 'color', type: 'color'},
      {name: 'placement', type: 'select', options: ribbonPlacements, default: 'end'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: badgeRibbonOptional,
    optionalSuggestions: ['addons'],
    init: {text: 'Ribbon'},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiBadgeRibbon}}
);
