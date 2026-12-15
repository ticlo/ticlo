import React from 'react';
import {Divider, type DividerProps, type DividerRef} from 'antd';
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

const dividerOrientations = ['horizontal', 'vertical'] as const;
const dividerVariants = ['solid', 'dashed', 'dotted'] as const;
const dividerTitlePlacements = ['start', 'center', 'end'] as const;
const dividerSizes = ['small', 'medium', 'large'] as const;

const dividerPropMap = {
  orientation: {value: UiValues.optionalSelect, options: dividerOrientations},
  variant: {value: UiValues.optionalSelect, options: dividerVariants},
  titlePlacement: {value: UiValues.optionalSelect, options: dividerTitlePlacements},
  plain: {value: UiValues.optionalBoolean},
  size: {value: UiValues.optionalSelect, options: dividerSizes},
};

const dividerOptionalMap = {
  dashed: {value: UiValues.optionalBoolean},
  classNames: {value: UiValues.optionalObject},
  styles: {value: UiValues.optionalObject},
};

const dividerOmitKeys = new Set(['children', 'ref']);

export function UiDivider({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<DividerRef>(block);
  const {orientation, variant, titlePlacement, plain, size} = useBlockProps(block, dividerPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, dividerOptionalMap);

  const shortcuts: Record<string, unknown> = {
    orientation: orientation as DividerProps['orientation'],
    variant: variant as DividerProps['variant'],
    titlePlacement: titlePlacement as DividerProps['titlePlacement'],
    plain,
    size: size as DividerProps['size'],
    dashed: opt.dashed,
    classNames: opt.classNames as DividerProps['classNames'],
    styles: opt.styles as DividerProps['styles'],
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: dividerOmitKeys});
  const showChildren = orientation !== 'vertical' && children.length > 0;

  return wrap(
    showChildren ? (
      <Divider ref={ref} {...(mergedProps as DividerProps)}>
        {renderChildren(children)}
      </Divider>
    ) : (
      <Divider ref={ref} {...(mergedProps as DividerProps)} />
    )
  );
}

const dividerOptional: Record<string, PropDesc> = {
  dashed: {name: 'dashed', type: 'toggle'},
  classNames: {name: 'classNames', type: 'object'},
  styles: {name: 'styles', type: 'object'},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'divider',
    icon: 'antd:minus',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'content', type: 'any'},
      {name: 'orientation', type: 'select', options: dividerOrientations, default: 'horizontal'},
      {name: 'variant', type: 'select', options: dividerVariants, default: 'solid'},
      {name: 'titlePlacement', type: 'select', options: dividerTitlePlacements, default: 'center'},
      {name: 'plain', type: 'toggle', default: false},
      {name: 'size', type: 'select', options: dividerSizes, default: 'large'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: dividerOptional,
    optionalSuggestions: ['dashed', 'styles', 'props'],
    init: {},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiDivider}}
);
