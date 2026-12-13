import React, {type CSSProperties, useMemo} from 'react';
import {Timeline, type TimelineProps} from 'antd';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {applyUiCallbackRefs} from '../util/callbacks.ts';
import {
  mergeUiProps,
  uiClassProperty,
  uiLeafAttributes,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {useUiOptional} from '../util/useUiOptional.ts';

const timelineModes = ['start', 'alternate', 'end'] as const;
const timelineOrientations = ['vertical', 'horizontal'] as const;
const timelineVariants = ['outlined', 'filled'] as const;

type TimelineItem = NonNullable<TimelineProps['items']>[number];

const timelinePropMap = {
  items: {value: UiValues.optionalArray},
  mode: {value: UiValues.optionalSelect, options: timelineModes},
  orientation: {value: UiValues.optionalSelect, options: timelineOrientations},
  variant: {value: UiValues.optionalSelect, options: timelineVariants},
  reverse: {value: UiValues.optionalBoolean},
};

const timelineOptionalMap = {
  titleSpan: {value: UiValues.any},
  callbackRefs: {value: UiValues.optionalObject},
};

const timelineOmitKeys = new Set(['children', 'ref']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizePlacement(value: unknown): TimelineItem['placement'] | undefined {
  if (value === 'left' || value === 'start') return 'start';
  if (value === 'right' || value === 'end') return 'end';
  return undefined;
}

export function UiTimeline({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp<HTMLDivElement>(block, {noChildren: true});
  const {items, mode, orientation, variant, reverse} = useBlockProps(block, timelinePropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, timelineOptionalMap);

  const rawItems = items ?? (Array.isArray(nativeProps?.items) ? nativeProps.items : undefined);

  const normalizedItems = useMemo<TimelineItem[] | undefined>(() => {
    if (!rawItems) return undefined;
    const mapped: TimelineItem[] = [];
    for (const raw of rawItems) {
      if (!isPlainObject(raw)) continue;
      const next: Record<string, unknown> = {...raw};
      const rawTitle = raw.title ?? raw.label;
      if (rawTitle !== undefined) next.title = renderUiNode(rawTitle);
      const rawContent = raw.content ?? raw.children;
      if (rawContent !== undefined) next.content = renderUiNode(rawContent);
      const rawIcon = raw.icon ?? raw.dot;
      if (rawIcon !== undefined) next.icon = renderUiNode(rawIcon);
      const placement = normalizePlacement(raw.placement ?? raw.position);
      if (placement !== undefined) next.placement = placement;
      // Strip Ant Design 6 deprecated item keys after mapping to current fields.
      delete next.label;
      delete next.children;
      delete next.dot;
      delete next.position;
      mapped.push(next as TimelineItem);
    }
    return mapped;
  }, [rawItems]);

  const shortcuts: Record<string, unknown> = {
    items: normalizedItems,
    mode: mode as TimelineProps['mode'],
    orientation: orientation as TimelineProps['orientation'],
    variant: variant as TimelineProps['variant'],
    reverse,
    titleSpan: opt.titleSpan as TimelineProps['titleSpan'],
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: timelineOmitKeys});
  if (opt.callbackRefs) {
    applyUiCallbackRefs(mergedProps, opt.callbackRefs);
  }

  // Ant Design 6 `Timeline` is a function component without `forwardRef`, so host ElementMap refs and
  // outer layout `style`/`className` live on a wrapper element.
  const wrapperStyle = mergedProps.style as CSSProperties | undefined;
  const wrapperClassName = mergedProps.className as string | undefined;
  delete mergedProps.style;
  delete mergedProps.className;

  return wrap(
    <div ref={ref} style={wrapperStyle} className={wrapperClassName}>
      <Timeline {...(mergedProps as TimelineProps)} />
    </div>
  );
}

const timelineOptional: Record<string, PropDesc> = {
  titleSpan: {name: 'titleSpan', type: 'any', types: ['number', 'string']},
  callbackRefs: {name: 'callbackRefs', type: 'object'},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'timeline',
    icon: 'antd:clock-circle',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      {name: 'items', type: 'array', pinned: true},
      {name: 'mode', type: 'select', options: timelineModes, default: 'start'},
      {name: 'orientation', type: 'select', options: timelineOrientations, default: 'vertical'},
      {name: 'variant', type: 'select', options: timelineVariants, default: 'outlined'},
      {name: 'reverse', type: 'toggle', default: false},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: timelineOptional,
    optionalSuggestions: ['titleSpan', 'props'],
    init: {
      mode: 'start',
      orientation: 'vertical',
      variant: 'outlined',
      reverse: false,
      items: [
        {key: '1', title: '2026-01-01', content: 'Project initialized', color: 'green'},
        {key: '2', title: '2026-01-10', content: 'Core runtime milestone reached'},
        {key: '3', title: '2026-01-20', content: 'Release verification in progress', loading: true},
      ],
    },
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiTimeline}}
);
