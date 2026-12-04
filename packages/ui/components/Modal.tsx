import React, {type Ref} from 'react';
import {Modal, type ModalProps} from 'antd';
import type {LegacyButtonType} from 'antd/es/button/Button.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, renderChildren, revealChildMetaKey, useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent, snapshotEvent, useUiEvents} from '../util/UiEvent.ts';
import {mergeAddonRefs} from '../util/addons.tsx';
import {
  UiOpenFunction,
  mergeUiProps,
  uiClassProperty,
  uiCommonAttributes,
  uiCommonConfigs,
  uiHideProperty,
  uiNativePropsProperty,
  uiShowProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';

const modalOkTypes = ['primary', 'default', 'dashed', 'link', 'text'] as const;

const modalPropMap = {
  open: {value: UiValues.optionalBoolean},
  title: {value: UiValues.any},
  width: {value: UiValues.any},
  centered: {value: UiValues.optionalBoolean},
  confirmLoading: {value: UiValues.optionalBoolean},
  footer: {value: UiValues.any},
  loading: {value: UiValues.optionalBoolean},
  okText: {value: UiValues.any},
  cancelText: {value: UiValues.any},
  okType: {value: UiValues.optionalSelect, options: modalOkTypes},
  closable: {value: UiValues.optionalBoolean},
  mask: {value: UiValues.any},
  keyboard: {value: UiValues.optionalBoolean},
  destroyOnHidden: {value: UiValues.optionalBoolean},
  forceRender: {value: UiValues.optionalBoolean},
  zIndex: {value: UiValues.optionalNumber},
  getContainer: {value: UiValues.any},
};

const modalOmitKeys = new Set(['children', 'ref', 'panelRef']);

const modalEvents = ['onOk', 'onCancel', 'afterOpenChange', 'afterClose'] as const;

export function UiModal({block}: {block: Block}) {
  const {style, className, nativeProps, children, ref, wrap} = useUiComp<HTMLDivElement>(block);
  const {
    open,
    title,
    width,
    centered,
    confirmLoading,
    footer,
    loading,
    okText,
    cancelText,
    okType,
    closable,
    mask,
    keyboard,
    destroyOnHidden,
    forceRender,
    zIndex,
    getContainer,
  } = useBlockProps(block, modalPropMap);
  const events = useUiEvents(block, modalEvents);
  const [controlOpen, setOpen, isControlled] = useControlValue(block, 'open', open);

  const handleOk = (event: React.MouseEvent<HTMLButtonElement>) => {
    setOpen(false);
    if (typeof nativeProps?.onOk === 'function') {
      nativeProps.onOk(event);
    }
    if (events.onOk) {
      emitUiEvent(block, 'onOk', 'ok', {event: snapshotEvent(event)});
    }
  };

  const handleCancel = (event: React.MouseEvent<HTMLButtonElement> | React.KeyboardEvent<HTMLElement>) => {
    setOpen(false);
    if (typeof nativeProps?.onCancel === 'function') {
      nativeProps.onCancel(event);
    }
    if (events.onCancel) {
      emitUiEvent(block, 'onCancel', 'cancel', {event: snapshotEvent(event)});
    }
  };

  const handleAfterOpenChange = (nextOpen: boolean) => {
    if (typeof nativeProps?.afterOpenChange === 'function') {
      nativeProps.afterOpenChange(nextOpen);
    }
    emitUiEvent(block, 'afterOpenChange', 'afterOpenChange', {open: nextOpen});
  };

  const handleAfterClose = () => {
    if (typeof nativeProps?.afterClose === 'function') {
      nativeProps.afterClose();
    }
    emitUiEvent(block, 'afterClose', 'afterClose', {});
  };

  const resolvedFooter =
    footer === false || footer === null ? null : footer !== undefined ? renderUiNode(footer) : undefined;

  const shortcuts: Record<string, unknown> = {
    open: controlOpen !== undefined ? Boolean(controlOpen) : isControlled ? false : undefined,
    title: title !== undefined ? renderUiNode(title) : undefined,
    width: width as ModalProps['width'],
    centered,
    confirmLoading,
    footer: resolvedFooter,
    loading,
    okText: okText !== undefined ? renderUiNode(okText) : undefined,
    cancelText: cancelText !== undefined ? renderUiNode(cancelText) : undefined,
    okType: okType as LegacyButtonType | undefined,
    closable,
    mask: mask as ModalProps['mask'],
    keyboard,
    destroyOnHidden,
    forceRender,
    zIndex,
    getContainer: getContainer as ModalProps['getContainer'],
    onOk: handleOk,
    onCancel: handleCancel,
    afterOpenChange: events.afterOpenChange ? handleAfterOpenChange : undefined,
    afterClose: events.afterClose ? handleAfterClose : undefined,
    panelRef: mergeAddonRefs(
      ref as Ref<HTMLDivElement> | undefined,
      nativeProps?.panelRef as Ref<HTMLDivElement> | undefined
    ),
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: modalOmitKeys});

  return wrap(<Modal {...(mergedProps as ModalProps)}>{children.length ? renderChildren(children) : undefined}</Modal>);
}

const modalOptional: Record<string, PropDesc> = {
  centered: {name: 'centered', type: 'toggle'},
  confirmLoading: {name: 'confirmLoading', type: 'toggle'},
  footer: {name: 'footer', type: 'any'},
  loading: {name: 'loading', type: 'toggle'},
  okText: {name: 'okText', type: 'any'},
  cancelText: {name: 'cancelText', type: 'any'},
  okType: {name: 'okType', type: 'select', options: modalOkTypes, default: 'primary'},
  closable: {name: 'closable', type: 'toggle', default: true},
  mask: {name: 'mask', type: 'any', types: ['toggle', 'object'], default: true},
  keyboard: {name: 'keyboard', type: 'toggle', default: true},
  destroyOnHidden: {name: 'destroyOnHidden', type: 'toggle'},
  forceRender: {name: 'forceRender', type: 'toggle'},
  zIndex: {name: 'zIndex', type: 'number', default: 1000, step: 1},
  getContainer: {name: 'getContainer', type: 'any'},
  onOk: {name: 'onOk', type: 'event', readonly: true},
  onCancel: {name: 'onCancel', type: 'event', readonly: true},
  afterOpenChange: {name: 'afterOpenChange', type: 'event', readonly: true},
  afterClose: {name: 'afterClose', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  UiOpenFunction,
  {
    name: 'modal',
    icon: 'antd:border',
    mode: 'onCall',
    tags: ['react-comp', 'react-overlay'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'open', type: 'toggle'},
      uiShowProperty,
      uiHideProperty,
      {name: 'title', type: 'any'},
      {name: 'content', type: 'any'},
      {name: 'width', type: 'any', types: ['number', 'string', 'object'], default: 520},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: modalOptional,
    optionalSuggestions: ['onOk', 'onCancel', 'confirmLoading', 'centered', 'footer'],
    init: {title: 'Modal', content: 'Modal content'},
  },
  'ui',
  undefined,
  {
    meta: {
      [metaKey]: UiModal,
      [revealChildMetaKey](block: Block) {
        block.updateValue('open', true);
      },
    },
  }
);
