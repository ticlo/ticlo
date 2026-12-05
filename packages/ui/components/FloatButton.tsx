import React, {isValidElement, useMemo} from 'react';
import {FloatButton} from 'antd';
import type {ButtonHTMLType} from 'antd/es/button/buttonHelpers.js';
import type {BackTopProps} from 'antd/es/float-button/BackTop.js';
import type {
  FloatButtonBadgeProps,
  FloatButtonElement,
  FloatButtonGroupTrigger,
  FloatButtonProps,
  FloatButtonRef,
  FloatButtonShape,
  FloatButtonType,
} from 'antd/es/float-button/FloatButton.js';
import type {FloatButtonGroupProps, FloatButtonGroupRef} from 'antd/es/float-button/FloatButtonGroup.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, renderChildren, revealChildMetaKey, useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent, snapshotEvent, useUiEvents} from '../util/UiEvent.ts';
import {
  UiOpenFunction,
  composeCallbacks,
  mergeUiProps,
  uiClassProperty,
  uiCommonAttributes,
  uiCommonConfigs,
  uiHideProperty,
  uiLeafAttributes,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiShowProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';

const floatButtonTypes = ['default', 'primary'] as const;
const floatButtonShapes = ['circle', 'square'] as const;
const floatButtonGroupTriggers = ['click', 'hover'] as const;
const floatButtonGroupPlacements = ['top', 'left', 'right', 'bottom'] as const;
const floatButtonHtmlTypes = ['button', 'submit', 'reset'] as const;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    !(value instanceof Block) &&
    !isValidElement(value)
  );
}

function renderTooltipSlot(tooltip: unknown): FloatButtonProps['tooltip'] {
  if (tooltip === undefined) return undefined;
  if (isPlainObject(tooltip)) {
    return {
      ...tooltip,
      ...(tooltip.title !== undefined ? {title: renderUiNode(tooltip.title)} : undefined),
    } as FloatButtonProps['tooltip'];
  }
  return renderUiNode(tooltip);
}

const floatButtonPropMap = {
  content: {value: UiValues.any},
  icon: {value: UiValues.any},
  type: {value: UiValues.optionalSelect, options: floatButtonTypes},
  shape: {value: UiValues.optionalSelect, options: floatButtonShapes},
  tooltip: {value: UiValues.any},
  href: {value: UiValues.optionalString},
  target: {value: UiValues.optionalString},
  badge: {value: UiValues.optionalObject},
  disabled: {value: UiValues.optionalBoolean},
  htmlType: {value: UiValues.optionalSelect, options: floatButtonHtmlTypes},
};

const floatButtonOmitKeys = new Set(['children', 'ref']);

const clickOnlyEvents = ['onClick'] as const;
const floatButtonGroupEvents = ['onOpenChange', 'onClick'] as const;

