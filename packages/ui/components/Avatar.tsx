import React from 'react';
import {Avatar, type AvatarProps} from 'antd';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, renderChildren, useBlockProps, useResolvedFilePath} from '@ticlo/react';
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

const avatarShapes = ['circle', 'square'] as const;

const avatarPropMap = {
  src: {value: UiValues.any},
  alt: {value: UiValues.optionalString},
  icon: {value: UiValues.any},
  size: {value: UiValues.any},
  shape: {value: UiValues.optionalSelect, options: avatarShapes},
  gap: {value: UiValues.optionalNumber},
  draggable: {value: UiValues.optionalBoolean},
};

const avatarOmitKeys = new Set(['children', 'ref']);

export function UiAvatar({block}: {block: Block}) {
  const {style, className, nativeProps, children, ref, wrap} = useUiComp<HTMLSpanElement>(block);
  const {src, alt, icon, size, shape, gap, draggable} = useBlockProps(block, avatarPropMap);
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
  addons: uiAddonsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'avatar',
    icon: 'antd:user',
    tags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'src', type: 'file-path'},
      {name: 'icon', type: 'any'},
      {name: 'size', type: 'any', types: ['number', 'string', 'object']},
      {name: 'shape', type: 'select', options: avatarShapes, default: 'circle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: avatarOptional,
    optionalSuggestions: ['alt', 'gap', 'addons'],
    init: {'@d-seal': true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiAvatar}}
);
