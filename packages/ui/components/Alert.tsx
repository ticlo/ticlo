import React from 'react';
import {Alert, type AlertProps} from 'antd';
import type {ErrorBoundaryProps} from 'antd/es/alert/ErrorBoundary.js';
import {Block, defaultConfigs, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent, snapshotEvent, useUiEvents} from '../util/UiEvent.ts';
import {addonMetaKey, cloneWithAddonProps, type UiAddonProps} from '../util/addons.tsx';
import {
  composeCallbacks,
  mergeUiProps,
  uiClassProperty,
  uiCommonAttributes,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';

const alertTypes = ['success', 'info', 'warning', 'error'] as const;

const alertPropMap = {
  title: {value: UiValues.any},
  description: {value: UiValues.any},
  type: {value: UiValues.optionalSelect, options: alertTypes},
  showIcon: {value: UiValues.optionalBoolean},
  closable: {value: UiValues.optionalBoolean},
  banner: {value: UiValues.optionalBoolean},
  icon: {value: UiValues.any},
  action: {value: UiValues.any},
};

const alertOmitKeys = new Set(['children', 'ref', 'onClose', 'afterClose']);

const alertEvents = ['onClose', 'afterClose'] as const;

export function UiAlert({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp(block, {noChildren: true});
  const {title, description, type, showIcon, closable, banner, icon, action} = useBlockProps(block, alertPropMap);
  const events = useUiEvents(block, alertEvents);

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
        events.onClose ? handleClose : undefined
      ),
      afterClose: composeCallbacks(
        nativeClosableObj.afterClose as ((...args: unknown[]) => void) | undefined,
        nativeProps?.afterClose as ((...args: unknown[]) => void) | undefined,
        events.afterClose ? handleAfterClose : undefined
      ),
    } as AlertProps['closable'];
  } else if (closable === true || nativeClosable === true) {
    const onClose = composeCallbacks(
      nativeProps?.onClose as ((...args: unknown[]) => void) | undefined,
      events.onClose ? handleClose : undefined
    );
    const afterClose = composeCallbacks(
      nativeProps?.afterClose as ((...args: unknown[]) => void) | undefined,
      events.afterClose ? handleAfterClose : undefined
    );
    resolvedClosable = onClose || afterClose ? ({onClose, afterClose} as AlertProps['closable']) : true;
  }

  const shortcuts: Record<string, unknown> = {
    title: title !== undefined ? renderUiNode(title) : undefined,
    description: description !== undefined ? renderUiNode(description) : undefined,
    type: type as AlertProps['type'],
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
  showIcon: {name: 'showIcon', type: 'toggle'},
  closable: {name: 'closable', type: 'toggle'},
  banner: {name: 'banner', type: 'toggle'},
  icon: {name: 'icon', type: 'any'},
  action: {name: 'action', type: 'any'},
  onClose: {name: 'onClose', type: 'event', readonly: true},
  afterClose: {name: 'afterClose', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'alert',
    icon: 'antd:exclamation-circle',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'title', type: 'any'},
      {name: 'description', type: 'any'},
      {name: 'type', type: 'select', options: alertTypes, default: 'info'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: alertOptional,
    optionalSuggestions: ['showIcon', 'closable', 'action', 'onClose'],
    init: {title: 'Alert'},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiAlert}}
);

const errorBoundaryPropMap = {
  title: {value: UiValues.any},
  description: {value: UiValues.any},
  id: {value: UiValues.optionalString},
  nativeProps: {value: UiValues.optionalObject, name: 'props'},
};

export function ErrorBoundaryAddon({block, children, ref: _externalRef, ...rest}: UiAddonProps) {
  const {title, description, id, nativeProps} = useBlockProps(block, errorBoundaryPropMap);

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
    icon: 'antd:warning',
    tags: ['ui-addon'],
    configs: defaultConfigs,
    properties: [
      {name: 'title', type: 'any'},
      {name: 'description', type: 'any'},
    ],
    optional: errorBoundaryOptional,
    optionalSuggestions: ['id', 'props'],
    init: {},
  },
  'ui',
  undefined,
  {meta: {[addonMetaKey]: ErrorBoundaryAddon}}
);
