import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Listy, type ListyProps, type ListyRef, type ListyScrollToConfig} from 'antd';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps} from '@ticlo/react';
import {applyUiCallbackRefs} from '../util/callbacks.ts';
import {projectScalarObject} from '../util/luxonPicker.ts';
import {
  composeCallbacks,
  mergeUiProps,
  uiClassProperty,
  uiLeafAttributes,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {emitUiEvent, snapshotEvent} from '../util/UiEvent.ts';
import {renderUiNode, UiValues} from '../util/UiValues.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';
import {isPlainObject, isWorkerSourceSet, UiWorkerItem, UiWorkerPool} from '../util/workerPool.tsx';

const sampleListyItems = [
  {key: '1', title: 'List Item 1'},
  {key: '2', title: 'List Item 2'},
  {key: '3', title: 'List Item 3'},
];

const listyPropMap = {
  items: {value: UiValues.optionalArray},
  rowKey: {value: UiValues.optionalString},
  itemWorker: {value: UiValues.any},
  height: {value: UiValues.optionalNumber},
  virtual: {value: UiValues.optionalBoolean},
  rowHoverable: {value: UiValues.optionalBoolean},
  groupBy: {value: UiValues.optionalString},
  sticky: {value: UiValues.optionalBoolean},
};

const listyOptionalMap = {
  labelField: {value: UiValues.optionalString},
  descriptionField: {value: UiValues.optionalString},
  groupHeaderWorker: {value: UiValues.any},
  scrollWidth: {value: UiValues.optionalNumber},
  scrollTo: {value: UiValues.any},
  classNames: {value: UiValues.optionalObject},
  styles: {value: UiValues.optionalObject},
  callbackRefs: {value: UiValues.optionalObject},
  onItemClick: UiOptional.event,
  onScroll: UiOptional.event,
};

const listyOmitKeys = new Set(['children', 'ref', 'style', 'className']);

function formatFieldNode(value: unknown): React.ReactNode {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string' || typeof value === 'number') return value;
  if (typeof value === 'boolean') return String(value);
  const node = renderUiNode(value);
  if (node !== undefined) return node;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

export function UiListy({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp<HTMLDivElement>(block, {noChildren: true});
  const listyRef = useRef<ListyRef>(null);

  const {items, rowKey, itemWorker, height, virtual, rowHoverable, groupBy, sticky} = useBlockProps(
    block,
    listyPropMap
  );
  const {optional: opt, nativeProps, enabled} = useUiOptional(block, listyOptionalMap);

  const itemPoolRef = useRef<UiWorkerPool | undefined>(undefined);
  const groupPoolRef = useRef<UiWorkerPool | undefined>(undefined);
  const [poolsVersion, setPoolsVersion] = useState(0);

  useEffect(() => {
    let changed = false;

    if (isWorkerSourceSet(itemWorker)) {
      if (itemPoolRef.current) {
        itemPoolRef.current.setSource(itemWorker);
      } else {
        itemPoolRef.current = new UiWorkerPool(block, itemWorker, '#listyWorkers_');
        changed = true;
      }
    } else if (itemPoolRef.current) {
      itemPoolRef.current.destroy();
      itemPoolRef.current = undefined;
      changed = true;
    }

    if (isWorkerSourceSet(opt.groupHeaderWorker)) {
      if (groupPoolRef.current) {
        groupPoolRef.current.setSource(opt.groupHeaderWorker);
      } else {
        groupPoolRef.current = new UiWorkerPool(block, opt.groupHeaderWorker, '#listyGroupWorkers_');
        changed = true;
      }
    } else if (groupPoolRef.current) {
      groupPoolRef.current.destroy();
      groupPoolRef.current = undefined;
      changed = true;
    }

    if (changed) {
      setPoolsVersion((v) => v + 1);
    }
  }, [block, itemWorker, opt.groupHeaderWorker]);

  useEffect(() => {
    return () => {
      if (itemPoolRef.current) {
        itemPoolRef.current.destroy();
        itemPoolRef.current = undefined;
      }
      if (groupPoolRef.current) {
        groupPoolRef.current.destroy();
        groupPoolRef.current = undefined;
      }
    };
  }, [block]);

  const effectiveRowKey = rowKey || 'key';
  const resolveItemKey = useCallback(
    (item: unknown, index: number): React.Key => {
      if (isPlainObject(item) && Object.hasOwn(item, effectiveRowKey)) {
        const candidate = item[effectiveRowKey];
        if (typeof candidate === 'string' && candidate !== '') return candidate;
        if (typeof candidate === 'number' && Number.isFinite(candidate)) return candidate;
      }
      return `__idx_${index}`;
    },
    [effectiveRowKey]
  );

  const resolvedRowKey = useMemo(
    () =>
      rowKey === undefined && typeof nativeProps?.rowKey === 'function'
        ? (nativeProps.rowKey as (item: unknown, index: number) => React.Key)
        : resolveItemKey,
    [rowKey, nativeProps?.rowKey, resolveItemKey]
  );

  const resolvedLabelField = opt.labelField || 'title';
  const resolvedDescriptionField = opt.descriptionField;

  const defaultItemRender = useCallback(
    (item: unknown): React.ReactNode => {
      if (item === undefined || item === null) return '';
      if (typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean') {
        return String(item);
      }
      if (isPlainObject(item)) {
        const rawLabel = item[resolvedLabelField] ?? item.label ?? item.name ?? item[effectiveRowKey];
        const labelNode = rawLabel !== undefined && rawLabel !== null ? formatFieldNode(rawLabel) : '';
        if (
          typeof resolvedDescriptionField === 'string' &&
          resolvedDescriptionField !== '' &&
          item[resolvedDescriptionField] !== undefined &&
          item[resolvedDescriptionField] !== null
        ) {
          return (
            <div>
              <div>{labelNode}</div>
              <div style={{fontSize: 12, opacity: 0.65}}>{formatFieldNode(item[resolvedDescriptionField])}</div>
            </div>
          );
        }
        return labelNode;
      }
      return formatFieldNode(item);
    },
    [resolvedLabelField, resolvedDescriptionField, effectiveRowKey]
  );

  const hasItemWorker = isWorkerSourceSet(itemWorker);
  const workerItemRender = useCallback(
    (item: unknown, index: number): React.ReactNode => {
      void poolsVersion;
      const key = resolvedRowKey(item, index);
      return <UiWorkerItem pool={itemPoolRef.current} itemKey={String(key)} payload={{item, index, key}} />;
    },
    [poolsVersion, resolvedRowKey]
  );

  const baseItemRender = useMemo(() => {
    if (hasItemWorker) return workerItemRender;
    if (typeof nativeProps?.itemRender === 'function') {
      return nativeProps.itemRender as (item: unknown, index: number) => React.ReactNode;
    }
    return defaultItemRender;
  }, [hasItemWorker, workerItemRender, nativeProps?.itemRender, defaultItemRender]);

  const hasGroupHeaderWorker = isWorkerSourceSet(opt.groupHeaderWorker);
  const nativeGroupTitle =
    isPlainObject(nativeProps?.group) && typeof nativeProps.group.title === 'function'
      ? (nativeProps.group.title as (groupKey: React.Key, items: unknown[]) => React.ReactNode)
      : undefined;

  const groupHeaderRender = useMemo(() => {
    if (!hasGroupHeaderWorker) return undefined;
    return (groupKey: React.Key, groupItems: unknown[]): React.ReactNode => {
      void poolsVersion;
      return (
        <UiWorkerItem
          pool={groupPoolRef.current}
          itemKey={String(groupKey)}
          payload={{groupKey, items: groupItems, count: groupItems.length}}
        />
      );
    };
  }, [hasGroupHeaderWorker, poolsVersion]);

  const resolvedGroup = useMemo(() => {
    if (!groupBy) return undefined;
    return {
      key: (item: unknown): React.Key => {
        if (isPlainObject(item) && Object.hasOwn(item, groupBy)) {
          const v = item[groupBy];
          if (typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v))) return v;
          if (v !== undefined && v !== null) return String(v);
        }
        return '';
      },
      title: groupHeaderRender ?? nativeGroupTitle ?? ((groupKey: React.Key) => String(groupKey)),
    };
  }, [groupBy, groupHeaderRender, nativeGroupTitle]);

  useEffect(() => {
    if (!enabled.has('scrollTo')) return;
    const target = opt.scrollTo;
    if ((typeof target === 'number' && Number.isFinite(target)) || isPlainObject(target)) {
      listyRef.current?.scrollTo(target as ListyScrollToConfig);
    }
  }, [enabled, opt.scrollTo]);

  const nativeOnScroll =
    typeof nativeProps?.onScroll === 'function'
      ? (nativeProps.onScroll as React.UIEventHandler<HTMLElement>)
      : undefined;
  const composedOnScroll: React.UIEventHandler<HTMLElement> | undefined = opt.onScroll
    ? composeCallbacks(nativeOnScroll, (event: React.UIEvent<HTMLElement>) => {
        const el = event.currentTarget;
        emitUiEvent(block, 'onScroll', 'scroll', {
          scrollTop: el?.scrollTop ?? 0,
          scrollLeft: el?.scrollLeft ?? 0,
          scrollHeight: el?.scrollHeight ?? 0,
          scrollWidth: el?.scrollWidth ?? 0,
          clientHeight: el?.clientHeight ?? 0,
          clientWidth: el?.clientWidth ?? 0,
          event: snapshotEvent(event),
        });
      })
    : nativeOnScroll;

  const shortcuts: Record<string, unknown> = {
    items,
    rowKey: resolvedRowKey,
    itemRender: baseItemRender,
    height,
    virtual,
    rowHoverable,
    sticky,
    scrollWidth: opt.scrollWidth,
    classNames: opt.classNames,
    styles: opt.styles,
    group: resolvedGroup,
    onScroll: composedOnScroll,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {omitKeys: listyOmitKeys});
  applyUiCallbackRefs(mergedProps, opt.callbackRefs);

  if (!Array.isArray(mergedProps.items)) {
    mergedProps.items = [];
  }

  if (mergedProps.group !== undefined) {
    if (isPlainObject(mergedProps.group) && typeof mergedProps.group.key === 'function') {
      if (typeof mergedProps.group.title !== 'function') {
        mergedProps.group = {
          ...mergedProps.group,
          title: (k: React.Key) => String(k),
        };
      }
    } else {
      delete mergedProps.group;
    }
  }

  if (typeof mergedProps.itemRender !== 'function') {
    mergedProps.itemRender = defaultItemRender;
  }

  if (opt.onItemClick) {
    const innerRender = mergedProps.itemRender as (item: unknown, index: number) => React.ReactNode;
    const keyGetter =
      typeof mergedProps.rowKey === 'function'
        ? (mergedProps.rowKey as (item: unknown, index: number) => React.Key)
        : (item: unknown, index: number) => {
            if (
              typeof mergedProps.rowKey === 'string' &&
              isPlainObject(item) &&
              Object.hasOwn(item, mergedProps.rowKey)
            ) {
              const v = item[mergedProps.rowKey];
              if (typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v))) return v;
            }
            return resolveItemKey(item, index);
          };
    mergedProps.itemRender = (item: unknown, index: number) => (
      <div
        onClick={(event) => {
          emitUiEvent(block, 'onItemClick', 'itemClick', {
            item: projectScalarObject(item),
            key: keyGetter(item, index),
            index,
            event: snapshotEvent(event),
          });
        }}
      >
        {innerRender(item, index)}
      </div>
    );
  }

  const wrapperClass = [nativeProps?.className, className].filter(Boolean).join(' ') || undefined;
  const wrapperStyle =
    nativeProps?.style || style
      ? ({...(nativeProps?.style as React.CSSProperties), ...(style as React.CSSProperties)} as React.CSSProperties)
      : undefined;

  return wrap(
    <div ref={ref} style={wrapperStyle} className={wrapperClass}>
      <Listy ref={listyRef} {...(mergedProps as unknown as ListyProps<unknown>)} />
    </div>
  );
}

