import React, {type CSSProperties, type ReactElement, useContext, useEffect, useMemo, useState} from 'react';
import {Splitter, type SplitterProps, type SplitterRef} from 'antd';
import type {PanelProps} from 'antd/es/splitter/interface.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {
  ComponentContext,
  identityWrap,
  metaKey,
  renderChildren,
  TicloComp,
  useBlockProps,
  useBlockValue,
  useComponentRef,
  useDesignHiddenStyle,
  useUiAddons,
  wrapWithAddons,
} from '@ticlo/react';
import {emitUiEvent} from '../util/UiEvent.ts';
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
import {useUiChildren, useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';
import {isPlainObject} from '../util/workerPool.tsx';

const splitterOrientations = ['horizontal', 'vertical'] as const;

const splitterPropMap = {
  orientation: {value: UiValues.optionalSelect, options: splitterOrientations},
  lazy: {value: UiValues.optionalBoolean},
  destroyOnHidden: {value: UiValues.optionalBoolean},
};

const splitterOptionalMap = {
  collapsible: {value: UiValues.optionalObject},
  draggerIcon: {value: UiValues.any},
  classNames: {value: UiValues.optionalObject},
  styles: {value: UiValues.optionalObject},
  sizes: UiOptional.output,
  collapsed: UiOptional.output,
  onResizeStart: UiOptional.event,
  onResize: UiOptional.event,
  onResizeEnd: UiOptional.event,
  onCollapse: UiOptional.event,
  onDraggerDoubleClick: UiOptional.event,
};

const splitterOmitKeys = new Set(['children', 'ref']);
const panelOmitKeys = new Set(['children', 'ref']);

const regularPanelPropSet = new Set([
  '#is',
  '#optional',
  'defaultSize',
  'size',
  'min',
  'max',
  'resizable',
  'collapsible',
  'style',
  'class',
]);

const panelBodyBaseStyle: CSSProperties = {width: '100%', minHeight: '100%'};

const SplitterPanelBody = React.memo(function SplitterPanelBody({block}: {block: Block}) {
  const {elementMap} = useContext(ComponentContext);
  const children = useUiChildren(block, true, false);
  const rawAddons = useBlockValue(block, '#addon');
  const addons = useUiAddons(block, rawAddons);
  const componentRef = useComponentRef(block, elementMap, undefined, undefined);
  const bodyStyle = useDesignHiddenStyle(block, panelBodyBaseStyle);
  const wrap = addons.length === 0 ? identityWrap : (element: ReactElement) => wrapWithAddons(addons, element);

  return wrap(
    <div ref={componentRef} style={bodyStyle}>
      {children.length ? renderChildren(children) : undefined}
    </div>
  );
});

function readPanelCollapsible(value: unknown): PanelProps['collapsible'] {
  if (typeof value === 'boolean') return value;
  if (isPlainObject(value)) return value as PanelProps['collapsible'];
  return undefined;
}

function readSplitterPanelProps(panelBlock: Block): {
  panelProps: Record<string, unknown>;
  hasControlledSize: boolean;
} {
  const optSet = new Set(panelBlock.getOptionalProps());
  const nativeProps = optSet.has('props') ? UiValues.optionalObject.convert(panelBlock.getValue('props')) : undefined;
  const destroyOnHidden = optSet.has('destroyOnHidden')
    ? UiValues.optionalBoolean.convert(panelBlock.getValue('destroyOnHidden'))
    : undefined;

  const size = UiValues.optionalStrOrNum.convert(panelBlock.getValue('size'));
  const shortcuts: Record<string, unknown> = {
    defaultSize: UiValues.optionalStrOrNum.convert(panelBlock.getValue('defaultSize')),
    size,
    min: UiValues.optionalStrOrNum.convert(panelBlock.getValue('min')),
    max: UiValues.optionalStrOrNum.convert(panelBlock.getValue('max')),
    resizable: UiValues.optionalBoolean.convert(panelBlock.getValue('resizable')),
    collapsible: readPanelCollapsible(panelBlock.getValue('collapsible')),
    destroyOnHidden,
  };

  const merged = mergeUiProps(nativeProps, shortcuts, {
    style: UiValues.optionalObject.convert(panelBlock.getValue('style')),
    className: UiValues.optionalString.convert(panelBlock.getValue('class')),
    omitKeys: panelOmitKeys,
  });

  return {
    panelProps: merged,
    hasControlledSize: size !== undefined,
  };
}

function useSplitterPanelVersion(children: (React.ReactNode | Block)[]): number {
  const [version, setVersion] = useState(0);
  const childBlocks = useMemo(() => children.filter((child): child is Block => child instanceof Block), [children]);

  useEffect(() => {
    if (!childBlocks.length) return;
    let mounted = true;
    let subscribing = true;
    const listeners = new Map<Block, {onChildChange: (prop: {_name: string}) => void}>();

    for (const child of childBlocks) {
      const listener = {
        onChildChange(prop: {_name: string}) {
          if (subscribing || !mounted) return;
          if (prop._name !== '#is' && child.getValue('#is') !== 'ui:splitter-panel') return;
          if (
            prop._name !== '#is' &&
            !regularPanelPropSet.has(prop._name) &&
            !child.getOptionalProps().includes(prop._name)
          ) {
            return;
          }
          setVersion((v) => v + 1);
        },
      };
      child.watch(listener);
      listeners.set(child, listener);
    }
    subscribing = false;

    return () => {
      mounted = false;
      for (const [child, listener] of listeners) {
        child.unwatch(listener);
      }
    };
  }, [childBlocks]);

  return version;
}

function resolveCollapsible(collapsible: Record<string, unknown> | undefined): SplitterProps['collapsible'] {
  if (!collapsible) return undefined;
  const rawIcon = collapsible.icon;
  if (!isPlainObject(rawIcon)) return collapsible as SplitterProps['collapsible'];
  return {
    ...collapsible,
    icon: {
      ...(rawIcon.start !== undefined ? {start: renderUiNode(rawIcon.start)} : undefined),
      ...(rawIcon.end !== undefined ? {end: renderUiNode(rawIcon.end)} : undefined),
    },
  } as SplitterProps['collapsible'];
}

export function UiSplitter({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<SplitterRef>(block, {ignoreContent: true});
  const {orientation, lazy, destroyOnHidden} = useBlockProps(block, splitterPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, splitterOptionalMap);
  const panelVersion = useSplitterPanelVersion(children);

  const {panelElements, hasControlledSize} = useMemo(() => {
    void panelVersion;
    let controlled = false;
    const elements = children.map((entry, idx) => {
      if (entry instanceof Block) {
        if (entry.getValue('#is') === 'ui:splitter-panel') {
          const {panelProps, hasControlledSize: panelControlled} = readSplitterPanelProps(entry);
          if (panelControlled) controlled = true;
          return (
            <Splitter.Panel key={entry._blockId} {...(panelProps as PanelProps)}>
              <SplitterPanelBody block={entry} />
            </Splitter.Panel>
          );
        }
        return (
          <Splitter.Panel key={entry._blockId}>
            <TicloComp block={entry} />
          </Splitter.Panel>
        );
      }
      return <Splitter.Panel key={`__child_${idx}`}>{renderChildren([entry])}</Splitter.Panel>;
    });
    return {panelElements: elements, hasControlledSize: controlled};
  }, [children, panelVersion]);

  const nativeOnResizeStart = typeof nativeProps?.onResizeStart === 'function' ? nativeProps.onResizeStart : undefined;
  const nativeOnResize = typeof nativeProps?.onResize === 'function' ? nativeProps.onResize : undefined;
  const nativeOnResizeEnd = typeof nativeProps?.onResizeEnd === 'function' ? nativeProps.onResizeEnd : undefined;
  const nativeOnCollapse = typeof nativeProps?.onCollapse === 'function' ? nativeProps.onCollapse : undefined;
  const nativeOnDraggerDoubleClick =
    typeof nativeProps?.onDraggerDoubleClick === 'function' ? nativeProps.onDraggerDoubleClick : undefined;

  const handleResizeStart: SplitterProps['onResizeStart'] | undefined =
    opt.onResizeStart || nativeOnResizeStart
      ? (sizes) => {
          nativeOnResizeStart?.(sizes);
          if (opt.onResizeStart) {
            emitUiEvent(block, 'onResizeStart', 'resizeStart', {sizes});
          }
        }
      : undefined;

  const handleResize: SplitterProps['onResize'] | undefined =
    hasControlledSize || opt.sizes || opt.onResize || nativeOnResize
      ? (sizes) => {
          if (hasControlledSize) {
            for (let i = 0; i < children.length; i++) {
              const entry = children[i];
              if (entry instanceof Block && entry.getValue('#is') === 'ui:splitter-panel') {
                const sizeProp = entry.getProperty('size', false);
                if (
                  sizeProp &&
                  !sizeProp.isBound() &&
                  sizeProp.getValue() !== undefined &&
                  !(sizeProp.getValue() instanceof Block)
                ) {
                  sizeProp.setOutput(sizes[i]);
                }
              }
            }
          }
          if (opt.sizes) {
            block.updateValue('sizes', sizes);
          }
          nativeOnResize?.(sizes);
          if (opt.onResize) {
            emitUiEvent(block, 'onResize', 'resize', {sizes});
          }
        }
      : undefined;

  const handleResizeEnd: SplitterProps['onResizeEnd'] | undefined =
    opt.sizes || opt.onResizeEnd || nativeOnResizeEnd
      ? (sizes) => {
          if (opt.sizes) {
            block.updateValue('sizes', sizes);
          }
          nativeOnResizeEnd?.(sizes);
          if (opt.onResizeEnd) {
            emitUiEvent(block, 'onResizeEnd', 'resizeEnd', {sizes});
          }
        }
      : undefined;

  const handleCollapse: SplitterProps['onCollapse'] | undefined =
    opt.collapsed || opt.sizes || opt.onCollapse || nativeOnCollapse
      ? (collapsed, sizes) => {
          if (opt.collapsed) {
            block.updateValue('collapsed', collapsed);
          }
          if (opt.sizes) {
            block.updateValue('sizes', sizes);
          }
          nativeOnCollapse?.(collapsed, sizes);
          if (opt.onCollapse) {
            emitUiEvent(block, 'onCollapse', 'collapse', {collapsed, sizes});
          }
        }
      : undefined;

  const handleDraggerDoubleClick: SplitterProps['onDraggerDoubleClick'] | undefined =
    opt.onDraggerDoubleClick || nativeOnDraggerDoubleClick
      ? (index) => {
          nativeOnDraggerDoubleClick?.(index);
          if (opt.onDraggerDoubleClick) {
            emitUiEvent(block, 'onDraggerDoubleClick', 'draggerDoubleClick', {index});
          }
        }
      : undefined;

  const splitterStyle =
    children.length === 0
      ? style && typeof style === 'object'
        ? {minWidth: 32, minHeight: 32, ...(style as CSSProperties)}
        : {minWidth: 32, minHeight: 32}
      : (style as CSSProperties | undefined);

  const shortcuts: Record<string, unknown> = {
    orientation: orientation as SplitterProps['orientation'],
    lazy,
    destroyOnHidden,
    collapsible: resolveCollapsible(opt.collapsible),
    draggerIcon: opt.draggerIcon !== undefined ? renderUiNode(opt.draggerIcon) : undefined,
    classNames: opt.classNames as SplitterProps['classNames'],
    styles: opt.styles as SplitterProps['styles'],
    ...(handleResizeStart ? {onResizeStart: handleResizeStart} : undefined),
    ...(handleResize ? {onResize: handleResize} : undefined),
    ...(handleResizeEnd ? {onResizeEnd: handleResizeEnd} : undefined),
    ...(handleCollapse ? {onCollapse: handleCollapse} : undefined),
    ...(handleDraggerDoubleClick ? {onDraggerDoubleClick: handleDraggerDoubleClick} : undefined),
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {
    style: splitterStyle,
    className,
    omitKeys: splitterOmitKeys,
  });

  return wrap(
    <Splitter ref={ref} {...(mergedProps as SplitterProps)}>
      {panelElements}
    </Splitter>
  );
}

/** Standalone fallback when `ui:splitter-panel` is rendered outside `ui:splitter`. */
export function UiSplitterPanel({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<HTMLDivElement>(block);
  const {nativeProps} = useUiOptional(block);
  const fallbackStyle =
    children.length === 0
      ? style && typeof style === 'object'
        ? {minWidth: 32, minHeight: 32, ...(style as CSSProperties)}
        : {minWidth: 32, minHeight: 32}
      : (style as CSSProperties | undefined);
  const mergedProps = mergeUiProps(
    nativeProps,
    {},
    {
      style: fallbackStyle,
      className,
      omitKeys: panelOmitKeys,
    }
  );

  return wrap(
    <div
      ref={ref}
      style={mergedProps.style as CSSProperties | undefined}
      className={mergedProps.className as string | undefined}
    >
      {children.length ? renderChildren(children) : undefined}
    </div>
  );
}

const splitterOptional: Record<string, PropDesc> = {
  collapsible: {name: 'collapsible', type: 'object'},
  draggerIcon: uiNodeSlot('draggerIcon'),
  classNames: {name: 'classNames', type: 'object'},
  styles: {name: 'styles', type: 'object'},
  sizes: {name: 'sizes', type: 'array', readonly: true},
  collapsed: {name: 'collapsed', type: 'array', readonly: true},
  onResizeStart: {name: 'onResizeStart', type: 'event', readonly: true},
  onResize: {name: 'onResize', type: 'event', readonly: true},
  onResizeEnd: {name: 'onResizeEnd', type: 'event', readonly: true},
  onCollapse: {name: 'onCollapse', type: 'event', readonly: true},
  onDraggerDoubleClick: {name: 'onDraggerDoubleClick', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'splitter',
    icon: 'antd:split-cells',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'orientation', type: 'select', options: splitterOrientations, default: 'horizontal'},
      {name: 'lazy', type: 'toggle', default: false},
      {name: 'destroyOnHidden', type: 'toggle', default: false},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: splitterOptional,
    optionalSuggestions: ['sizes', 'collapsed', 'onResize', 'onResizeEnd', 'onCollapse', 'draggerIcon', 'props'],
    init: {
      'style': {height: 200},
      '#order': ['panel1', 'panel2'],
      'panel1': {'#is': 'ui:splitter-panel', 'defaultSize': '40%', 'min': '20%'},
      'panel2': {'#is': 'ui:splitter-panel'},
    },
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiSplitter}}
);

const splitterPanelOptional: Record<string, PropDesc> = {
  destroyOnHidden: {name: 'destroyOnHidden', type: 'toggle'},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'splitter-panel',
    icon: 'antd:border',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'defaultSize', type: 'any', types: ['number', 'string']},
      {name: 'size', type: 'any', types: ['number', 'string']},
      {name: 'min', type: 'any', types: ['number', 'string']},
      {name: 'max', type: 'any', types: ['number', 'string']},
      {name: 'resizable', type: 'toggle', default: true},
      {name: 'collapsible', type: 'any', types: ['toggle', 'object']},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: splitterPanelOptional,
    optionalSuggestions: ['destroyOnHidden', 'props'],
    init: {},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiSplitterPanel}}
);
