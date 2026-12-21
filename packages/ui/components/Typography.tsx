import React from 'react';
import {Typography} from 'antd';
import type {TextProps} from 'antd/es/typography/Text.js';
import type {TitleProps} from 'antd/es/typography/Title.js';
import type {ParagraphProps} from 'antd/es/typography/Paragraph.js';
import type {LinkProps} from 'antd/es/typography/Link.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, renderChildren, useBlockProps} from '@ticlo/react';
import {UiValues} from '../util/UiValues.ts';
import {emitUiEvent, snapshotEvent} from '../util/UiEvent.ts';
import {
  mergeUiProps,
  uiClassProperty,
  uiCommonAttributes,
  uiCommonConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';

const typographyTypes = ['secondary', 'success', 'warning', 'danger'] as const;
const linkTargets = ['_self', '_blank', '_parent', '_top'] as const;

const baseTypographyPropMap = {
  type: {value: UiValues.optionalSelect, options: typographyTypes},
};

const textParagraphPropMap = {
  ...baseTypographyPropMap,
  strong: {value: UiValues.optionalBoolean},
};

const titlePropMap = {
  ...baseTypographyPropMap,
  level: {value: UiValues.optionalNumber},
};

const linkPropMap = {
  ...baseTypographyPropMap,
  href: {value: UiValues.optionalString},
  target: {value: UiValues.optionalSelect, options: linkTargets},
};

const commonFormatOptionalMap = {
  disabled: {value: UiValues.optionalBoolean},
  mark: {value: UiValues.optionalBoolean},
  code: {value: UiValues.optionalBoolean},
  keyboard: {value: UiValues.optionalBoolean},
  underline: {value: UiValues.optionalBoolean},
  delete: {value: UiValues.optionalBoolean},
  italic: {value: UiValues.optionalBoolean},
  ellipsis: {value: UiValues.any},
  shimmer: {value: UiValues.any},
};

const strongFormatOptionalMap = {
  ...commonFormatOptionalMap,
  strong: {value: UiValues.optionalBoolean},
};

const linkOptionalMap = {
  ...strongFormatOptionalMap,
  onClick: UiOptional.event,
};

const typographyOmitKeys = new Set(['children', 'ref']);

export function UiText({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<HTMLSpanElement>(block);
  const props = useBlockProps(block, textParagraphPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, commonFormatOptionalMap);

  const shortcuts: Record<string, unknown> = {
    type: props.type as TextProps['type'],
    disabled: opt.disabled,
    mark: opt.mark,
    code: opt.code,
    keyboard: opt.keyboard,
    underline: opt.underline,
    delete: opt.delete,
    strong: props.strong,
    italic: opt.italic,
    ellipsis: opt.ellipsis as TextProps['ellipsis'],
    shimmer: opt.shimmer as TextProps['shimmer'],
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: typographyOmitKeys});

  return wrap(
    <Typography.Text ref={ref} {...(mergedProps as TextProps)}>
      {children.length ? renderChildren(children) : undefined}
    </Typography.Text>
  );
}

export function UiTitle({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<HTMLElement>(block);
  const props = useBlockProps(block, titlePropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, commonFormatOptionalMap);

  const shortcuts: Record<string, unknown> = {
    level: props.level as TitleProps['level'],
    type: props.type as TitleProps['type'],
    disabled: opt.disabled,
    mark: opt.mark,
    code: opt.code,
    keyboard: opt.keyboard,
    underline: opt.underline,
    delete: opt.delete,
    italic: opt.italic,
    ellipsis: opt.ellipsis as TitleProps['ellipsis'],
    shimmer: opt.shimmer as TitleProps['shimmer'],
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: typographyOmitKeys});

  return wrap(
    <Typography.Title ref={ref} {...(mergedProps as TitleProps)}>
      {children.length ? renderChildren(children) : undefined}
    </Typography.Title>
  );
}

export function UiParagraph({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<HTMLElement>(block);
  const props = useBlockProps(block, textParagraphPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, commonFormatOptionalMap);

  const shortcuts: Record<string, unknown> = {
    type: props.type as ParagraphProps['type'],
    disabled: opt.disabled,
    mark: opt.mark,
    code: opt.code,
    keyboard: opt.keyboard,
    underline: opt.underline,
    delete: opt.delete,
    strong: props.strong,
    italic: opt.italic,
    ellipsis: opt.ellipsis as ParagraphProps['ellipsis'],
    shimmer: opt.shimmer as ParagraphProps['shimmer'],
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: typographyOmitKeys});

  return wrap(
    <Typography.Paragraph ref={ref} {...(mergedProps as ParagraphProps)}>
      {children.length ? renderChildren(children) : undefined}
    </Typography.Paragraph>
  );
}

export function UiLink({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<HTMLElement>(block);
  const props = useBlockProps(block, linkPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, linkOptionalMap);

  const handleClick = (event: React.MouseEvent<HTMLElement>) => {
    if (typeof nativeProps?.onClick === 'function') {
      nativeProps.onClick(event);
    }
    emitUiEvent(block, 'onClick', 'click', {event: snapshotEvent(event)});
  };

  const shortcuts: Record<string, unknown> = {
    href: props.href,
    target: props.target,
    type: props.type as LinkProps['type'],
    disabled: opt.disabled,
    mark: opt.mark,
    code: opt.code,
    keyboard: opt.keyboard,
    underline: opt.underline,
    delete: opt.delete,
    strong: opt.strong,
    italic: opt.italic,
    ellipsis: opt.ellipsis as LinkProps['ellipsis'],
    shimmer: opt.shimmer as LinkProps['shimmer'],
    onClick: opt.onClick ? handleClick : undefined,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: typographyOmitKeys});

  return wrap(
    <Typography.Link ref={ref} {...(mergedProps as LinkProps)}>
      {children.length ? renderChildren(children) : undefined}
    </Typography.Link>
  );
}

const commonFormatOptional: Record<string, PropDesc> = {
  disabled: {name: 'disabled', type: 'toggle'},
  mark: {name: 'mark', type: 'toggle'},
  code: {name: 'code', type: 'toggle'},
  keyboard: {name: 'keyboard', type: 'toggle'},
  underline: {name: 'underline', type: 'toggle'},
  delete: {name: 'delete', type: 'toggle'},
  italic: {name: 'italic', type: 'toggle'},
  ellipsis: {name: 'ellipsis', type: 'any', types: ['toggle', 'object']},
  shimmer: {name: 'shimmer', type: 'any', types: ['toggle', 'object']},
  props: uiNativePropsProperty,
};

const strongFormatOptional: Record<string, PropDesc> = {
  ...commonFormatOptional,
  strong: {name: 'strong', type: 'toggle'},
};

globalFunctions.addFactory(
  null,
  {
    name: 'text',
    icon: 'svg:font',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'content', type: 'any'},
      {name: 'type', type: 'select', options: typographyTypes},
      {name: 'strong', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: commonFormatOptional,
    optionalSuggestions: ['code', 'ellipsis'],
    init: {'content': 'Text', '@d-seal': true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiText}}
);

globalFunctions.addFactory(
  null,
  {
    name: 'title',
    icon: 'svg:heading',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'content', type: 'any'},
      {name: 'level', type: 'number', default: 1, min: 1, max: 5, step: 1},
      {name: 'type', type: 'select', options: typographyTypes},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: commonFormatOptional,
    optionalSuggestions: ['ellipsis', 'mark'],
    init: {'content': 'Title', '@d-seal': true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiTitle}}
);

globalFunctions.addFactory(
  null,
  {
    name: 'paragraph',
    icon: 'svg:file-lines',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'content', type: 'any'},
      {name: 'type', type: 'select', options: typographyTypes},
      {name: 'strong', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: commonFormatOptional,
    optionalSuggestions: ['ellipsis'],
    init: {'content': 'Paragraph', '@d-seal': true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiParagraph}}
);

globalFunctions.addFactory(
  null,
  {
    name: 'link',
    icon: 'svg:link',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'content', type: 'any'},
      {name: 'href', type: 'string'},
      {name: 'target', type: 'select', options: linkTargets},
      {name: 'type', type: 'select', options: typographyTypes},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: {
      ...strongFormatOptional,
      onClick: {name: 'onClick', type: 'event', readonly: true},
    },
    optionalSuggestions: ['onClick', 'strong', 'disabled'],
    init: {'content': 'Link', '@d-seal': true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiLink}}
);
