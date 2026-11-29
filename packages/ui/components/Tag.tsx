import React from 'react';
import {Tag, type TagProps} from 'antd';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, renderChildren, useBlockProps} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent, snapshotEvent} from '../util/UiEvent.ts';
import {
  composeCallbacks,
  mergeUiProps,
  uiAddonsProperty,
  uiClassProperty,
  uiCommonAttributes,
  uiCommonConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';

const tagVariants = ['filled', 'solid', 'outlined'] as const;

const tagPropMap = {
  color: {value: UiValues.optionalString},
  variant: {value: UiValues.optionalSelect, options: tagVariants},
  closable: {value: UiValues.optionalBoolean},
  icon: {value: UiValues.any},
  disabled: {value: UiValues.optionalBoolean},
  href: {value: UiValues.optionalString},
};

const tagOmitKeys = new Set(['children', 'ref']);

export function UiTag({block}: {block: Block}) {
  const {style, className, nativeProps, children, ref, wrap} = useUiComp<HTMLSpanElement | HTMLAnchorElement>(block);
  const {color, variant, closable, icon, disabled, href} = useBlockProps(block, tagPropMap);

  const onClose = composeCallbacks(nativeProps?.onClose, (event: React.MouseEvent<HTMLElement>) => {
    emitUiEvent(block, 'onClose', 'close', snapshotEvent(event));
  });

  const mergedProps = mergeUiProps(
    nativeProps,
    {
      color,
      variant: variant as TagProps['variant'],
      closable,
      icon: icon !== undefined ? renderUiNode(icon) : undefined,
      disabled,
      href,
      onClose,
    },
    {style, className, omitKeys: tagOmitKeys}
  );

  return wrap(
    <Tag ref={ref} {...mergedProps}>
      {renderChildren(children)}
    </Tag>
  );
}

const tagOptional: Record<string, PropDesc> = {
  icon: {name: 'icon', type: 'any'},
  disabled: {name: 'disabled', type: 'toggle'},
  href: {name: 'href', type: 'string'},
  onClose: {name: 'onClose', type: 'event', readonly: true},
  props: uiNativePropsProperty,
  addons: uiAddonsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'tag',
    icon: '13^:tag',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'content', type: 'any'},
      {name: 'color', type: 'string'},
      {name: 'variant', type: 'select', options: tagVariants},
      {name: 'closable', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: tagOptional,
    optionalSuggestions: ['icon', 'onClose', 'addons'],
    init: {'content': 'Tag', '@d-seal': true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiTag}}
);
