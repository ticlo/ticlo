import React from 'react';
import {Avatar, type AvatarProps} from 'antd';
import type {AvatarGroupProps, AvatarGroupRef} from 'antd/es/avatar/AvatarGroup.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, renderChildren, useBlockProps, useResolvedFilePath} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {
  mergeUiProps,
  uiBlockSlot,
  uiClassProperty,
  uiCommonAttributes,
  uiCommonConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {useUiOptional} from '../util/useUiOptional.ts';

const avatarShapes = ['circle', 'square'] as const;

const avatarPropMap = {
  src: {value: UiValues.any},
  icon: {value: UiValues.any},
  size: {value: UiValues.any},
  shape: {value: UiValues.optionalSelect, options: avatarShapes},
};

const avatarOptionalMap = {
  alt: {value: UiValues.optionalString},
  gap: {value: UiValues.optionalNumber},
  draggable: {value: UiValues.optionalBoolean},
};

const avatarOmitKeys = new Set(['children', 'ref']);

export function UiAvatar({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<HTMLSpanElement>(block);
  const {src, icon, size, shape} = useBlockProps(block, avatarPropMap);
  const {
    optional: {alt, gap, draggable},
    nativeProps,
  } = useUiOptional(block, avatarOptionalMap);
  const resolvedSrc = useResolvedFilePath(block, typeof src === 'string' ? src : undefined);

  const shortcuts: Record<string, unknown> = {
    src: src !== undefined ? (typeof src === 'string' ? resolvedSrc : renderUiNode(src)) : undefined,
    alt,
    icon: icon !== undefined ? renderUiNode(icon) : undefined,
    size: size as AvatarProps['size'],
    shape: shape as AvatarProps['shape'],
    gap,
    draggable,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: avatarOmitKeys});

  return wrap(
    <Avatar ref={ref} {...(mergedProps as AvatarProps)}>
      {children.length ? renderChildren(children) : undefined}
    </Avatar>
  );
}

const avatarOptional: Record<string, PropDesc> = {
  alt: {name: 'alt', type: 'string'},
  gap: {name: 'gap', type: 'number', default: 4, min: 0},
  draggable: {name: 'draggable', type: 'toggle'},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'avatar',
    icon: 'antd:user',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'content', type: 'any'},
      {name: 'src', type: 'file-path'},
      uiBlockSlot('icon'),
      {name: 'size', type: 'any', types: ['number', 'string', 'object']},
      {name: 'shape', type: 'select', options: avatarShapes, default: 'circle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: avatarOptional,
    optionalSuggestions: ['alt', 'gap'],
    init: {'content': 'U', '@d-seal': true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiAvatar}}
);

const avatarGroupPropMap = {
  size: {value: UiValues.any},
  shape: {value: UiValues.optionalSelect, options: avatarShapes},
  maxCount: {value: UiValues.optionalNumber},
};

export function UiAvatarGroup({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<AvatarGroupRef>(block);
  const {size, shape, maxCount} = useBlockProps(block, avatarGroupPropMap);
  const {nativeProps} = useUiOptional(block);

  const maxConfig =
    maxCount !== undefined
      ? {
          ...(nativeProps?.max && typeof nativeProps.max === 'object' ? (nativeProps.max as object) : undefined),
          count: maxCount,
        }
      : undefined;

  const groupStyle =
    children.length === 0
      ? {minWidth: 32, minHeight: 32, ...(style && typeof style === 'object' ? (style as object) : undefined)}
      : style;

  const shortcuts: Record<string, unknown> = {
    size: size as AvatarGroupProps['size'],
    shape: shape as AvatarGroupProps['shape'],
    max: maxConfig,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {
    style: groupStyle,
    className,
    omitKeys: avatarOmitKeys,
  });

  return wrap(
    <Avatar.Group ref={ref} {...(mergedProps as AvatarGroupProps)}>
      {children.length ? renderChildren(children) : undefined}
    </Avatar.Group>
  );
}

globalFunctions.addFactory(
  null,
  {
    name: 'avatar-group',
    icon: 'antd:user',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'size', type: 'any', types: ['number', 'string', 'object']},
      {name: 'shape', type: 'select', options: avatarShapes, default: 'circle'},
      {name: 'maxCount', type: 'number', min: 1, step: 1},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: {
      props: uiNativePropsProperty,
    },
    init: {
      '#order': ['avatar1', 'avatar2'],
      'avatar1': {'#is': 'ui:avatar', 'content': 'A', '@d-seal': true},
      'avatar2': {'#is': 'ui:avatar', 'content': 'B', '@d-seal': true},
    },
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiAvatarGroup}}
);
