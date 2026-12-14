import React, {type CSSProperties, useEffect, useMemo} from 'react';
import {Steps, type StepsProps} from 'antd';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent} from '../util/UiEvent.ts';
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
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';

const stepStatuses = ['wait', 'process', 'finish', 'error'] as const;
const stepTypes = ['default', 'navigation', 'inline', 'panel', 'dot'] as const;
const stepOrientations = ['horizontal', 'vertical'] as const;
const stepSizes = ['small', 'medium'] as const;
const stepVariants = ['filled', 'outlined'] as const;
const stepTitlePlacements = ['horizontal', 'vertical'] as const;

type StepItem = NonNullable<StepsProps['items']>[number];

const stepsPropMap = {
  items: {value: UiValues.optionalArray},
  selectedIndex: {value: UiValues.optionalNumber},
  clickable: {value: UiValues.optionalBoolean},
  status: {value: UiValues.optionalSelect, options: stepStatuses},
  type: {value: UiValues.optionalSelect, options: stepTypes},
  orientation: {value: UiValues.optionalSelect, options: stepOrientations},
  size: {value: UiValues.optionalSelect, options: stepSizes},
  variant: {value: UiValues.optionalSelect, options: stepVariants},
};

const stepsOptionalMap = {
  selectedKey: UiOptional.output,
  titlePlacement: {value: UiValues.optionalSelect, options: stepTitlePlacements},
  initial: {value: UiValues.optionalNumber},
  percent: {value: UiValues.optionalNumber},
  responsive: {value: UiValues.optionalBoolean},
  ellipsis: {value: UiValues.optionalBoolean},
  maxCount: {value: UiValues.optionalNumber},
  offset: {value: UiValues.optionalNumber},
  onChange: UiOptional.event,
  callbackRefs: {value: UiValues.optionalObject},
};

