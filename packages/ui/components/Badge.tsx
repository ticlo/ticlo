import React, {type CSSProperties} from 'react';
import {Badge, type BadgeProps} from 'antd';
import type {RibbonProps, RibbonRef} from 'antd/es/badge/Ribbon.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, renderChildren, useBlockProps} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {
  mergeUiProps,
  uiClassProperty,
  uiCommonAttributes,
  uiCommonConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {useUiOptional} from '../util/useUiOptional.ts';

const badgeStatuses = ['success', 'processing', 'default', 'error', 'warning'] as const;
const badgeSizes = ['small', 'medium'] as const;
const ribbonPlacements = ['start', 'end'] as const;

const badgePropMap = {
  count: {value: UiValues.any},
  showZero: {value: UiValues.optionalBoolean},
  dot: {value: UiValues.optionalBoolean},
  status: {value: UiValues.optionalSelect, options: badgeStatuses},
  color: {value: UiValues.optionalString},
  text: {value: UiValues.any},
};

const badgeOptionalMap = {
  overflowCount: {value: UiValues.optionalNumber},
  title: {value: UiValues.optionalString},
  size: {value: UiValues.optionalSelect, options: badgeSizes},
};

const ribbonPropMap = {
  text: {value: UiValues.any},
  color: {value: UiValues.optionalString},
  placement: {value: UiValues.optionalSelect, options: ribbonPlacements},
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

function mergeRootClassNames(nativeClassNames: unknown, rootClassName: string | undefined) {
  if (!rootClassName) return undefined;
  const baseClassNames = isPlainObject(nativeClassNames) ? nativeClassNames : undefined;
  const nativeRootClass =
    typeof baseClassNames?.root === 'string' && baseClassNames.root ? baseClassNames.root : undefined;
  return {
    ...baseClassNames,
    root: nativeRootClass ? `${nativeRootClass} ${rootClassName}` : rootClassName,
  };
}

export function UiBadgeBox({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<HTMLSpanElement>(block);
  const {count, showZero, dot, status, color, text} = useBlockProps(block, badgePropMap);
  const {
    optional: {overflowCount, title, size},
    nativeProps,
  } = useUiOptional(block, badgeOptionalMap);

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
    styles: mergeRootStyles(nativeProps?.styles, style as CSSProperties | undefined),
    classNames: mergeRootClassNames(nativeProps?.classNames, className),
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {omitKeys: badgeOmitKeys});

  return wrap(
    <Badge ref={ref} {...(mergedProps as BadgeProps)}>
      {children.length ? renderChildren(children) : undefined}
    </Badge>
  );
}

export function UiRibbonBox({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<RibbonRef>(block);
  const {text, color, placement} = useBlockProps(block, ribbonPropMap);
  const {nativeProps} = useUiOptional(block);

  const shortcuts: Record<string, unknown> = {
    text: text !== undefined ? renderUiNode(text) : undefined,
    color,
    placement: placement as RibbonProps['placement'],
    styles: mergeRootStyles(nativeProps?.styles, style as CSSProperties | undefined),
    classNames: mergeRootClassNames(nativeProps?.classNames, className),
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
  title: {name: 'title', type: 'string'},
  size: {name: 'size', type: 'select', options: badgeSizes},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'badge-box',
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
      {name: 'text', type: 'any'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: badgeOptional,
    optionalSuggestions: ['overflowCount', 'size', 'props'],
    init: {count: 5},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiBadgeBox}}
);

const ribbonOptional: Record<string, PropDesc> = {
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'ribbon-box',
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
    optional: ribbonOptional,
    optionalSuggestions: ['props'],
    init: {text: 'Ribbon'},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiRibbonBox}}
);
