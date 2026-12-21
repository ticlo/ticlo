import React from 'react';
import {Layout} from 'antd';
import type {BasicProps} from 'antd/es/layout/layout.js';
import type {CollapseType, SiderProps, SiderTheme} from 'antd/es/layout/Sider.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, renderChildren, useBlockProps, useControlValue} from '@ticlo/react';
import {emitUiEvent} from '../util/UiEvent.ts';
import {renderUiNode, UiValues} from '../util/UiValues.ts';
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
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';

const siderThemes = ['dark', 'light'] as const;
const siderBreakpoints = ['xs', 'sm', 'md', 'lg', 'xl', 'xxl'] as const;

const layoutPropMap = {
  hasSider: {value: UiValues.optionalBoolean},
};

const siderPropMap = {
  collapsed: {value: UiValues.optionalBoolean},
  collapsible: {value: UiValues.optionalBoolean},
  width: {value: UiValues.optionalStrOrNum},
  collapsedWidth: {value: UiValues.optionalStrOrNum},
  theme: {value: UiValues.optionalSelect, options: siderThemes},
  breakpoint: {value: UiValues.optionalSelect, options: siderBreakpoints},
};

const siderOptionalMap = {
  defaultCollapsed: {value: UiValues.optionalBoolean},
  reverseArrow: {value: UiValues.optionalBoolean},
  trigger: {value: UiValues.any},
  zeroWidthTriggerStyle: {value: UiValues.optionalObject},
  classNames: {value: UiValues.optionalObject},
  styles: {value: UiValues.optionalObject},
  broken: UiOptional.output,
  onCollapse: UiOptional.event,
  onBreakpoint: UiOptional.event,
};

const layoutOmitKeys = new Set(['children', 'ref']);

function withEmptyFallbackStyle(
  style: unknown,
  isEmpty: boolean,
  fallback: React.CSSProperties
): React.CSSProperties | undefined {
  if (!isEmpty) return style as React.CSSProperties | undefined;
  return style && typeof style === 'object' ? {...fallback, ...(style as React.CSSProperties)} : fallback;
}

