import React from 'react';
import {Watermark, type WatermarkProps} from 'antd';
import type {WatermarkRef} from 'antd/es/watermark/index.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, renderChildren, useBlockProps, useResolvedFilePath} from '@ticlo/react';
import {UiValues} from '../util/UiValues.ts';
import {emitUiEvent, useUiEvents} from '../util/UiEvent.ts';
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

const watermarkPropMap = {
  content: {value: UiValues.any},
  image: {value: UiValues.optionalString},
  width: {value: UiValues.optionalNumber},
  height: {value: UiValues.optionalNumber},
  rotate: {value: UiValues.optionalNumber},
  zIndex: {value: UiValues.optionalNumber},
  font: {value: UiValues.optionalObject},
  gap: {value: UiValues.optionalArray},
  offset: {value: UiValues.optionalArray},
  inherit: {value: UiValues.optionalBoolean},
};

const watermarkOmitKeys = new Set(['children', 'ref']);
const watermarkEvents = ['onRemove'] as const;

export function UiWatermark({block}: {block: Block}) {
  const {style, className, nativeProps, children, ref, wrap} = useUiComp<WatermarkRef>(block, {ignoreContent: true});
  const {content, image, width, height, rotate, zIndex, font, gap, offset, inherit} = useBlockProps(
    block,
    watermarkPropMap
  );
  const resolvedImage = useResolvedFilePath(block, image);
  const events = useUiEvents(block, watermarkEvents);

  const onRemove = composeCallbacks(
    nativeProps?.onRemove,
    events.onRemove
      ? () => {
          emitUiEvent(block, 'onRemove', 'remove', {});
        }
      : undefined
  );

  const shortcuts: Record<string, unknown> = {
    content: content as WatermarkProps['content'],
    image: resolvedImage,
    width,
    height,
    rotate,
    zIndex,
    font: font as WatermarkProps['font'],
    gap: gap as WatermarkProps['gap'],
    offset: offset as WatermarkProps['offset'],
    inherit,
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
