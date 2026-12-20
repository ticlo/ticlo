import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Masonry, type MasonryProps, type MasonryRef} from 'antd';
import type {MasonryItemType} from 'antd/es/masonry/MasonryItem.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, renderChildren, TicloComp, useBlockProps} from '@ticlo/react';
import {applyUiCallbackRefs} from '../util/callbacks.ts';
import {emitUiEvent} from '../util/UiEvent.ts';
import {renderUiNode, UiValues} from '../util/UiValues.ts';
import {
  mergeUiProps,
  uiClassProperty,
  uiCommonAttributes,
  uiCommonConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';
import {isPlainObject, isWorkerSourceSet, UiWorkerItem, UiWorkerPool} from '../util/workerPool.tsx';

const optionalColumns = {
  convert: (value: unknown): MasonryProps['columns'] | undefined => {
    const num = UiValues.optionalNumber.convert(value);
    if (num !== undefined) return num;
    return UiValues.optionalObject.convert(value) as MasonryProps['columns'] | undefined;
  },
  desc: {type: 'any', types: ['number', 'object']} as Omit<PropDesc, 'name'>,
};

const optionalGutter = {
  convert: (value: unknown): MasonryProps['gutter'] | undefined => {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (Array.isArray(value)) return value as MasonryProps['gutter'];
    return UiValues.optionalObject.convert(value) as MasonryProps['gutter'] | undefined;
  },
  desc: {type: 'any', types: ['number', 'array', 'object']} as Omit<PropDesc, 'name'>,
};

const masonryPropMap = {
  columns: {value: optionalColumns},
  gutter: {value: optionalGutter},
  fresh: {value: UiValues.optionalBoolean},
};

const masonryOptionalMap = {
  items: {value: UiValues.optionalArray},
  rowKey: {value: UiValues.optionalString},
  itemWorker: {value: UiValues.any},
  labelField: {value: UiValues.optionalString},
  classNames: {value: UiValues.optionalObject},
  styles: {value: UiValues.optionalObject},
  onLayoutChange: UiOptional.event,
  callbackRefs: {value: UiValues.optionalObject},
};

const masonryOmitKeys = new Set(['children', 'ref']);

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

export function UiMasonry({block}: {block: Block}) {
  const {style, className, children, ref, wrap} = useUiComp<MasonryRef>(block);
  const {columns, gutter, fresh} = useBlockProps(block, masonryPropMap);
  const {optional: opt, nativeProps, enabled} = useUiOptional(block, masonryOptionalMap);

  const itemPoolRef = useRef<UiWorkerPool | undefined>(undefined);
  const [poolsVersion, setPoolsVersion] = useState(0);

  useEffect(() => {
    if (isWorkerSourceSet(opt.itemWorker)) {
      if (itemPoolRef.current) {
        itemPoolRef.current.setSource(opt.itemWorker);
      } else {
        itemPoolRef.current = new UiWorkerPool(block, opt.itemWorker, '#masonryWorkers_');
        setPoolsVersion((v) => v + 1);
      }
    } else if (itemPoolRef.current) {
      itemPoolRef.current.destroy();
      itemPoolRef.current = undefined;
      setPoolsVersion((v) => v + 1);
    }
  }, [block, opt.itemWorker]);

  useEffect(() => {
    return () => {
      if (itemPoolRef.current) {
        itemPoolRef.current.destroy();
        itemPoolRef.current = undefined;
      }
    };
  }, [block]);

  const isDataMode = enabled.has('items') && Array.isArray(opt.items);
  const effectiveRowKey = opt.rowKey || 'key';
  const hasItemWorker = isWorkerSourceSet(opt.itemWorker);

  const resolvedItems = useMemo<MasonryItemType<unknown>[]>(() => {
    if (isDataMode) {
      const dataItems = opt.items ?? [];
      return dataItems.map((entry, idx) => {
        let key: React.Key = `__idx_${idx}`;
        let column: number | undefined;
        let height: number | undefined;
        let itemChildren: React.ReactNode;
        let data: unknown = entry;

        if (isPlainObject(entry)) {
          const candidateKey = entry[effectiveRowKey] ?? entry.key;
          if (typeof candidateKey === 'string' && candidateKey !== '') {
            key = candidateKey;
          } else if (typeof candidateKey === 'number' && Number.isFinite(candidateKey)) {
            key = candidateKey;
          }
          if (typeof entry.column === 'number' && Number.isFinite(entry.column)) {
            column = entry.column;
          }
          if (typeof entry.height === 'number' && Number.isFinite(entry.height)) {
            height = entry.height;
          }
          if (!hasItemWorker && entry.children !== undefined) {
            itemChildren = renderUiNode(entry.children);
          }
          if ('data' in entry && entry.data !== undefined) {
            data = entry.data;
          }
        }

        return {
          key,
          ...(column !== undefined ? {column} : undefined),
          ...(height !== undefined ? {height} : undefined),
          ...(itemChildren !== undefined ? {children: itemChildren} : undefined),
          data,
        };
      });
    }

    return children.map((child, idx): MasonryItemType<unknown> => {
      if (child instanceof Block) {
        return {
          key: child._blockId,
          data: child._prop._name,
          children: <TicloComp block={child} />,
        };
      }
      return {
        key: `__child_${idx}`,
        data: idx,
        children: renderChildren([child]),
      };
    });
  }, [isDataMode, opt.items, effectiveRowKey, hasItemWorker, children]);

  const resolvedLabelField = opt.labelField || 'title';

  const defaultItemRender = useCallback(
    (itemInfo: MasonryItemType<unknown> & {index: number}): React.ReactNode => {
      const payload = itemInfo.data;
      if (payload === undefined || payload === null) return '';
      if (typeof payload === 'string' || typeof payload === 'number' || typeof payload === 'boolean') {
        return String(payload);
      }
      if (isPlainObject(payload)) {
        const rawLabel = payload[resolvedLabelField] ?? payload.label ?? payload.name ?? payload[effectiveRowKey];
        return rawLabel !== undefined && rawLabel !== null ? formatFieldNode(rawLabel) : '';
      }
      return formatFieldNode(payload);
    },
    [resolvedLabelField, effectiveRowKey]
  );

  const workerItemRender = useCallback(
    (itemInfo: MasonryItemType<unknown> & {index: number}): React.ReactNode => {
      void poolsVersion;
      return (
        <UiWorkerItem
          pool={itemPoolRef.current}
          itemKey={String(itemInfo.key)}
          payload={{item: itemInfo.data, index: itemInfo.index, key: itemInfo.key, column: itemInfo.column}}
        />
      );
    },
    [poolsVersion]
  );

  const resolvedItemRender = useMemo(() => {
    if (!isDataMode) return undefined;
    if (hasItemWorker) return workerItemRender;
    if (typeof nativeProps?.itemRender === 'function') {
      return nativeProps.itemRender as MasonryProps['itemRender'];
    }
    return defaultItemRender;
  }, [isDataMode, hasItemWorker, workerItemRender, nativeProps?.itemRender, defaultItemRender]);

  const nativeOnLayoutChange =
    typeof nativeProps?.onLayoutChange === 'function' ? nativeProps.onLayoutChange : undefined;
  const handleLayoutChange: MasonryProps['onLayoutChange'] | undefined =
    opt.onLayoutChange || nativeOnLayoutChange
      ? (sortInfo) => {
          nativeOnLayoutChange?.(sortInfo);
          if (opt.onLayoutChange) {
            emitUiEvent(block, 'onLayoutChange', 'layoutChange', {
              items: sortInfo.map(({key, column}) => ({key, column})),
            });
          }
        }
      : undefined;

  const masonryStyle =
    resolvedItems.length === 0
      ? style && typeof style === 'object'
        ? {minWidth: 32, minHeight: 32, ...(style as React.CSSProperties)}
        : {minWidth: 32, minHeight: 32}
      : (style as React.CSSProperties | undefined);

  const shortcuts: Record<string, unknown> = {
    columns,
    gutter,
    fresh,
    items: resolvedItems,
    ...(resolvedItemRender ? {itemRender: resolvedItemRender} : undefined),
    classNames: opt.classNames as MasonryProps['classNames'],
    styles: opt.styles as MasonryProps['styles'],
    ...(handleLayoutChange ? {onLayoutChange: handleLayoutChange} : undefined),
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {
    style: masonryStyle,
    className,
    omitKeys: masonryOmitKeys,
  });
  if (opt.callbackRefs) {
    applyUiCallbackRefs(mergedProps, opt.callbackRefs);
  }

  return wrap(<Masonry ref={ref} {...(mergedProps as MasonryProps)} />);
}

const masonryOptional: Record<string, PropDesc> = {
  items: {name: 'items', type: 'array'},
  rowKey: {name: 'rowKey', type: 'string'},
  itemWorker: {name: 'itemWorker', type: 'worker'},
  labelField: {name: 'labelField', type: 'string', default: 'title'},
  classNames: {name: 'classNames', type: 'object'},
  styles: {name: 'styles', type: 'object'},
  onLayoutChange: {name: 'onLayoutChange', type: 'event', readonly: true},
  callbackRefs: {name: 'callbackRefs', type: 'object'},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'masonry',
    icon: 'svg:table-cells-large',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'columns', type: 'any', types: ['number', 'object'], default: 3, pinned: true},
      {name: 'gutter', type: 'any', types: ['number', 'array', 'object'], default: 16},
      {name: 'fresh', type: 'toggle', default: false},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: masonryOptional,
    optionalSuggestions: ['items', 'itemWorker', 'rowKey', 'onLayoutChange', 'props'],
    init: {
      'columns': 3,
      'gutter': 12,
      '#order': ['item1', 'item2', 'item3'],
      'item1': {'#is': 'ui:card', 'size': 'small', 'title': 'Item 1'},
      'item2': {'#is': 'ui:card', 'size': 'small', 'title': 'Item 2'},
      'item3': {'#is': 'ui:card', 'size': 'small', 'title': 'Item 3'},
    },
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiMasonry}}
);
