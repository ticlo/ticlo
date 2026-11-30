import React, {useMemo} from 'react';
import {Card, type CardProps} from 'antd';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, renderChildren, useBlockProps} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {
  mergeUiProps,
  uiAddonsProperty,
  uiClassProperty,
  uiCommonAttributes,
  uiCommonConfigs,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';

const cardSizes = ['small', 'medium'] as const;
const cardVariants = ['outlined', 'borderless'] as const;

const cardPropMap = {
  title: {value: UiValues.any},
  extra: {value: UiValues.any},
  cover: {value: UiValues.any},
  actions: {value: UiValues.optionalArray},
  size: {value: UiValues.optionalSelect, options: cardSizes},
  variant: {value: UiValues.optionalSelect, options: cardVariants},
  hoverable: {value: UiValues.optionalBoolean},
  loading: {value: UiValues.optionalBoolean},
};

const cardMetaPropMap = {
  avatar: {value: UiValues.any},
  title: {value: UiValues.any},
  description: {value: UiValues.any},
};

const cardOmitKeys = new Set(['children', 'ref']);

export function UiCard({block}: {block: Block}) {
  const {style, className, nativeProps, children, ref, wrap} = useUiComp<HTMLDivElement>(block);
  const {title, extra, cover, actions, size, variant, hoverable, loading} = useBlockProps(block, cardPropMap);
  const renderedActions = useMemo(() => (actions ? actions.map((item) => renderUiNode(item)) : undefined), [actions]);

  const shortcuts: Record<string, unknown> = {
    title: title !== undefined ? renderUiNode(title) : undefined,
    extra: extra !== undefined ? renderUiNode(extra) : undefined,
    cover: cover !== undefined ? renderUiNode(cover) : undefined,
    actions: renderedActions,
    size: size as CardProps['size'],
    variant: variant as CardProps['variant'],
    hoverable,
    loading,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: cardOmitKeys});

  return wrap(
    <Card ref={ref} {...(mergedProps as CardProps)}>
      {children.length ? renderChildren(children) : undefined}
    </Card>
  );
}

export function UiCardMeta({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp<React.ComponentRef<typeof Card.Meta>>(block, {
    noChildren: true,
  });
  const {avatar, title, description} = useBlockProps(block, cardMetaPropMap);

  const shortcuts: Record<string, unknown> = {
    avatar: avatar !== undefined ? renderUiNode(avatar) : undefined,
    title: title !== undefined ? renderUiNode(title) : undefined,
    description: description !== undefined ? renderUiNode(description) : undefined,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: cardOmitKeys});

  return wrap(<Card.Meta ref={ref} {...(mergedProps as React.ComponentProps<typeof Card.Meta>)} />);
}

const cardOptional: Record<string, PropDesc> = {
  extra: {name: 'extra', type: 'any'},
  cover: {name: 'cover', type: 'any'},
  actions: {name: 'actions', type: 'array'},
  hoverable: {name: 'hoverable', type: 'toggle'},
  loading: {name: 'loading', type: 'toggle'},
  props: uiNativePropsProperty,
  addons: uiAddonsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'card',
    icon: 'antd:idcard',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'title', type: 'any'},
      {name: 'size', type: 'select', options: cardSizes, default: 'medium'},
      {name: 'variant', type: 'select', options: cardVariants, default: 'outlined'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: cardOptional,
    optionalSuggestions: ['extra', 'cover', 'actions', 'hoverable', 'loading', 'addons'],
    init: {title: 'Card'},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiCard}}
);

const cardMetaOptional: Record<string, PropDesc> = {
  props: uiNativePropsProperty,
  addons: uiAddonsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'card-meta',
    icon: 'antd:idcard',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'avatar', type: 'any'},
      {name: 'title', type: 'any'},
      {name: 'description', type: 'any'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: cardMetaOptional,
    optionalSuggestions: ['addons'],
    init: {title: 'Card title', description: 'Card description'},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiCardMeta}}
);
