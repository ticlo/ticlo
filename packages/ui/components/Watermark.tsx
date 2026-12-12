import React from 'react';
import {Watermark, type WatermarkProps} from 'antd';
import type {WatermarkRef} from 'antd/es/watermark/index.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, renderChildren, useBlockProps, useResolvedFilePath} from '@ticlo/react';
import {UiValues} from '../util/UiValues.ts';
import {emitUiEvent} from '../util/UiEvent.ts';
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
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';

const watermarkPropMap = {
  content: {value: UiValues.any},
  image: {value: UiValues.optionalString},
};

const watermarkOptionalMap = {
  width: {value: UiValues.optionalNumber},
  height: {value: UiValues.optionalNumber},
  rotate: {value: UiValues.optionalNumber},
  zIndex: {value: UiValues.optionalNumber},
  font: {value: UiValues.optionalObject},
  gap: {value: UiValues.optionalArray},
  offset: {value: UiValues.optionalArray},
  inherit: {value: UiValues.optionalBoolean},
  onRemove: UiOptional.event,
};

const watermarkOmitKeys = new Set(['children', 'ref']);

export function UiWatermark({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<WatermarkRef>(block, {ignoreContent: true});
  const {content, image} = useBlockProps(block, watermarkPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, watermarkOptionalMap);
  const resolvedImage = useResolvedFilePath(block, image);

  const onRemove = composeCallbacks(
    nativeProps?.onRemove,
    opt.onRemove
      ? () => {
          emitUiEvent(block, 'onRemove', 'remove', {});
        }
      : undefined
  );

  const shortcuts: Record<string, unknown> = {
    content: content as WatermarkProps['content'],
    image: resolvedImage,
    width: opt.width,
    height: opt.height,
    rotate: opt.rotate,
    zIndex: opt.zIndex,
    font: opt.font as WatermarkProps['font'],
    gap: opt.gap as WatermarkProps['gap'],
    offset: opt.offset as WatermarkProps['offset'],
    inherit: opt.inherit,
    onRemove,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: watermarkOmitKeys});

  return wrap(
    <Watermark ref={ref} {...(mergedProps as WatermarkProps)}>
      {children.length ? renderChildren(children) : undefined}
    </Watermark>
  );
}

const watermarkOptional: Record<string, PropDesc> = {
  width: {name: 'width', type: 'number', min: 1},
  height: {name: 'height', type: 'number', min: 1},
  rotate: {name: 'rotate', type: 'number', default: -22, step: 1},
  zIndex: {name: 'zIndex', type: 'number', default: 9, step: 1},
  font: {name: 'font', type: 'object'},
  gap: {name: 'gap', type: 'array'},
  offset: {name: 'offset', type: 'array'},
  inherit: {name: 'inherit', type: 'toggle', default: true},
  onRemove: {name: 'onRemove', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'watermark',
    icon: 'antd:copyright',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'content', type: 'any', types: ['string', 'array']},
      {name: 'image', type: 'file-path'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: watermarkOptional,
    optionalSuggestions: ['rotate', 'font', 'gap', 'props'],
    init: {content: 'Ticlo', style: {minHeight: 120}},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiWatermark}}
);
