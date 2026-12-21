import React from 'react';
import {Button} from 'antd';
import type {
  ButtonColorType,
  ButtonHTMLType,
  ButtonShape,
  ButtonType,
  ButtonVariantType,
} from 'antd/es/button/buttonHelpers.js';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, renderChildren, useBlockProps} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent, snapshotEvent} from '../util/UiEvent.ts';
import {
  composeCallbacks,
  mergeUiProps,
  uiBlockSlot,
  uiClassProperty,
  uiCommonAttributes,
  uiCommonConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';

const buttonTypes = ['default', 'primary', 'dashed', 'link', 'text'] as const;
const buttonVariants = ['outlined', 'dashed', 'solid', 'filled', 'text', 'link'] as const;
const buttonSizes = ['small', 'medium', 'large'] as const;
const buttonShapes = ['default', 'circle', 'round'] as const;
const buttonHtmlTypes = ['button', 'submit', 'reset'] as const;

const buttonPropMap = {
  type: {value: UiValues.optionalSelect, options: buttonTypes},
  size: {value: UiValues.optionalSelect, options: buttonSizes},
  shape: {value: UiValues.optionalSelect, options: buttonShapes},
  disabled: {value: UiValues.optionalBoolean},
  loading: {value: UiValues.optionalBoolean},
  danger: {value: UiValues.optionalBoolean},
  icon: {value: UiValues.any},
};

const buttonOptionalMap = {
  variant: {value: UiValues.optionalSelect, options: buttonVariants},
  color: {value: UiValues.optionalString},
  ghost: {value: UiValues.optionalBoolean},
  block: {value: UiValues.optionalBoolean},
  htmlType: {value: UiValues.optionalSelect, options: buttonHtmlTypes},
  href: {value: UiValues.optionalString},
  onClick: UiOptional.event,
};

const buttonOmitKeys = new Set(['children', 'ref']);

export function UiButton({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<HTMLButtonElement | HTMLAnchorElement>(block);
  const {type, size, shape, disabled, loading, danger, icon} = useBlockProps(block, buttonPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, buttonOptionalMap);

  const onClick = composeCallbacks(
    nativeProps?.onClick,
    opt.onClick
      ? (event: React.MouseEvent<HTMLElement>) => {
          emitUiEvent(block, 'onClick', 'click', snapshotEvent(event));
        }
      : undefined
  );

  const mergedProps = mergeUiProps(
    nativeProps,
    {
      type: type as ButtonType | undefined,
      variant: opt.variant as ButtonVariantType | undefined,
      color: opt.color as ButtonColorType | undefined,
      size: size as SizeType | undefined,
      shape: shape as ButtonShape | undefined,
      disabled,
      loading,
      danger,
      ghost: opt.ghost,
      block: opt.block,
      htmlType: opt.htmlType as ButtonHTMLType | undefined,
      href: opt.href,
      icon: icon !== undefined ? renderUiNode(icon) : undefined,
      onClick,
    },
    {style, className, omitKeys: buttonOmitKeys}
  );

  return wrap(
    <Button ref={ref} {...mergedProps}>
      {renderChildren(children)}
    </Button>
  );
}

const buttonOptional: Record<string, PropDesc> = {
  variant: {name: 'variant', type: 'select', options: buttonVariants},
  color: {name: 'color', type: 'string'},
  ghost: {name: 'ghost', type: 'toggle'},
  block: {name: 'block', type: 'toggle'},
  htmlType: {name: 'htmlType', type: 'select', options: buttonHtmlTypes},
  href: {name: 'href', type: 'string'},
  onClick: {name: 'onClick', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'button',
    icon: '13-1:btn',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'content', type: 'any'},
      {name: 'type', type: 'select', options: buttonTypes},
      {name: 'size', type: 'select', options: buttonSizes},
      {name: 'shape', type: 'select', options: buttonShapes},
      {name: 'disabled', type: 'toggle'},
      {name: 'loading', type: 'toggle'},
      {name: 'danger', type: 'toggle'},
      uiBlockSlot('icon'),
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: buttonOptional,
    optionalSuggestions: ['onClick', 'variant', 'color'],
    init: {'content': 'Button', '@d-seal': true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiButton}}
);
