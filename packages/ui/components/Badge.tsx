import React, {type CSSProperties, type Ref, useMemo} from 'react';
import {Badge, type BadgeProps} from 'antd';
import type {RibbonProps, RibbonRef} from 'antd/es/badge/Ribbon.js';
import {Block, defaultConfigs, globalFunctions, type PropDesc} from '@ticlo/core';
import {useBlockProps} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {
  addonMetaKey,
  addonWrapperMetaKey,
  cloneWithAddonProps,
  mergeAddonRefs,
  type UiAddonProps,
} from '../util/addons.tsx';
import {mergeUiProps, uiClassProperty, uiNativePropsProperty, uiStyleProperty} from '../util/props.ts';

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
  style: {value: UiValues.optionalObject},
  className: {value: UiValues.optionalString, name: 'class'},
  nativeProps: {value: UiValues.optionalObject, name: 'props'},
};

const ribbonPropMap = {
  text: {value: UiValues.any},
  color: {value: UiValues.optionalString},
  placement: {value: UiValues.optionalSelect, options: ribbonPlacements},
  style: {value: UiValues.optionalObject},
  className: {value: UiValues.optionalString, name: 'class'},
  nativeProps: {value: UiValues.optionalObject, name: 'props'},
};

const badgeOmitKeys = new Set(['children', 'ref']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function mergeRootStyles(nativeStyles: unknown, rootStyle: CSSProperties | undefined) {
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

export function BadgeAddon({block, children, wrapperStyle, wrapperRef, ref: externalRef, ...rest}: UiAddonProps) {
  const {count, showZero, overflowCount, dot, status, color, text, title, size, style, className, nativeProps} =
    useBlockProps(block, badgePropMap);
  const {className: restClassName, ...restProps} = rest;
  const combinedClassName =
    [typeof restClassName === 'string' ? restClassName : undefined, className].filter(Boolean).join(' ') || undefined;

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
    styles: mergeRootStyles(nativeProps?.styles, wrapperStyle),
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {
    style,
    className: combinedClassName,
    omitKeys: badgeOmitKeys,
  });
  const mergedRef = useMemo(
    () =>
      mergeAddonRefs(wrapperRef as Ref<HTMLSpanElement> | undefined, externalRef as Ref<HTMLSpanElement> | undefined),
    [wrapperRef, externalRef]
  );

  return (
    <Badge {...restProps} ref={mergedRef} {...(mergedProps as BadgeProps)}>
      {children}
    </Badge>
  );
}

export function RibbonAddon({block, children, wrapperStyle, wrapperRef, ref: externalRef, ...rest}: UiAddonProps) {
  const {text, color, placement, style, className, nativeProps} = useBlockProps(block, ribbonPropMap);

  const shortcuts: Record<string, unknown> = {
    text: text !== undefined ? renderUiNode(text) : undefined,
    color,
    placement: placement as RibbonProps['placement'],
    styles: mergeRootStyles(nativeProps?.styles, wrapperStyle),
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: badgeOmitKeys});
  const mergedRef = useMemo(
    () => mergeAddonRefs(wrapperRef as Ref<RibbonRef> | undefined, externalRef as Ref<RibbonRef> | undefined),
    [wrapperRef, externalRef]
  );

  return (
    <Badge.Ribbon ref={mergedRef} {...(mergedProps as RibbonProps)}>
      {cloneWithAddonProps(children, rest)}
    </Badge.Ribbon>
  );
}

const badgeOptional: Record<string, PropDesc> = {
  overflowCount: {name: 'overflowCount', type: 'number', default: 99, min: 0, step: 1},
  text: {name: 'text', type: 'any'},
  title: {name: 'title', type: 'string'},
  size: {name: 'size', type: 'select', options: badgeSizes},
  style: uiStyleProperty,
  class: uiClassProperty,
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'badge',
    icon: 'antd:bell',
    tags: ['ui-addon'],
    configs: defaultConfigs,
    properties: [
      {name: 'count', type: 'any', types: ['number', 'string']},
      {name: 'showZero', type: 'toggle'},
      {name: 'dot', type: 'toggle'},
      {name: 'status', type: 'select', options: badgeStatuses},
      {name: 'color', type: 'color'},
    ],
    optional: badgeOptional,
    optionalSuggestions: ['overflowCount', 'size', 'style', 'props'],
    init: {count: 5},
  },
  'ui',
  undefined,
  {meta: {[addonMetaKey]: BadgeAddon, [addonWrapperMetaKey]: true}}
);

const ribbonOptional: Record<string, PropDesc> = {
  style: uiStyleProperty,
  class: uiClassProperty,
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'ribbon',
    icon: 'antd:tag',
    tags: ['ui-addon'],
    configs: defaultConfigs,
    properties: [
      {name: 'text', type: 'any'},
      {name: 'color', type: 'color'},
      {name: 'placement', type: 'select', options: ribbonPlacements, default: 'end'},
    ],
    optional: ribbonOptional,
    optionalSuggestions: ['style', 'props'],
    init: {text: 'Ribbon'},
  },
  'ui',
  undefined,
  {meta: {[addonMetaKey]: RibbonAddon, [addonWrapperMetaKey]: true}}
);
