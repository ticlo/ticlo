import React from 'react';
import {Skeleton, type SkeletonProps} from 'antd';
import type {SkeletonRef} from 'antd/es/skeleton/Skeleton.js';
import type {AvatarProps as SkeletonAvatarProps} from 'antd/es/skeleton/Avatar.js';
import type {SkeletonButtonProps} from 'antd/es/skeleton/Button.js';
import type {SkeletonInputProps} from 'antd/es/skeleton/Input.js';
import type {SkeletonImageProps} from 'antd/es/skeleton/Image.js';
import type {SkeletonNodeProps} from 'antd/es/skeleton/Node.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, renderChildren, useBlockProps} from '@ticlo/react';
import {UiValues} from '../util/UiValues.ts';
import {
  mergeUiProps,
  uiClassProperty,
  uiCommonAttributes,
  uiCommonConfigs,
  uiLeafAttributes,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {useUiOptional} from '../util/useUiOptional.ts';

const skeletonSizes = ['small', 'medium', 'large'] as const;
const skeletonAvatarShapes = ['circle', 'square'] as const;
const skeletonButtonShapes = ['default', 'circle', 'round', 'square'] as const;

const skeletonPropMap = {
  loading: {value: UiValues.optionalBoolean},
  active: {value: UiValues.optionalBoolean},
  avatar: {value: UiValues.any},
  title: {value: UiValues.any},
  paragraph: {value: UiValues.any},
};

const skeletonOptionalMap = {
  round: {value: UiValues.optionalBoolean},
};

const skeletonAvatarPropMap = {
  active: {value: UiValues.optionalBoolean},
  size: {value: UiValues.any},
  shape: {value: UiValues.optionalSelect, options: skeletonAvatarShapes},
};

const skeletonButtonPropMap = {
  active: {value: UiValues.optionalBoolean},
  size: {value: UiValues.optionalSelect, options: skeletonSizes},
  shape: {value: UiValues.optionalSelect, options: skeletonButtonShapes},
  block: {value: UiValues.optionalBoolean},
};

const skeletonInputPropMap = {
  active: {value: UiValues.optionalBoolean},
  size: {value: UiValues.optionalSelect, options: skeletonSizes},
  block: {value: UiValues.optionalBoolean},
};

const skeletonElementPropMap = {
  active: {value: UiValues.optionalBoolean},
};

const skeletonOmitKeys = new Set(['children', 'ref']);
const skeletonWrapperOmitKeys = new Set(['children', 'ref', 'style', 'className']);

function buildWrapperProps(
  nativeProps: Record<string, unknown> | undefined,
  style: unknown,
  className?: string,
  isBlock?: boolean
) {
  const wrapperClass = [nativeProps?.className, className].filter(Boolean).join(' ') || undefined;
  const wrapperStyle: React.CSSProperties = {
    display: isBlock ? 'block' : 'inline-block',
    ...(isBlock ? {width: '100%'} : undefined),
    ...(nativeProps?.style as React.CSSProperties),
    ...(style as React.CSSProperties),
  };
  return {wrapperClass, wrapperStyle};
}

export function UiSkeleton({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<SkeletonRef>(block);
  const {loading, active, avatar, title, paragraph} = useBlockProps(block, skeletonPropMap);
  const {
    optional: {round},
    nativeProps,
  } = useUiOptional(block, skeletonOptionalMap);

  const shortcuts: Record<string, unknown> = {
    loading,
    active,
    avatar,
    title,
    paragraph,
    round,
  };
  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: skeletonOmitKeys});

  return wrap(
    <Skeleton ref={ref} {...(mergedProps as SkeletonProps)}>
      {children.length ? renderChildren(children) : undefined}
    </Skeleton>
  );
}

