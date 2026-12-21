import React from 'react';
import {Empty, type EmptyProps} from 'antd';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, renderChildren, useBlockProps} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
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
import {useUiOptional} from '../util/useUiOptional.ts';

const emptyPropMap = {
  description: {value: UiValues.any},
  image: {value: UiValues.any},
};

const emptyOmitKeys = new Set(['children', 'ref']);

function resolveEmptyImage(image: unknown): React.ReactNode {
  if (image === undefined) return undefined;
  if (image === 'default') return Empty.PRESENTED_IMAGE_DEFAULT;
  if (image === 'simple') return Empty.PRESENTED_IMAGE_SIMPLE;
  return renderUiNode(image);
}

export function UiEmpty({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp(block);
  const {description, image} = useBlockProps(block, emptyPropMap);
  const {nativeProps} = useUiOptional(block);

  const shortcuts: Record<string, unknown> = {
    description:
      description !== undefined
        ? typeof description === 'boolean'
          ? description
          : renderUiNode(description)
        : undefined,
    image: resolveEmptyImage(image),
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: emptyOmitKeys});

  return wrap(
    <Empty ref={ref as React.Ref<any>} {...(mergedProps as EmptyProps)}>
      {children.length ? renderChildren(children) : undefined}
    </Empty>
  );
}

const emptyOptional: Record<string, PropDesc> = {
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'empty',
    icon: 'svg:box-open',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      uiNodeSlot('description'),
      uiNodeSlot('image', ['select', 'string', 'block'], {options: ['default', 'simple']}),
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: emptyOptional,
    init: {},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiEmpty}}
);