const listyOptional: Record<string, PropDesc> = {
  labelField: {name: 'labelField', type: 'string', default: 'title'},
  descriptionField: {name: 'descriptionField', type: 'string'},
  groupHeaderWorker: {name: 'groupHeaderWorker', type: 'worker'},
  scrollWidth: {name: 'scrollWidth', type: 'number', min: 0, step: 10},
  scrollTo: {name: 'scrollTo', type: 'any', types: ['number', 'object']},
  classNames: {name: 'classNames', type: 'object'},
  styles: {name: 'styles', type: 'object'},
  onItemClick: {name: 'onItemClick', type: 'event', readonly: true},
  onScroll: {name: 'onScroll', type: 'event', readonly: true},
  callbackRefs: {name: 'callbackRefs', type: 'object'},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'listy',
    icon: 'svg:list',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      {name: 'items', type: 'array', pinned: true},
      {name: 'rowKey', type: 'string'},
      {name: 'itemWorker', type: 'worker'},
      {name: 'height', type: 'number', min: 0, step: 10},
      {name: 'virtual', type: 'toggle', default: false},
      {name: 'rowHoverable', type: 'toggle', default: true},
      {name: 'groupBy', type: 'string'},
      {name: 'sticky', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: listyOptional,
    optionalSuggestions: [
      'labelField',
      'descriptionField',
      'groupHeaderWorker',
      'scrollTo',
      'onItemClick',
      'onScroll',
      'callbackRefs',
    ],
    init: {items: sampleListyItems},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiListy}}
);
