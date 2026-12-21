import React from 'react';
import {Col, Row, type ColProps, type RowProps} from 'antd';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, renderChildren, useBlockProps} from '@ticlo/react';
import {UiValues} from '../util/UiValues.ts';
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

const rowAligns = ['top', 'middle', 'bottom', 'stretch'] as const;
const rowJustifies = ['start', 'end', 'center', 'space-around', 'space-between', 'space-evenly'] as const;

function optionalEnumOrObject<T extends string>(allowed: readonly T[]) {
  return {
    convert: (value: unknown): T | Record<string, unknown> | undefined => {
      if (typeof value === 'string' && (allowed as readonly string[]).includes(value)) return value as T;
      return UiValues.optionalObject.convert(value);
    },
    desc: {type: 'select'} as Omit<PropDesc, 'name'>,
  };
}

const optionalNumOrObject = {
  convert: (value: unknown): number | Record<string, unknown> | undefined => {
    const num = UiValues.optionalNumber.convert(value);
    if (num !== undefined) return num;
    return UiValues.optionalObject.convert(value);
  },
  desc: {type: 'any', types: ['number', 'object']} as Omit<PropDesc, 'name'>,
};

const optionalGutter = {
  convert: (value: unknown): RowProps['gutter'] | undefined => {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (Array.isArray(value)) return value as RowProps['gutter'];
    return UiValues.optionalObject.convert(value) as RowProps['gutter'] | undefined;
  },
  desc: {type: 'any', types: ['number', 'array', 'object']} as Omit<PropDesc, 'name'>,
};

const rowPropMap = {
  gutter: {value: optionalGutter},
  align: {value: optionalEnumOrObject(rowAligns)},
  justify: {value: optionalEnumOrObject(rowJustifies)},
  wrap: {value: UiValues.optionalBoolean},
};

const colPropMap = {
  span: {value: UiValues.optionalNumber},
  offset: {value: UiValues.optionalNumber},
  flex: {value: UiValues.optionalStrOrNum},
  order: {value: UiValues.optionalNumber},
};

const colOptionalMap = {
  push: {value: UiValues.optionalNumber},
  pull: {value: UiValues.optionalNumber},
  xs: {value: optionalNumOrObject},
  sm: {value: optionalNumOrObject},
  md: {value: optionalNumOrObject},
  lg: {value: optionalNumOrObject},
  xl: {value: optionalNumOrObject},
  xxl: {value: optionalNumOrObject},
};

const gridOmitKeys = new Set(['children', 'ref']);

function withEmptyFallbackStyle(
  style: unknown,
  isEmpty: boolean,
  fallback: React.CSSProperties
): React.CSSProperties | undefined {
  if (!isEmpty) return style as React.CSSProperties | undefined;
  return style && typeof style === 'object' ? {...fallback, ...(style as React.CSSProperties)} : fallback;
}

export function UiRow({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<HTMLDivElement>(block);
  const {gutter, align, justify, wrap: rowWrap} = useBlockProps(block, rowPropMap);
  const {nativeProps} = useUiOptional(block);

  const rowStyle = withEmptyFallbackStyle(style, children.length === 0, {minWidth: 32, minHeight: 32});
  const shortcuts: Record<string, unknown> = {
    gutter,
    align: align as RowProps['align'],
    justify: justify as RowProps['justify'],
    wrap: rowWrap,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {
    style: rowStyle,
    className,
    omitKeys: gridOmitKeys,
  });

  return wrap(
    <Row ref={ref} {...(mergedProps as RowProps)}>
      {children.length ? renderChildren(children) : undefined}
    </Row>
  );
}

export function UiCol({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<HTMLDivElement>(block);
  const {span, offset, flex, order} = useBlockProps(block, colPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, colOptionalMap);

  const colStyle = withEmptyFallbackStyle(style, children.length === 0, {minWidth: 32, minHeight: 32});
  const shortcuts: Record<string, unknown> = {
    span,
    offset,
    flex,
    order,
    push: opt.push,
    pull: opt.pull,
    xs: opt.xs as ColProps['xs'],
    sm: opt.sm as ColProps['sm'],
    md: opt.md as ColProps['md'],
    lg: opt.lg as ColProps['lg'],
    xl: opt.xl as ColProps['xl'],
    xxl: opt.xxl as ColProps['xxl'],
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {
    style: colStyle,
    className,
    omitKeys: gridOmitKeys,
  });

  return wrap(
    <Col ref={ref} {...(mergedProps as ColProps)}>
      {children.length ? renderChildren(children) : undefined}
    </Col>
  );
}

const rowOptional: Record<string, PropDesc> = {
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'row',
    icon: 'svg:table-columns',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'gutter', type: 'any', types: ['number', 'array', 'object']},
      {name: 'align', type: 'select', options: rowAligns},
      {name: 'justify', type: 'select', options: rowJustifies},
      {name: 'wrap', type: 'toggle', default: true},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: rowOptional,
    optionalSuggestions: ['props'],
    init: {
      'gutter': 16,
      '#order': ['col1', 'col2'],
      'col1': {'#is': 'ui:col', 'span': 12},
      'col2': {'#is': 'ui:col', 'span': 12},
    },
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiRow}}
);

const colOptional: Record<string, PropDesc> = {
  push: {name: 'push', type: 'number', min: 0, max: 24, step: 1},
  pull: {name: 'pull', type: 'number', min: 0, max: 24, step: 1},
  xs: {name: 'xs', type: 'any', types: ['number', 'object']},
  sm: {name: 'sm', type: 'any', types: ['number', 'object']},
  md: {name: 'md', type: 'any', types: ['number', 'object']},
  lg: {name: 'lg', type: 'any', types: ['number', 'object']},
  xl: {name: 'xl', type: 'any', types: ['number', 'object']},
  xxl: {name: 'xxl', type: 'any', types: ['number', 'object']},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'col',
    icon: 'svg:square',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'span', type: 'number', min: 0, max: 24, step: 1, pinned: true},
      {name: 'offset', type: 'number', min: 0, max: 24, step: 1},
      {name: 'flex', type: 'any', types: ['number', 'string']},
      {name: 'order', type: 'number', step: 1},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: colOptional,
    optionalSuggestions: ['xs', 'sm', 'md', 'lg', 'xl', 'xxl', 'push', 'pull', 'props'],
    init: {span: 12},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiCol}}
);
