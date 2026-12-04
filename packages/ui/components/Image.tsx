import React, {type Ref} from 'react';
import {Image, type ImageProps} from 'antd';
import type {PreviewConfig} from 'antd/es/image/index.js';
import type {GroupPreviewConfig, PreviewGroupProps} from 'antd/es/image/PreviewGroup.js';
import {Block, defaultConfigs, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps, useControlValue, useResolvedFilePath} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent, snapshotEvent, useUiEvents} from '../util/UiEvent.ts';
import {addonMetaKey, cloneWithAddonProps, type UiAddonProps} from '../util/addons.tsx';
import {
  UiOpenFunction,
  composeCallbacks,
  mergeUiProps,
  uiClassProperty,
  uiCommonAttributes,
  uiHideProperty,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiShowProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

const imagePropMap = {
  src: {value: UiValues.optionalString},
  alt: {value: UiValues.optionalString},
  width: {value: UiValues.any},
  height: {value: UiValues.any},
  fallback: {value: UiValues.optionalString},
  placeholder: {value: UiValues.any},
  preview: {value: UiValues.any},
  previewOpen: {value: UiValues.optionalBoolean},
};

const imageOmitKeys = new Set(['children', 'ref', 'onPreviewOpenChange']);

const imageEvents = ['onPreviewOpenChange', 'onLoad', 'onError', 'onClick'] as const;
const previewGroupEvents = ['onOpenChange', 'onChange'] as const;

export function UiImage({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp<HTMLDivElement>(block, {noChildren: true});
  const {src, alt, width, height, fallback, placeholder, preview, previewOpen} = useBlockProps(block, imagePropMap);
  const events = useUiEvents(block, imageEvents);
  const resolvedSrc = useResolvedFilePath(block, src);
  const resolvedFallback = useResolvedFilePath(block, fallback);
  const [controlPreviewOpen, setPreviewOpen, isPreviewControlled] = useControlValue(block, 'previewOpen', previewOpen);

  const resolvedOpen =
    controlPreviewOpen !== undefined ? Boolean(controlPreviewOpen) : isPreviewControlled ? false : undefined;

  const nativePreview = isPlainObject(nativeProps?.preview) ? (nativeProps.preview as PreviewConfig) : undefined;
  const customPreview = isPlainObject(preview) ? (preview as PreviewConfig) : undefined;

  let resolvedPreview: ImageProps['preview'];
  if (preview === false) {
    resolvedPreview = false;
  } else {
    resolvedPreview = {
      ...nativePreview,
      ...customPreview,
      ...(resolvedOpen !== undefined ? {open: resolvedOpen} : undefined),
      onOpenChange: (nextOpen: boolean) => {
        setPreviewOpen(nextOpen);
        if (typeof nativePreview?.onOpenChange === 'function') {
          nativePreview.onOpenChange(nextOpen);
        }
        if (typeof customPreview?.onOpenChange === 'function') {
          customPreview.onOpenChange(nextOpen);
        }
        if (events.onPreviewOpenChange) {
          emitUiEvent(block, 'onPreviewOpenChange', 'previewOpenChange', {open: nextOpen});
        }
      },
    };
  }

  const onLoad = composeCallbacks(
    nativeProps?.onLoad,
    events.onLoad
      ? (event: React.SyntheticEvent<HTMLImageElement>) => {
          emitUiEvent(block, 'onLoad', 'load', snapshotEvent(event));
        }
      : undefined
  );

  const onError = composeCallbacks(
    nativeProps?.onError,
    events.onError
      ? (event: React.SyntheticEvent<HTMLImageElement>) => {
          emitUiEvent(block, 'onError', 'error', snapshotEvent(event));
        }
      : undefined
  );

  const onClick = composeCallbacks(
    nativeProps?.onClick,
    events.onClick
      ? (event: React.MouseEvent<HTMLDivElement>) => {
          emitUiEvent(block, 'onClick', 'click', snapshotEvent(event));
        }
      : undefined
  );

  const resolvedPlaceholder =
    placeholder === true
      ? true
      : isPlainObject(placeholder)
        ? (placeholder as ImageProps['placeholder'])
        : placeholder !== undefined
          ? renderUiNode(placeholder)
          : undefined;

  const shortcuts: Record<string, unknown> = {
    ref,
    src: resolvedSrc,
    alt,
    width: width as ImageProps['width'],
    height: height as ImageProps['height'],
    fallback: resolvedFallback,
    placeholder: resolvedPlaceholder,
    preview: resolvedPreview,
    onLoad,
    onError,
    onClick,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: imageOmitKeys});

  return wrap(<Image {...(mergedProps as unknown as ImageProps)} />);
}

const imageOptional: Record<string, PropDesc> = {
  fallback: {name: 'fallback', type: 'file-path'},
  placeholder: {name: 'placeholder', type: 'any'},
  preview: {name: 'preview', type: 'any', types: ['toggle', 'object'], default: true},
  previewOpen: {name: 'previewOpen', type: 'toggle'},
  onPreviewOpenChange: {name: 'onPreviewOpenChange', type: 'event', readonly: true},
  onLoad: {name: 'onLoad', type: 'event', readonly: true},
  onError: {name: 'onError', type: 'event', readonly: true},
  onClick: {name: 'onClick', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'image',
    icon: 'antd:picture',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'src', type: 'file-path'},
      {name: 'alt', type: 'string'},
      {name: 'width', type: 'any', types: ['number', 'string']},
      {name: 'height', type: 'any', types: ['number', 'string']},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: imageOptional,
    optionalSuggestions: ['preview', 'fallback', 'placeholder', 'onPreviewOpenChange', 'onError'],
    init: {width: 200, alt: 'Image'},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiImage}}
);

