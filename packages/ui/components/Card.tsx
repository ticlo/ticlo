import React, {useMemo} from 'react';
import {Card, type CardProps} from 'antd';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, renderChildren, useBlockProps} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {
  mergeUiProps,
  uiBlockSlot,
  uiClassProperty,
  uiCommonAttributes,
  uiCommonConfigs,
  uiLeafAttributes,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiNodeSlot,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {useUiOptional} from '../util/useUiOptional.ts';

const cardSizes = ['small', 'medium'] as const;
const cardVariants = ['outlined', 'borderless'] as const;

const cardPropMap = {
  title: {value: UiValues.any},
  extra: {value: UiValues.any},
  size: {value: UiValues.optionalSelect, options: cardSizes},
  variant: {value: UiValues.optionalSelect, options: cardVariants},
  hoverable: {value: UiValues.optionalBoolean},
  loading: {value: UiValues.optionalBoolean},
};

const cardOptionalMap = {
  cover: {value: UiValues.any},
  actions: {value: UiValues.optionalArray},
};

const cardMetaPropMap = {
  avatar: {value: UiValues.any},
  title: {value: UiValues.any},
  description: {value: UiValues.any},
};

const cardOmitKeys = new Set(['children', 'ref']);

export function UiCard({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<HTMLDivElement>(block);
  const {title, extra, size, variant, hoverable, loading} = useBlockProps(block, cardPropMap);
  const {
    optional: {cover, actions},
    nativeProps,
  } = useUiOptional(block, cardOptionalMap);
  const renderedActions = useMemo(() => {
    if (!actions) return undefined;
    const items = actions.map((item) => renderUiNode(item)).filter((item) => item !== undefined && item !== null);
    return items.length ? items : undefined;
  }, [actions]);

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
  const {style, className, ref, wrap} = useUiComp<React.ComponentRef<typeof Card.Meta>>(block, {
    noChildren: true,
  });
  const {avatar, title, description} = useBlockProps(block, cardMetaPropMap);
  const {nativeProps} = useUiOptional(block);

  const shortcuts: Record<string, unknown> = {
    avatar: avatar !== undefined ? renderUiNode(avatar) : undefined,
    title: title !== undefined ? renderUiNode(title) : undefined,
    description: description !== undefined ? renderUiNode(description) : undefined,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: cardOmitKeys});

  return wrap(<Card.Meta ref={ref} {...(mergedProps as React.ComponentProps<typeof Card.Meta>)} />);
}

const cardOptional: Record<string, PropDesc> = {
  cover: uiBlockSlot('cover'),
  actions: {name: 'actions', type: 'array', create: 'react:create-array', disableObjectTools: true},
  props: uiNativePropsProperty,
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
      uiNodeSlot('title'),
      uiNodeSlot('extra'),
      {name: 'size', type: 'select', options: cardSizes, default: 'medium'},
      {name: 'variant', type: 'select', options: cardVariants, default: 'outlined'},
      {name: 'hoverable', type: 'toggle'},
      {name: 'loading', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: cardOptional,
    optionalSuggestions: ['cover', 'actions'],
    init: {title: 'Card'},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiCard}}
);

const cardMetaOptional: Record<string, PropDesc> = {
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'card-meta',
    icon: 'antd:idcard',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      uiBlockSlot('avatar'),
      uiNodeSlot('title'),
      uiNodeSlot('description'),
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: cardMetaOptional,
    init: {title: 'Card title', description: 'Card description'},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiCardMeta}}
);