export function UiLayout({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<HTMLElement>(block);
  const {hasSider} = useBlockProps(block, layoutPropMap);
  const {nativeProps} = useUiOptional(block);

  const layoutStyle = withEmptyFallbackStyle(style, children.length === 0, {minWidth: 32, minHeight: 32});
  const mergedProps = mergeUiProps(
    nativeProps,
    {hasSider},
    {
      style: layoutStyle,
      className,
      omitKeys: layoutOmitKeys,
    }
  );

  return wrap(
    <Layout ref={ref} {...(mergedProps as BasicProps)}>
      {children.length ? renderChildren(children) : undefined}
    </Layout>
  );
}

function createLayoutSection(Component: typeof Layout.Header | typeof Layout.Content | typeof Layout.Footer) {
  return function UiLayoutSection({block}: {block: Block}) {
    const {style, className, children, ref, wrap} = useUiComp<HTMLElement>(block);
    const {nativeProps} = useUiOptional(block);

    const sectionStyle = withEmptyFallbackStyle(style, children.length === 0, {minWidth: 32, minHeight: 32});
    const mergedProps = mergeUiProps(
      nativeProps,
      {},
      {
        style: sectionStyle,
        className,
        omitKeys: layoutOmitKeys,
      }
    );

    return wrap(
      <Component ref={ref} {...(mergedProps as BasicProps)}>
        {children.length ? renderChildren(children) : undefined}
      </Component>
    );
  };
}

export const UiLayoutHeader = createLayoutSection(Layout.Header);
export const UiLayoutContent = createLayoutSection(Layout.Content);
export const UiLayoutFooter = createLayoutSection(Layout.Footer);

export function UiLayoutSider({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<HTMLDivElement>(block);
  const {collapsed, collapsible, width, collapsedWidth, theme, breakpoint} = useBlockProps(block, siderPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, siderOptionalMap);
  const [controlCollapsed, setCollapsed] = useControlValue(block, 'collapsed', collapsed);

  const nativeOnCollapse = typeof nativeProps?.onCollapse === 'function' ? nativeProps.onCollapse : undefined;
  const handleCollapse = (nextCollapsed: boolean, type: CollapseType) => {
    setCollapsed(nextCollapsed);
    nativeOnCollapse?.(nextCollapsed, type);
    if (opt.onCollapse) {
      emitUiEvent(block, 'onCollapse', 'collapse', {collapsed: nextCollapsed, type});
    }
  };

  const nativeOnBreakpoint = typeof nativeProps?.onBreakpoint === 'function' ? nativeProps.onBreakpoint : undefined;
  const handleBreakpoint =
    opt.broken || opt.onBreakpoint || nativeOnBreakpoint
      ? (broken: boolean) => {
          if (opt.broken) {
            block.updateValue('broken', broken);
          }
          nativeOnBreakpoint?.(broken);
          if (opt.onBreakpoint) {
            emitUiEvent(block, 'onBreakpoint', 'breakpoint', {broken});
          }
        }
      : undefined;

  const siderStyle = withEmptyFallbackStyle(style, children.length === 0, {minHeight: 32});
  const shortcuts: Record<string, unknown> = {
    ...(controlCollapsed !== undefined ? {collapsed: controlCollapsed} : undefined),
    collapsible,
    width,
    collapsedWidth,
    theme: theme as SiderTheme | undefined,
    breakpoint: breakpoint as SiderProps['breakpoint'],
    defaultCollapsed: opt.defaultCollapsed,
    reverseArrow: opt.reverseArrow,
    trigger: opt.trigger !== undefined ? renderUiNode(opt.trigger) : undefined,
    zeroWidthTriggerStyle: opt.zeroWidthTriggerStyle as React.CSSProperties | undefined,
    classNames: opt.classNames as SiderProps['classNames'],
    styles: opt.styles as SiderProps['styles'],
    onCollapse: handleCollapse,
    ...(handleBreakpoint ? {onBreakpoint: handleBreakpoint} : undefined),
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {
    style: siderStyle,
    className,
    omitKeys: layoutOmitKeys,
  });

  return wrap(
    <Layout.Sider ref={ref} {...(mergedProps as SiderProps)}>
      {children.length ? renderChildren(children) : undefined}
    </Layout.Sider>
  );
}

globalFunctions.addFactory(
  null,
  {
    name: 'layout',
    icon: 'svg:table-columns',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [{name: 'hasSider', type: 'toggle'}, uiStyleProperty, uiClassProperty],
    optional: {
      props: uiNativePropsProperty,
    },
    init: {
      '#order': ['header', 'content', 'footer'],
      'header': {'#is': 'ui:layout-header', 'content': 'Header'},
      'content': {'#is': 'ui:layout-content', 'content': 'Content'},
      'footer': {'#is': 'ui:layout-footer', 'content': 'Footer'},
    },
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiLayout}}
);

for (const [name, renderer] of [
  ['layout-header', UiLayoutHeader],
  ['layout-content', UiLayoutContent],
  ['layout-footer', UiLayoutFooter],
] as const) {
  globalFunctions.addFactory(
    null,
    {
      name,
      icon: 'svg:table-columns',
      tags: ['react-comp'],
      childrenTags: ['react-comp'],
      configs: uiCommonConfigs,
      attributes: uiCommonAttributes,
      properties: [uiStyleProperty, uiClassProperty],
      optional: {
        props: uiNativePropsProperty,
      },
      init: {},
    },
    'ui',
    undefined,
    {meta: {[metaKey]: renderer}}
  );
}

const siderOptional: Record<string, PropDesc> = {
  defaultCollapsed: {name: 'defaultCollapsed', type: 'toggle', default: false},
  reverseArrow: {name: 'reverseArrow', type: 'toggle', default: false},
  trigger: uiNodeSlot('trigger', ['string', 'block', 'toggle']),
  zeroWidthTriggerStyle: {name: 'zeroWidthTriggerStyle', type: 'object'},
  classNames: {name: 'classNames', type: 'object'},
  styles: {name: 'styles', type: 'object'},
  broken: {name: 'broken', type: 'toggle', readonly: true},
  onCollapse: {name: 'onCollapse', type: 'event', readonly: true},
  onBreakpoint: {name: 'onBreakpoint', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'layout-sider',
    icon: 'svg:table-columns',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'collapsed', type: 'toggle', pinned: true},
      {name: 'collapsible', type: 'toggle', default: false},
      {name: 'width', type: 'any', types: ['number', 'string'], default: 200},
      {name: 'collapsedWidth', type: 'any', types: ['number', 'string'], default: 80},
      {name: 'theme', type: 'select', options: siderThemes, default: 'dark'},
      {name: 'breakpoint', type: 'select', options: siderBreakpoints},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: siderOptional,
    optionalSuggestions: [
      'defaultCollapsed',
      'reverseArrow',
      'trigger',
      'broken',
      'onCollapse',
      'onBreakpoint',
      'props',
    ],
    init: {width: 200, theme: 'dark'},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiLayoutSider}}
);
