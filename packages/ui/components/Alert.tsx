import React from 'react';
import {Alert, type AlertProps} from 'antd';
import type {ErrorBoundaryProps} from 'antd/es/alert/ErrorBoundary.js';
import {Block, defaultConfigs, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent, snapshotEvent} from '../util/UiEvent.ts';
import {addonMetaKey, cloneWithAddonProps, type UiAddonProps} from '../util/addons.tsx';
import {
  composeCallbacks,
  mergeUiProps,
  uiBlockSlot,
  uiClassProperty,
  uiLeafAttributes,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiNodeSlot,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';

const alertTypes = ['success', 'info', 'warning', 'error'] as const;
const alertVariants = ['outlined', 'filled'] as const;

const alertPropMap = {
  title: {value: UiValues.any},
  description: {value: UiValues.any},
  type: {value: UiValues.optionalSelect, options: alertTypes},
  showIcon: {value: UiValues.optionalBoolean},
  closable: {value: UiValues.optionalBoolean},
};

const alertOptionalMap = {
  variant: {value: UiValues.optionalSelect, options: alertVariants},
  banner: {value: UiValues.optionalBoolean},
  icon: {value: UiValues.any},
  action: {value: UiValues.any},
  onClose: UiOptional.event,
  afterClose: UiOptional.event,
};

const alertOmitKeys = new Set(['children', 'ref', 'onClose', 'afterClose']);

export function UiAlert({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp(block, {noChildren: true});
  const {title, description, type, showIcon, closable} = useBlockProps(block, alertPropMap);
  const {
    optional: {variant, banner, icon, action, onClose: emitOnClose, afterClose: emitAfterClose},
    nativeProps,
  } = useUiOptional(block, alertOptionalMap);

  const handleClose: React.MouseEventHandler<HTMLButtonElement> = (event) => {
    emitUiEvent(block, 'onClose', 'close', {event: snapshotEvent(event)});
  };

  const handleAfterClose = () => {
    emitUiEvent(block, 'afterClose', 'afterClose', {});
  };

  const nativeClosable = nativeProps?.closable;
  let resolvedClosable: AlertProps['closable'];
  if (closable === false) {
    resolvedClosable = false;
  } else if (nativeClosable && typeof nativeClosable === 'object') {
    const nativeClosableObj = nativeClosable as Record<string, unknown>;
    resolvedClosable = {
      ...nativeClosableObj,
      onClose: composeCallbacks(
        nativeClosableObj.onClose as ((...args: unknown[]) => void) | undefined,
        nativeProps?.onClose as ((...args: unknown[]) => void) | undefined,
        emitOnClose ? handleClose : undefined
      ),
      afterClose: composeCallbacks(
        nativeClosableObj.afterClose as ((...args: unknown[]) => void) | undefined,
        nativeProps?.afterClose as ((...args: unknown[]) => void) | undefined,
        emitAfterClose ? handleAfterClose : undefined
      ),
    } as AlertProps['closable'];
  } else if (closable === true || nativeClosable === true) {
    const onClose = composeCallbacks(
      nativeProps?.onClose as ((...args: unknown[]) => void) | undefined,
      emitOnClose ? handleClose : undefined
    );
    const afterClose = composeCallbacks(
      nativeProps?.afterClose as ((...args: unknown[]) => void) | undefined,
      emitAfterClose ? handleAfterClose : undefined
    );
    resolvedClosable = onClose || afterClose ? ({onClose, afterClose} as AlertProps['closable']) : true;
  }

  const shortcuts: Record<string, unknown> = {
    title: title !== undefined ? renderUiNode(title) : undefined,
    description: description !== undefined ? renderUiNode(description) : undefined,
    type: type as AlertProps['type'],
    variant: variant as AlertProps['variant'],
    showIcon,
    closable: resolvedClosable,
    banner,
    icon: icon !== undefined ? renderUiNode(icon) : undefined,
    action: action !== undefined ? renderUiNode(action) : undefined,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: alertOmitKeys});

  return wrap(<Alert ref={ref as React.Ref<any>} {...(mergedProps as AlertProps)} />);
}

const alertOptional: Record<string, PropDesc> = {
  variant: {name: 'variant', type: 'select', options: alertVariants, default: 'outlined'},
  banner: {name: 'banner', type: 'toggle'},
  icon: uiBlockSlot('icon'),
  action: uiBlockSlot('action'),
  onClose: {name: 'onClose', type: 'event', readonly: true},
  afterClose: {name: 'afterClose', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'alert',
    icon: 'svg:circle-exclamation',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      uiNodeSlot('title'),
      uiNodeSlot('description'),
      {name: 'type', type: 'select', options: alertTypes, default: 'info'},
      {name: 'showIcon', type: 'toggle'},
      {name: 'closable', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: alertOptional,
    optionalSuggestions: ['action', 'onClose'],
    init: {title: 'Alert'},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiAlert}}
);

const errorBoundaryPropMap = {
  title: {value: UiValues.any},
  description: {value: UiValues.any},
};

const errorBoundaryOptionalMap = {
  id: {value: UiValues.optionalString},
};

export function ErrorBoundaryAddon({block, children, ref: _externalRef, ...rest}: UiAddonProps) {
  const {title, description} = useBlockProps(block, errorBoundaryPropMap);
  const {
    optional: {id},
    nativeProps,
  } = useUiOptional(block, errorBoundaryOptionalMap);

  const shortcuts: Record<string, unknown> = {
    title: title !== undefined ? renderUiNode(title) : undefined,
    description: description !== undefined ? renderUiNode(description) : undefined,
    id,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {omitKeys: alertOmitKeys});

  return (
    <Alert.ErrorBoundary {...(mergedProps as ErrorBoundaryProps)}>
      {cloneWithAddonProps(children, rest)}
    </Alert.ErrorBoundary>
  );
}

const errorBoundaryOptional: Record<string, PropDesc> = {
  id: {name: 'id', type: 'string'},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'error-boundary',
    icon: 'svg:triangle-exclamation',
    tags: ['ui-addon'],
    configs: defaultConfigs,
    properties: [uiNodeSlot('title'), uiNodeSlot('description')],
    optional: errorBoundaryOptional,
    optionalSuggestions: ['id', 'props'],
    init: {},
  },
  'ui',
  undefined,
  {meta: {[addonMetaKey]: ErrorBoundaryAddon}}
);