const previewGroupPropMap = {
  items: {value: UiValues.optionalArray},
  fallback: {value: UiValues.optionalString},
  preview: {value: UiValues.any},
  open: {value: UiValues.optionalBoolean},
  current: {value: UiValues.optionalNumber},
  nativeProps: {value: UiValues.optionalObject, name: 'props'},
};

const previewGroupOmitKeys = new Set(['children', 'ref']);

export function ImagePreviewGroupAddon({block, children, ref: _externalRef, ...rest}: UiAddonProps) {
  const {items, fallback, preview, open, current, nativeProps} = useBlockProps(block, previewGroupPropMap);
  const events = useUiEvents(block, previewGroupEvents);
  const resolvedFallback = useResolvedFilePath(block, fallback);
  const [controlOpen, setOpen, isOpenControlled] = useControlValue(block, 'open', open);
  const [controlCurrent, setCurrent] = useControlValue(block, 'current', current, {
    outputName: 'currentOutput',
  });

  const resolvedOpen = controlOpen !== undefined ? Boolean(controlOpen) : isOpenControlled ? false : undefined;

  const nativePreview = isPlainObject(nativeProps?.preview) ? (nativeProps.preview as GroupPreviewConfig) : undefined;
  const customPreview = isPlainObject(preview) ? (preview as GroupPreviewConfig) : undefined;

  let resolvedPreview: PreviewGroupProps['preview'];
  if (preview === false) {
    resolvedPreview = false;
  } else {
    resolvedPreview = {
      ...nativePreview,
      ...customPreview,
      ...(resolvedOpen !== undefined ? {open: resolvedOpen} : undefined),
      ...(controlCurrent !== undefined ? {current: controlCurrent} : undefined),
      onOpenChange: (nextOpen: boolean, info: {current: number}) => {
        setOpen(nextOpen);
        if (typeof info?.current === 'number') {
          setCurrent(info.current);
          block.updateValue('currentOutput', info.current);
        }
        if (typeof nativePreview?.onOpenChange === 'function') {
          nativePreview.onOpenChange(nextOpen, info);
        }
        if (typeof customPreview?.onOpenChange === 'function') {
          customPreview.onOpenChange(nextOpen, info);
        }
        if (events.onOpenChange) {
          emitUiEvent(block, 'onOpenChange', 'openChange', {open: nextOpen, current: info?.current});
        }
      },
      onChange: (nextCurrent: number, prevCurrent: number) => {
        setCurrent(nextCurrent);
        block.updateValue('currentOutput', nextCurrent);
        if (typeof nativePreview?.onChange === 'function') {
          nativePreview.onChange(nextCurrent, prevCurrent);
        }
        if (typeof customPreview?.onChange === 'function') {
          customPreview.onChange(nextCurrent, prevCurrent);
        }
        if (events.onChange) {
          emitUiEvent(block, 'onChange', 'change', {current: nextCurrent, prevCurrent});
        }
      },
    };
  }

  const shortcuts: Record<string, unknown> = {
    items: items as PreviewGroupProps['items'],
    fallback: resolvedFallback,
    preview: resolvedPreview,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {omitKeys: previewGroupOmitKeys});

  return (
    <Image.PreviewGroup {...(mergedProps as PreviewGroupProps)}>
      {cloneWithAddonProps(children, rest)}
    </Image.PreviewGroup>
  );
}

const previewGroupOptional: Record<string, PropDesc> = {
  fallback: {name: 'fallback', type: 'file-path'},
  preview: {name: 'preview', type: 'any', types: ['toggle', 'object'], default: true},
  currentOutput: {name: 'currentOutput', type: 'number', readonly: true},
  onOpenChange: {name: 'onOpenChange', type: 'event', readonly: true},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  UiOpenFunction,
  {
    name: 'image-preview-group',
    icon: 'antd:picture',
    mode: 'onCall',
    tags: ['ui-addon'],
    configs: defaultConfigs,
    properties: [
      {name: 'items', type: 'array'},
      {name: 'open', type: 'toggle'},
      uiShowProperty,
      uiHideProperty,
      {name: 'current', type: 'number', min: 0, step: 1},
    ],
    optional: previewGroupOptional,
    optionalSuggestions: ['currentOutput', 'onOpenChange', 'onChange', 'fallback', 'props'],
    init: {},
  },
  'ui',
  undefined,
  {meta: {[addonMetaKey]: ImagePreviewGroupAddon}}
);
