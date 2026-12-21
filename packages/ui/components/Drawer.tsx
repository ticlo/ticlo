import React, {type Ref} from 'react';
import {Drawer, type DrawerProps} from 'antd';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, renderChildren, revealChildMetaKey, useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent, snapshotEvent} from '../util/UiEvent.ts';
import {mergeAddonRefs} from '../util/addons.tsx';
import {
  UiOpenFunction,
  mergeUiProps,
  uiClassProperty,
  uiCommonAttributes,
  uiCommonConfigs,
  uiHideProperty,
  uiNativePropsProperty,
  uiNodeSlot,
  uiShowProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';

const drawerPlacements = ['top', 'right', 'bottom', 'left'] as const;
const drawerSizes = ['default', 'large'] as const;

const drawerPropMap = {
  open: {value: UiValues.optionalBoolean},
  title: {value: UiValues.any},
  placement: {value: UiValues.optionalSelect, options: drawerPlacements},
  size: {value: UiValues.any},
  extra: {value: UiValues.any},
  footer: {value: UiValues.any},
};

const drawerOptionalMap = {
  closable: {value: UiValues.optionalBoolean},
  mask: {value: UiValues.any},
  keyboard: {value: UiValues.optionalBoolean},
  loading: {value: UiValues.optionalBoolean},
  destroyOnHidden: {value: UiValues.optionalBoolean},
  forceRender: {value: UiValues.optionalBoolean},
  zIndex: {value: UiValues.optionalNumber},
  getContainer: {value: UiValues.any},
  onClose: UiOptional.event,
  afterOpenChange: UiOptional.event,
};

const drawerOmitKeys = new Set(['children', 'ref', 'panelRef']);

export function UiDrawer({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<HTMLDivElement>(block);
  const {open, title, placement, size, extra, footer} = useBlockProps(block, drawerPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, drawerOptionalMap);
  const [controlOpen, setOpen, isControlled] = useControlValue(block, 'open', open);

  const handleClose = (event: React.MouseEvent | React.KeyboardEvent) => {
    setOpen(false);
    if (typeof nativeProps?.onClose === 'function') {
      nativeProps.onClose(event);
    }
    if (opt.onClose) {
      emitUiEvent(block, 'onClose', 'close', {open: false, event: snapshotEvent(event)});
    }
  };

  const handleAfterOpenChange = (nextOpen: boolean) => {
    if (typeof nativeProps?.afterOpenChange === 'function') {
      nativeProps.afterOpenChange(nextOpen);
    }
    emitUiEvent(block, 'afterOpenChange', 'afterOpenChange', {open: nextOpen});
  };

  const resolvedFooter =
    footer === false || footer === null ? null : footer !== undefined ? renderUiNode(footer) : undefined;

  const shortcuts: Record<string, unknown> = {
    open: controlOpen !== undefined ? Boolean(controlOpen) : isControlled ? false : undefined,
    title: title !== undefined ? renderUiNode(title) : undefined,
    placement: placement as DrawerProps['placement'],
    size: size as DrawerProps['size'],
    extra: extra !== undefined ? renderUiNode(extra) : undefined,
    footer: resolvedFooter,
    closable: opt.closable,
    mask: opt.mask as DrawerProps['mask'],
    keyboard: opt.keyboard,
    loading: opt.loading,
    destroyOnHidden: opt.destroyOnHidden,
    forceRender: opt.forceRender,
    zIndex: opt.zIndex,
    getContainer: opt.getContainer as DrawerProps['getContainer'],
    onClose: handleClose,
    afterOpenChange: opt.afterOpenChange ? handleAfterOpenChange : undefined,
    panelRef: mergeAddonRefs(
      ref as Ref<HTMLDivElement> | undefined,
      nativeProps?.panelRef as Ref<HTMLDivElement> | undefined
    ),
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: drawerOmitKeys});

  return wrap(
    <Drawer {...(mergedProps as DrawerProps)}>{children.length ? renderChildren(children) : undefined}</Drawer>
  );
}

const drawerOptional: Record<string, PropDesc> = {
  closable: {name: 'closable', type: 'toggle', default: true},
  mask: {name: 'mask', type: 'any', types: ['toggle', 'object'], default: true},
  keyboard: {name: 'keyboard', type: 'toggle', default: true},
  loading: {name: 'loading', type: 'toggle'},
  destroyOnHidden: {name: 'destroyOnHidden', type: 'toggle'},
  forceRender: {name: 'forceRender', type: 'toggle'},
  zIndex: {name: 'zIndex', type: 'number', default: 1000, step: 1},
  getContainer: {name: 'getContainer', type: 'any'},
  onClose: {name: 'onClose', type: 'event', readonly: true},
  afterOpenChange: {name: 'afterOpenChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  UiOpenFunction,
  {
    name: 'drawer',
    icon: 'svg:table-columns',
    mode: 'onCall',
    tags: ['react-comp', 'react-overlay'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'open', type: 'toggle'},
      uiShowProperty,
      uiHideProperty,
      uiNodeSlot('title'),
      {name: 'content', type: 'any'},
      {name: 'placement', type: 'select', options: drawerPlacements, default: 'right'},
      {
        name: 'size',
        type: 'any',
        types: ['select', 'number', 'string'],
        options: drawerSizes,
        default: 'default',
      },
      uiNodeSlot('extra'),
      uiNodeSlot('footer', ['toggle', 'string', 'block']),
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: drawerOptional,
    optionalSuggestions: ['onClose', 'afterOpenChange'],
    init: {title: 'Drawer', placement: 'right', content: 'Drawer content'},
  },
  'ui',
  undefined,
  {
    meta: {
      [metaKey]: UiDrawer,
      [revealChildMetaKey](block: Block) {
        block.updateValue('open', true);
      },
    },
  }
);