export function UiSkeletonAvatar({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp<HTMLSpanElement>(block, {noChildren: true});
  const {active, size, shape} = useBlockProps(block, skeletonAvatarPropMap);
  const {nativeProps} = useUiOptional(block);
  const mergedProps = mergeUiProps(nativeProps, {active, size, shape}, {omitKeys: skeletonWrapperOmitKeys});
  const {wrapperClass, wrapperStyle} = buildWrapperProps(nativeProps, style, className);

  return wrap(
    <span ref={ref} style={wrapperStyle} className={wrapperClass}>
      <Skeleton.Avatar {...(mergedProps as SkeletonAvatarProps)} />
    </span>
  );
}

export function UiSkeletonButton({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp<HTMLSpanElement>(block, {noChildren: true});
  const {active, size, shape, block: fullWidth} = useBlockProps(block, skeletonButtonPropMap);
  const {nativeProps} = useUiOptional(block);
  const mergedProps = mergeUiProps(
    nativeProps,
    {active, size, shape, block: fullWidth},
    {omitKeys: skeletonWrapperOmitKeys}
  );
  const {wrapperClass, wrapperStyle} = buildWrapperProps(nativeProps, style, className, Boolean(mergedProps.block));

  return wrap(
    <span ref={ref} style={wrapperStyle} className={wrapperClass}>
      <Skeleton.Button {...(mergedProps as SkeletonButtonProps)} />
    </span>
  );
}

export function UiSkeletonInput({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp<HTMLSpanElement>(block, {noChildren: true});
  const {active, size, block: fullWidth} = useBlockProps(block, skeletonInputPropMap);
  const {nativeProps} = useUiOptional(block);
  const mergedProps = mergeUiProps(nativeProps, {active, size, block: fullWidth}, {omitKeys: skeletonWrapperOmitKeys});
  const {wrapperClass, wrapperStyle} = buildWrapperProps(nativeProps, style, className, Boolean(mergedProps.block));

  return wrap(
    <span ref={ref} style={wrapperStyle} className={wrapperClass}>
      <Skeleton.Input {...(mergedProps as SkeletonInputProps)} />
    </span>
  );
}

export function UiSkeletonImage({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp<HTMLSpanElement>(block, {noChildren: true});
  const {active} = useBlockProps(block, skeletonElementPropMap);
  const {nativeProps} = useUiOptional(block);
  const mergedProps = mergeUiProps(nativeProps, {active}, {omitKeys: skeletonWrapperOmitKeys});
  const {wrapperClass, wrapperStyle} = buildWrapperProps(nativeProps, style, className);

  return wrap(
    <span ref={ref} style={wrapperStyle} className={wrapperClass}>
      <Skeleton.Image {...(mergedProps as SkeletonImageProps)} />
    </span>
  );
}

export function UiSkeletonNode({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<HTMLSpanElement>(block);
  const {active} = useBlockProps(block, skeletonElementPropMap);
  const {nativeProps} = useUiOptional(block);
  const mergedProps = mergeUiProps(nativeProps, {active}, {omitKeys: skeletonWrapperOmitKeys});
  const {wrapperClass, wrapperStyle} = buildWrapperProps(nativeProps, style, className);

  return wrap(
    <span ref={ref} style={wrapperStyle} className={wrapperClass}>
      <Skeleton.Node {...(mergedProps as SkeletonNodeProps)}>
        {children.length ? renderChildren(children) : undefined}
      </Skeleton.Node>
    </span>
  );
}

const commonSkeletonOptional: Record<string, PropDesc> = {
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'skeleton',
    icon: 'svg:bars-staggered',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'loading', type: 'toggle', default: true},
      {name: 'active', type: 'toggle'},
      {name: 'avatar', type: 'any', types: ['toggle', 'object']},
      {name: 'title', type: 'any', types: ['toggle', 'object']},
      {name: 'paragraph', type: 'any', types: ['toggle', 'object']},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: {
      round: {name: 'round', type: 'toggle'},
      ...commonSkeletonOptional,
    },
    optionalSuggestions: ['round'],
    init: {},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiSkeleton}}
);

globalFunctions.addFactory(
  null,
  {
    name: 'skeleton-avatar',
    icon: 'svg:bars-staggered',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      {name: 'active', type: 'toggle'},
      {name: 'size', type: 'any', types: ['number', 'string']},
      {name: 'shape', type: 'select', options: skeletonAvatarShapes, default: 'circle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: commonSkeletonOptional,
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiSkeletonAvatar}}
);

globalFunctions.addFactory(
  null,
  {
    name: 'skeleton-button',
    icon: 'svg:bars-staggered',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      {name: 'active', type: 'toggle'},
      {name: 'size', type: 'select', options: skeletonSizes, default: 'medium'},
      {name: 'shape', type: 'select', options: skeletonButtonShapes, default: 'default'},
      {name: 'block', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: commonSkeletonOptional,
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiSkeletonButton}}
);

globalFunctions.addFactory(
  null,
  {
    name: 'skeleton-input',
    icon: 'svg:bars-staggered',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      {name: 'active', type: 'toggle'},
      {name: 'size', type: 'select', options: skeletonSizes, default: 'medium'},
      {name: 'block', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: commonSkeletonOptional,
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiSkeletonInput}}
);

globalFunctions.addFactory(
  null,
  {
    name: 'skeleton-image',
    icon: 'svg:bars-staggered',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [{name: 'active', type: 'toggle'}, uiStyleProperty, uiClassProperty],
    optional: commonSkeletonOptional,
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiSkeletonImage}}
);

globalFunctions.addFactory(
  null,
  {
    name: 'skeleton-node',
    icon: 'svg:bars-staggered',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [{name: 'active', type: 'toggle'}, uiStyleProperty, uiClassProperty],
    optional: commonSkeletonOptional,
    init: {},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiSkeletonNode}}
);
