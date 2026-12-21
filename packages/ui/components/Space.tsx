import React from 'react';
import {Space, type SpaceProps} from 'antd';
import type {SpaceCompactCellProps} from 'antd/es/space/Addon.js';
import type {SpaceCompactProps, SpaceCompactRef} from 'antd/es/space/Compact.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, renderChildren, useBlockProps} from '@ticlo/react';
import {renderUiNode, UiValues} from '../util/UiValues.ts';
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

const spaceOrientations = ['horizontal', 'vertical'] as const;
const spaceAligns = ['start', 'end', 'center', 'baseline'] as const;
const compactSizes = ['small', 'medium', 'large'] as const;
const addonVariants = ['outlined', 'borderless', 'filled', 'underlined'] as const;
const addonStatuses = ['error', 'warning'] as const;

const optionalSpaceSize = {
  convert: (value: unknown): SpaceProps['size'] | undefined => {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value) return value as SpaceProps['size'];
    if (Array.isArray(value)) return value as SpaceProps['size'];
    return undefined;
  },
  desc: {type: 'any', types: ['string', 'number', 'array']} as Omit<PropDesc, 'name'>,
};

const spacePropMap = {
  orientation: {value: UiValues.optionalSelect, options: spaceOrientations},
  size: {value: optionalSpaceSize},
  align: {value: UiValues.optionalSelect, options: spaceAligns},
  wrap: {value: UiValues.optionalBoolean},
};

const spaceOptionalMap = {
  separator: {value: UiValues.any},
  classNames: {value: UiValues.optionalObject},
  styles: {value: UiValues.optionalObject},
};

const spaceCompactPropMap = {
  orientation: {value: UiValues.optionalSelect, options: spaceOrientations},
  size: {value: UiValues.optionalSelect, options: compactSizes},
  block: {value: UiValues.optionalBoolean},
};

const spaceAddonPropMap = {
  variant: {value: UiValues.optionalSelect, options: addonVariants},
  status: {value: UiValues.optionalSelect, options: addonStatuses},
  disabled: {value: UiValues.optionalBoolean},
};

const spaceOmitKeys = new Set(['children', 'ref']);

export function UiSpace({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<HTMLDivElement>(block);
  const {orientation, size, align, wrap: flexWrap} = useBlockProps(block, spacePropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, spaceOptionalMap);

  const shortcuts: Record<string, unknown> = {
    orientation: orientation as SpaceProps['orientation'],
    size,
    align: align as SpaceProps['align'],
    wrap: flexWrap,
    separator: opt.separator !== undefined ? renderUiNode(opt.separator) : undefined,
    classNames: opt.classNames as SpaceProps['classNames'],
    styles: opt.styles as SpaceProps['styles'],
  };

  if (children.length === 0) {
    const fallbackProps = mergeUiProps(
      nativeProps,
      {},
      {
        style:
          style && typeof style === 'object' ? {minWidth: 32, minHeight: 32, ...style} : {minWidth: 32, minHeight: 32},
        className,
        omitKeys: spaceOmitKeys,
      }
    );
    return wrap(
      <div
        ref={ref}
        style={fallbackProps.style as React.CSSProperties}
        className={fallbackProps.className as string | undefined}
      />
    );
  }

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: spaceOmitKeys});

  return wrap(
    <Space ref={ref} {...(mergedProps as SpaceProps)}>
      {renderChildren(children)}
    </Space>
  );
}

export function UiSpaceCompact({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<SpaceCompactRef | HTMLDivElement>(block);
  const {orientation, size, block: compactBlock} = useBlockProps(block, spaceCompactPropMap);
  const {nativeProps} = useUiOptional(block);

  if (children.length === 0) {
    const fallbackProps = mergeUiProps(
      nativeProps,
      {},
      {
        style:
          style && typeof style === 'object' ? {minWidth: 32, minHeight: 32, ...style} : {minWidth: 32, minHeight: 32},
        className,
        omitKeys: spaceOmitKeys,
      }
    );
    return wrap(
      <div
        ref={ref}
        style={fallbackProps.style as React.CSSProperties}
        className={fallbackProps.className as string | undefined}
      />
    );
  }

  const shortcuts: Record<string, unknown> = {
    orientation: orientation as SpaceCompactProps['orientation'],
    size: size as SpaceCompactProps['size'],
    block: compactBlock,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: spaceOmitKeys});

  return wrap(
    <Space.Compact ref={ref} {...(mergedProps as SpaceCompactProps)}>
      {renderChildren(children)}
    </Space.Compact>
  );
}

export function UiSpaceAddon({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<HTMLDivElement>(block);
  const {variant, status, disabled} = useBlockProps(block, spaceAddonPropMap);
  const {nativeProps} = useUiOptional(block);

  const shortcuts: Record<string, unknown> = {
    variant: variant as SpaceCompactCellProps['variant'],
    status: status as SpaceCompactCellProps['status'],
    disabled,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: spaceOmitKeys});

  return wrap(
    <Space.Addon ref={ref} {...(mergedProps as Omit<SpaceCompactCellProps, 'children'>)}>
      {children.length ? renderChildren(children) : undefined}
    </Space.Addon>
  );
}

const spaceOptional: Record<string, PropDesc> = {
  separator: uiNodeSlot('separator'),
  classNames: {name: 'classNames', type: 'object'},
  styles: {name: 'styles', type: 'object'},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'space',
    icon: 'svg:arrows-left-right',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'orientation', type: 'select', options: spaceOrientations, default: 'horizontal'},
      {name: 'size', type: 'any', types: ['string', 'number', 'array'], default: 'small'},
      {name: 'align', type: 'select', options: spaceAligns},
      {name: 'wrap', type: 'toggle', default: false},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: spaceOptional,
    optionalSuggestions: ['separator', 'classNames', 'styles', 'props'],
    init: {
      'size': 'small',
      '#order': ['btn1', 'btn2'],
      'btn1': {'#is': 'ui:button', 'content': 'Action 1', '@d-seal': true},
      'btn2': {'#is': 'ui:button', 'content': 'Action 2', '@d-seal': true},
    },
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiSpace}}
);

globalFunctions.addFactory(
  null,
  {
    name: 'space-compact',
    icon: 'svg:arrows-left-right',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'orientation', type: 'select', options: spaceOrientations, default: 'horizontal'},
      {name: 'size', type: 'select', options: compactSizes},
      {name: 'block', type: 'toggle', default: false},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: {
      props: uiNativePropsProperty,
    },
    optionalSuggestions: ['props'],
    init: {
      '#order': ['input', 'button'],
      'input': {'#is': 'ui:input', 'placeholder': 'Search...'},
      'button': {'#is': 'ui:button', 'type': 'primary', 'content': 'Submit', '@d-seal': true},
    },
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiSpaceCompact}}
);

globalFunctions.addFactory(
  null,
  {
    name: 'space-addon',
    icon: 'svg:tag',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'content', type: 'any'},
      {name: 'variant', type: 'select', options: addonVariants, default: 'outlined'},
      {name: 'status', type: 'select', options: addonStatuses},
      {name: 'disabled', type: 'toggle', default: false},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: {
      props: uiNativePropsProperty,
    },
    optionalSuggestions: ['props'],
    init: {
      'content': 'https://',
      '@d-seal': true,
    },
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiSpaceAddon}}
);