const stepsOmitKeys = new Set(['children', 'ref']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function UiSteps({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp<HTMLDivElement>(block, {noChildren: true});
  const {items, selectedIndex, clickable, status, type, orientation, size, variant} = useBlockProps(
    block,
    stepsPropMap
  );
  const {optional: opt, nativeProps} = useUiOptional(block, stepsOptionalMap);
  const [controlSelectedIndex, setSelectedIndex] = useControlValue(block, 'selectedIndex', selectedIndex);

  const rawItems = items ?? (Array.isArray(nativeProps?.items) ? nativeProps.items : undefined);

  const normalizedItems = useMemo<StepItem[] | undefined>(() => {
    if (!rawItems) return undefined;
    const mapped: StepItem[] = [];
    for (const raw of rawItems) {
      if (!isPlainObject(raw)) continue;
      const next: Record<string, unknown> = {...raw};
      if (raw.title !== undefined) next.title = renderUiNode(raw.title);
      if (raw.subTitle !== undefined) next.subTitle = renderUiNode(raw.subTitle);
      if (raw.icon !== undefined) next.icon = renderUiNode(raw.icon);
      const rawContent = raw.content ?? raw.description;
      if (rawContent !== undefined) {
        next.content = renderUiNode(rawContent);
      }
      // Ant Design 6 warns on deprecated `description`; always map to `content`.
      delete next.description;
      mapped.push(next as StepItem);
    }
    return mapped;
  }, [rawItems]);

  const initialOffset = typeof opt.initial === 'number' && Number.isFinite(opt.initial) ? opt.initial : 0;
  const resolveStepKey = (index: number): string | undefined => {
    const item = normalizedItems?.[index - initialOffset];
    return item && (typeof item.key === 'string' || typeof item.key === 'number') ? String(item.key) : undefined;
  };

  const currentIndex = controlSelectedIndex ?? 0;
  const resolvedSelectedKey = opt.selectedKey ? resolveStepKey(currentIndex) : undefined;

  useEffect(() => {
    if (opt.selectedKey) {
      block.updateValue('selectedKey', resolvedSelectedKey);
    }
  }, [block, opt.selectedKey, resolvedSelectedKey]);

  const isClickable = clickable !== false;
  const nativeOnChange = typeof nativeProps?.onChange === 'function' ? nativeProps.onChange : undefined;

  const handleChange =
    isClickable || nativeOnChange
      ? (nextCurrent: number) => {
          if (isClickable) {
            setSelectedIndex(nextCurrent);
            if (opt.selectedKey && !block.getProperty('selectedIndex').isBound()) {
              block.updateValue('selectedKey', resolveStepKey(nextCurrent));
            }
          }
          nativeOnChange?.(nextCurrent);
          if (isClickable && opt.onChange) {
            emitUiEvent(block, 'onChange', 'change', {
              selectedIndex: nextCurrent,
              key: resolveStepKey(nextCurrent),
            });
          }
        }
      : undefined;

  const shortcuts: Record<string, unknown> = {
    items: normalizedItems,
    current: currentIndex,
    status: status as StepsProps['status'],
    type: type as StepsProps['type'],
    orientation: orientation as StepsProps['orientation'],
    size: size as StepsProps['size'],
    variant: variant as StepsProps['variant'],
    titlePlacement: opt.titlePlacement as StepsProps['titlePlacement'],
    initial: opt.initial,
    percent: opt.percent,
    responsive: opt.responsive,
    ellipsis: opt.ellipsis,
    maxCount: opt.maxCount,
    offset: opt.offset,
    onChange: handleChange,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: stepsOmitKeys});
  if (opt.callbackRefs) {
    applyUiCallbackRefs(mergedProps, opt.callbackRefs);
  }

  // Ant Design 6 `Steps` is a function component without `forwardRef`, so host ElementMap refs and
  // outer layout `style`/`className` live on a wrapper element.
  const wrapperStyle = mergedProps.style as CSSProperties | undefined;
  const wrapperClassName = mergedProps.className as string | undefined;
  delete mergedProps.style;
  delete mergedProps.className;

  return wrap(
    <div ref={ref} style={wrapperStyle} className={wrapperClassName}>
      <Steps {...(mergedProps as StepsProps)} />
    </div>
  );
}

const stepsOptional: Record<string, PropDesc> = {
  selectedKey: {name: 'selectedKey', type: 'string', readonly: true},
  titlePlacement: {name: 'titlePlacement', type: 'select', options: stepTitlePlacements, default: 'horizontal'},
  initial: {name: 'initial', type: 'number', default: 0, step: 1},
  percent: {name: 'percent', type: 'number', min: 0, max: 100, step: 1},
  responsive: {name: 'responsive', type: 'toggle', default: true},
  ellipsis: {name: 'ellipsis', type: 'toggle'},
  maxCount: {name: 'maxCount', type: 'number', min: 3, step: 1},
  offset: {name: 'offset', type: 'number', min: 0, step: 1},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  callbackRefs: {name: 'callbackRefs', type: 'object'},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'steps',
    icon: 'antd:ordered-list',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      {name: 'items', type: 'array', pinned: true},
      {name: 'selectedIndex', type: 'number', default: 0, min: 0, step: 1, pinned: true},
      {name: 'clickable', type: 'toggle', default: true},
      {name: 'status', type: 'select', options: stepStatuses, default: 'process'},
      {name: 'type', type: 'select', options: stepTypes, default: 'default'},
      {name: 'orientation', type: 'select', options: stepOrientations, default: 'horizontal'},
      {name: 'size', type: 'select', options: stepSizes, default: 'medium'},
      {name: 'variant', type: 'select', options: stepVariants, default: 'filled'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: stepsOptional,
    optionalSuggestions: ['selectedKey', 'onChange', 'titlePlacement', 'percent', 'initial', 'props'],
    init: {
      selectedIndex: 0,
      clickable: true,
      items: [
        {key: 'step1', title: 'Step 1', content: 'Account details'},
        {key: 'step2', title: 'Step 2', content: 'Preferences'},
        {key: 'step3', title: 'Step 3', content: 'Confirm'},
      ],
    },
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiSteps}}
);