export function UiFloatButton({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp<FloatButtonElement>(block, {noChildren: true});
  const {content, icon, type, shape, tooltip, href, target, badge, disabled, htmlType} = useBlockProps(
    block,
    floatButtonPropMap
  );
  const events = useUiEvents(block, clickOnlyEvents);

  const onClick = composeCallbacks(
    nativeProps?.onClick,
    events.onClick
      ? (event: React.MouseEvent<FloatButtonElement>) => {
          emitUiEvent(block, 'onClick', 'click', snapshotEvent(event));
        }
      : undefined
  );

  const shortcuts: Record<string, unknown> = {
    content: content !== undefined ? renderUiNode(content) : undefined,
    icon: icon !== undefined ? renderUiNode(icon) : undefined,
    type: type as FloatButtonType | undefined,
    shape: shape as FloatButtonShape | undefined,
    tooltip: renderTooltipSlot(tooltip),
    href,
    target,
    badge: badge as FloatButtonBadgeProps | undefined,
    disabled,
    htmlType: htmlType as ButtonHTMLType | undefined,
    onClick,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {
    style,
    className: className ? `${className} ticl-overlay` : 'ticl-overlay',
    omitKeys: floatButtonOmitKeys,
  });

  return wrap(<FloatButton ref={ref} {...(mergedProps as FloatButtonProps)} />);
}

const floatButtonOptional: Record<string, PropDesc> = {
  href: {name: 'href', type: 'string'},
  target: {name: 'target', type: 'string'},
  badge: {name: 'badge', type: 'object'},
  disabled: {name: 'disabled', type: 'toggle'},
  htmlType: {name: 'htmlType', type: 'select', options: floatButtonHtmlTypes},
  onClick: {name: 'onClick', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'float-button',
    icon: '13^:btn',
    tags: ['react-comp', 'react-overlay'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      {name: 'content', type: 'any'},
      {name: 'icon', type: 'any'},
      {name: 'type', type: 'select', options: floatButtonTypes, default: 'default'},
      {name: 'shape', type: 'select', options: floatButtonShapes, default: 'circle'},
      {name: 'tooltip', type: 'any'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: floatButtonOptional,
    optionalSuggestions: ['badge', 'disabled', 'onClick', 'props'],
    init: {},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiFloatButton}}
);

const floatButtonGroupPropMap = {
  type: {value: UiValues.optionalSelect, options: floatButtonTypes},
  shape: {value: UiValues.optionalSelect, options: floatButtonShapes},
  trigger: {value: UiValues.optionalSelect, options: floatButtonGroupTriggers},
  placement: {value: UiValues.optionalSelect, options: floatButtonGroupPlacements},
  open: {value: UiValues.optionalBoolean},
  icon: {value: UiValues.any},
  closeIcon: {value: UiValues.any},
  tooltip: {value: UiValues.any},
  disabled: {value: UiValues.optionalBoolean},
};

export function UiFloatButtonGroup({block}: {block: Block}) {
  const {style, className, nativeProps, children, ref, wrap} = useUiComp<FloatButtonGroupRef>(block);
  const {type, shape, trigger, placement, open, icon, closeIcon, tooltip, disabled} = useBlockProps(
    block,
    floatButtonGroupPropMap
  );
  const events = useUiEvents(block, floatButtonGroupEvents);
  const [controlOpen, setOpen, isControlled] = useControlValue(block, 'open', open);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (typeof nativeProps?.onOpenChange === 'function') {
      nativeProps.onOpenChange(nextOpen);
    }
    if (events.onOpenChange) {
      emitUiEvent(block, 'onOpenChange', 'openChange', {open: nextOpen});
    }
  };

  const onClick = composeCallbacks(
    nativeProps?.onClick,
    events.onClick
      ? (event: React.MouseEvent<FloatButtonElement>) => {
          emitUiEvent(block, 'onClick', 'click', snapshotEvent(event));
        }
      : undefined
  );

  const shortcuts: Record<string, unknown> = {
    type: type as FloatButtonType | undefined,
    shape: shape as FloatButtonShape | undefined,
    trigger: trigger as FloatButtonGroupTrigger | undefined,
    placement: placement as FloatButtonGroupProps['placement'],
    open: controlOpen !== undefined ? Boolean(controlOpen) : isControlled ? false : undefined,
    icon: icon !== undefined ? renderUiNode(icon) : undefined,
    closeIcon: closeIcon !== undefined ? renderUiNode(closeIcon) : undefined,
    tooltip: renderTooltipSlot(tooltip),
    disabled,
    onOpenChange: handleOpenChange,
    onClick,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {
    style,
    className: className ? `${className} ticl-overlay` : 'ticl-overlay',
    omitKeys: floatButtonOmitKeys,
  });

  return wrap(
    <FloatButton.Group ref={ref} {...(mergedProps as unknown as FloatButtonGroupProps)}>
      {renderChildren(children)}
    </FloatButton.Group>
  );
}

const floatButtonGroupOptional: Record<string, PropDesc> = {
  icon: {name: 'icon', type: 'any'},
  closeIcon: {name: 'closeIcon', type: 'any'},
  tooltip: {name: 'tooltip', type: 'any'},
  disabled: {name: 'disabled', type: 'toggle'},
  onOpenChange: {name: 'onOpenChange', type: 'event', readonly: true},
  onClick: {name: 'onClick', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  UiOpenFunction,
  {
    name: 'float-button-group',
    icon: '13^:btn',
    mode: 'onCall',
    tags: ['react-comp', 'react-overlay'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'type', type: 'select', options: floatButtonTypes, default: 'default'},
      {name: 'shape', type: 'select', options: floatButtonShapes, default: 'circle'},
      {name: 'trigger', type: 'select', options: floatButtonGroupTriggers},
      {name: 'placement', type: 'select', options: floatButtonGroupPlacements},
      {name: 'open', type: 'toggle'},
      uiShowProperty,
      uiHideProperty,
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: floatButtonGroupOptional,
    optionalSuggestions: ['icon', 'closeIcon', 'onOpenChange', 'onClick'],
    init: {
      'shape': 'circle',
      '#order': ['btn1'],
      'btn1': {'#is': 'ui:float-button'},
    },
  },
  'ui',
  undefined,
  {
    meta: {
      [metaKey]: UiFloatButtonGroup,
      [revealChildMetaKey](block: Block) {
        block.updateValue('open', true);
      },
    },
  }
);

const backTopPropMap = {
  visibilityHeight: {value: UiValues.optionalNumber},
  duration: {value: UiValues.optionalNumber},
  showProgress: {value: UiValues.optionalBoolean},
  type: {value: UiValues.optionalSelect, options: floatButtonTypes},
  shape: {value: UiValues.optionalSelect, options: floatButtonShapes},
  icon: {value: UiValues.any},
  content: {value: UiValues.any},
  tooltip: {value: UiValues.any},
  target: {value: UiValues.optionalString},
};

export function UiBackTop({block}: {block: Block}) {
  const instanceRef = React.useRef<FloatButtonRef | null>(null);
  const [, setHydrated] = React.useState(0);
  const {style, className, nativeProps, ref, wrap} = useUiComp<FloatButtonRef>(block, {
    noChildren: true,
    ref: instanceRef,
  });
  const {visibilityHeight, duration, showProgress, type, shape, icon, content, tooltip, target} = useBlockProps(
    block,
    backTopPropMap
  );
  const events = useUiEvents(block, clickOnlyEvents);

  // BackTop's initial CSSMotion appear pass leaves internalRef null during its first useImperativeHandle;
  // when visible immediately (visibilityHeight === 0), one post-mount pass refreshes nativeElement for ElementMap.
  React.useEffect(() => {
    if (visibilityHeight === 0 && instanceRef.current && !instanceRef.current.nativeElement) {
      setHydrated((n) => (n === 0 ? 1 : n));
    }
  }, [visibilityHeight]);

  const resolvedTarget = useMemo(() => {
    if (typeof target === 'string' && target.trim()) {
      const selector = target.trim();
      return () => document.querySelector<HTMLElement>(selector) ?? window;
    }
    return undefined;
  }, [target]);

  const onClick = composeCallbacks(
    nativeProps?.onClick,
    events.onClick
      ? (event: React.MouseEvent<FloatButtonElement>) => {
          emitUiEvent(block, 'onClick', 'click', snapshotEvent(event));
        }
      : undefined
  );

  const shortcuts: Record<string, unknown> = {
    visibilityHeight,
    duration,
    showProgress,
    type: type as FloatButtonType | undefined,
    shape: shape as FloatButtonShape | undefined,
    icon: icon !== undefined ? renderUiNode(icon) : undefined,
    content: content !== undefined ? renderUiNode(content) : undefined,
    tooltip: renderTooltipSlot(tooltip),
    target: resolvedTarget,
    onClick,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {
    style,
    className: className ? `${className} ticl-overlay` : 'ticl-overlay',
    omitKeys: floatButtonOmitKeys,
  });

  return wrap(<FloatButton.BackTop ref={ref} {...(mergedProps as BackTopProps)} />);
}

const backTopOptional: Record<string, PropDesc> = {
  icon: {name: 'icon', type: 'any'},
  content: {name: 'content', type: 'any'},
  tooltip: {name: 'tooltip', type: 'any'},
  target: {name: 'target', type: 'string'},
  onClick: {name: 'onClick', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'back-top',
    icon: 'antd:vertical-align-top',
    tags: ['react-comp', 'react-overlay'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      {name: 'visibilityHeight', type: 'number', default: 400, min: 0, step: 50},
      {name: 'duration', type: 'number', default: 450, min: 0, step: 50},
      {name: 'showProgress', type: 'toggle'},
      {name: 'type', type: 'select', options: floatButtonTypes, default: 'default'},
      {name: 'shape', type: 'select', options: floatButtonShapes, default: 'circle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: backTopOptional,
    optionalSuggestions: ['target', 'tooltip', 'onClick', 'props'],
    init: {},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiBackTop}}
);
