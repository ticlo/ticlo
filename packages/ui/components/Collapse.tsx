import React, {useEffect, useMemo} from 'react';
import {Collapse, type CollapseProps} from 'antd';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {
  getChildren,
  metaKey,
  revealChildMetaKey,
  TicloComp,
  useBlockProps,
  useControlValue,
  useValue,
} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent} from '../util/UiEvent.ts';
import {applyUiCallbackRefs} from '../util/callbacks.ts';
import {
  mergeUiProps,
  uiClassProperty,
  uiCommonAttributes,
  uiCommonConfigs,
  uiNativePropsProperty,
  uiNodeSlot,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';

const collapseSizes = ['small', 'medium', 'large'] as const;
const collapseExpandIconPlacements = ['start', 'end'] as const;
const collapseCollapsibleModes = ['header', 'icon', 'disabled'] as const;

type CollapseItem = NonNullable<CollapseProps['items']>[number];

const collapsePropMap = {
  activeKeys: {value: UiValues.optionalArray},
  accordion: {value: UiValues.optionalBoolean},
  bordered: {value: UiValues.optionalBoolean},
  ghost: {value: UiValues.optionalBoolean},
  size: {value: UiValues.optionalSelect, options: collapseSizes},
  expandIconPlacement: {value: UiValues.optionalSelect, options: collapseExpandIconPlacements},
  destroyOnHidden: {value: UiValues.optionalBoolean},
};

const collapseOptionalMap = {
  activeKey: UiOptional.output,
  collapsible: {value: UiValues.optionalSelect, options: collapseCollapsibleModes},
  expandIcon: {value: UiValues.any},
  onChange: UiOptional.event,
  callbackRefs: {value: UiValues.optionalObject},
};

const collapseOmitKeys = new Set(['children', 'ref', 'items']);

const CollapseChildLabel = React.memo(function CollapseChildLabel({block}: {block: Block}) {
  const label = useValue<string>(block, '#label');
  return <>{typeof label === 'string' && label ? label : block._prop._name}</>;
});

export function UiCollapse({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<HTMLDivElement>(block, {ignoreContent: true});
  const {activeKeys, accordion, bordered, ghost, size, expandIconPlacement, destroyOnHidden} = useBlockProps(
    block,
    collapsePropMap
  );
  const {optional: opt, nativeProps} = useUiOptional(block, collapseOptionalMap);
  const [controlActiveKeys, setActiveKeys] = useControlValue(block, 'activeKeys', activeKeys);

  const childBlocks = useMemo(() => children.filter((child): child is Block => child instanceof Block), [children]);

  const collapseItems = useMemo<CollapseItem[]>(
    () =>
      childBlocks.map((child) => ({
        key: child._prop._name,
        label: <CollapseChildLabel block={child} />,
        children: <TicloComp block={child} />,
      })),
    [childBlocks]
  );

  const normalizedActiveKeys = useMemo(
    () => (Array.isArray(controlActiveKeys) ? controlActiveKeys.map(String) : undefined),
    [controlActiveKeys]
  );

  useEffect(() => {
    if (opt.activeKey) {
      block.updateValue('activeKey', normalizedActiveKeys?.[0]);
    }
  }, [block, opt.activeKey, normalizedActiveKeys]);

  const nativeOnChange = typeof nativeProps?.onChange === 'function' ? nativeProps.onChange : undefined;
  const handleChange: NonNullable<CollapseProps['onChange']> = (nextKeys) => {
    const keys = Array.isArray(nextKeys) ? nextKeys.map(String) : [];
    setActiveKeys(keys);
    if (opt.activeKey) {
      block.updateValue('activeKey', keys[0]);
    }
    nativeOnChange?.(keys);
    if (opt.onChange) {
      emitUiEvent(block, 'onChange', 'change', {
        activeKeys: keys,
        activeKey: keys[0],
      });
    }
  };

  const resolvedExpandIcon: CollapseProps['expandIcon'] | undefined =
    opt.expandIcon !== undefined
      ? typeof opt.expandIcon === 'function'
        ? (opt.expandIcon as CollapseProps['expandIcon'])
        : () => renderUiNode(opt.expandIcon)
      : undefined;

  const shortcuts: Record<string, unknown> = {
    items: collapseItems,
    activeKey: normalizedActiveKeys,
    accordion,
    bordered,
    ghost,
    size: size as CollapseProps['size'],
    expandIconPlacement: expandIconPlacement as CollapseProps['expandIconPlacement'],
    destroyOnHidden,
    collapsible: opt.collapsible as CollapseProps['collapsible'],
    expandIcon: resolvedExpandIcon,
    onChange: handleChange,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: collapseOmitKeys});
  if (opt.callbackRefs) {
    applyUiCallbackRefs(mergedProps, opt.callbackRefs);
  }

  return wrap(<Collapse ref={ref} {...(mergedProps as CollapseProps)} />);
}

const collapseOptional: Record<string, PropDesc> = {
  activeKey: {name: 'activeKey', type: 'string', readonly: true},
  collapsible: {name: 'collapsible', type: 'select', options: collapseCollapsibleModes, default: 'header'},
  expandIcon: uiNodeSlot('expandIcon'),
  onChange: {name: 'onChange', type: 'event', readonly: true},
  callbackRefs: {name: 'callbackRefs', type: 'object'},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'collapse',
    icon: 'antd:menu-unfold',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'activeKeys', type: 'array', pinned: true},
      {name: 'accordion', type: 'toggle'},
      {name: 'bordered', type: 'toggle', default: true},
      {name: 'ghost', type: 'toggle'},
      {name: 'size', type: 'select', options: collapseSizes, default: 'medium'},
      {name: 'expandIconPlacement', type: 'select', options: collapseExpandIconPlacements, default: 'start'},
      {name: 'destroyOnHidden', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: collapseOptional,
    optionalSuggestions: ['activeKey', 'collapsible', 'expandIcon', 'onChange', 'props'],
    init: {
      'activeKeys': ['panel1'],
      '#order': ['panel1', 'panel2'],
      'panel1': {'#is': 'react:div', '#label': 'Panel 1', 'content': 'Panel 1 Content'},
      'panel2': {'#is': 'react:div', '#label': 'Panel 2', 'content': 'Panel 2 Content'},
    },
  },
  'ui',
  undefined,
  {
    meta: {
      [metaKey]: UiCollapse,
      [revealChildMetaKey](block: Block, child: Block) {
        const childBlocks = getChildren(block, block.getValue('#order'), undefined).filter(
          (entry): entry is Block => entry instanceof Block
        );
        if (!childBlocks.includes(child)) return;

        const key = child._prop._name;
        const isAccordion = Boolean(block.getValue('accordion'));
        const rawActiveKeys = block.getValue('activeKeys');
        const current = Array.isArray(rawActiveKeys) ? rawActiveKeys.map(String) : [];
        const nextKeys = isAccordion ? [key] : current.includes(key) ? current : [...current, key];

        block.updateValue('activeKeys', nextKeys);
        if (block.getOptionalProps().includes('activeKey')) {
          block.updateValue('activeKey', nextKeys[0]);
        }
      },
    },
  }
);
