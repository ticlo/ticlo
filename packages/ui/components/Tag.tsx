import React from 'react';
import {Tag, type TagProps} from 'antd';
import type {CheckableTagProps} from 'antd/es/tag/CheckableTag.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, renderChildren, useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent, snapshotEvent, useUiEvents} from '../util/UiEvent.ts';
import {
  composeCallbacks,
  mergeUiProps,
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
const tagEvents = ['onClose'] as const;
const checkableTagEvents = ['onChange', 'onClick'] as const;

export function UiTag({block}: {block: Block}) {
  const {style, className, nativeProps, children, ref, wrap} = useUiComp<HTMLSpanElement | HTMLAnchorElement>(block);
  const {color, variant, closable, icon, disabled, href} = useBlockProps(block, tagPropMap);
  const events = useUiEvents(block, tagEvents);

  const onClose = composeCallbacks(
    nativeProps?.onClose,
    events.onClose
      ? (event: React.MouseEvent<HTMLElement>) => {
          emitUiEvent(block, 'onClose', 'close', snapshotEvent(event));
        }
      : undefined
  );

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
};

const checkableTagPropMap = {
  checked: {value: UiValues.optionalBoolean},
  icon: {value: UiValues.any},
  disabled: {value: UiValues.optionalBoolean},
};

export function UiCheckableTag({block}: {block: Block}) {
  const {style, className, nativeProps, children, ref, wrap} = useUiComp<HTMLSpanElement>(block);
  const {checked, icon, disabled} = useBlockProps(block, checkableTagPropMap);
  const [controlChecked, setChecked] = useControlValue(block, 'checked', checked);
  const events = useUiEvents(block, checkableTagEvents);

  const handleChange = (nextChecked: boolean) => {
    setChecked(nextChecked);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextChecked);
    }
    if (events.onChange) {
      emitUiEvent(block, 'onChange', 'change', {checked: nextChecked});
    }
  };

  const handleClick = (event: React.MouseEvent<HTMLSpanElement>) => {
    if (typeof nativeProps?.onClick === 'function') {
      nativeProps.onClick(event);
    }
    emitUiEvent(block, 'onClick', 'click', snapshotEvent(event));
  };

  const mergedProps = mergeUiProps(
    nativeProps,
    {
      checked: Boolean(controlChecked),
      icon: icon !== undefined ? renderUiNode(icon) : undefined,
      disabled,
      onChange: handleChange,
      onClick: events.onClick ? handleClick : undefined,
    },
    {style, className, omitKeys: tagOmitKeys}
  );

  return wrap(
    <Tag.CheckableTag ref={ref} {...(mergedProps as unknown as CheckableTagProps)}>
      {children.length ? renderChildren(children) : undefined}
    </Tag.CheckableTag>
  );
}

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
    optionalSuggestions: ['icon', 'onClose'],
    init: {'content': 'Tag', '@d-seal': true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiTag}}
);

globalFunctions.addFactory(
  null,
  {
    name: 'checkable-tag',
    icon: 'antd:tag',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'content', type: 'any'},
      {name: 'checked', type: 'toggle', pinned: true},
      {name: 'disabled', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: {
      icon: {name: 'icon', type: 'any'},
      onChange: {name: 'onChange', type: 'event', readonly: true},
      onClick: {name: 'onClick', type: 'event', readonly: true},
      props: uiNativePropsProperty,
    },
    optionalSuggestions: ['icon', 'onChange', 'onClick'],
    init: {'content': 'Tag', '@d-seal': true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiCheckableTag}}
);
