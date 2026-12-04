import React from 'react';
import {Pagination, type PaginationProps} from 'antd';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues} from '../util/UiValues.ts';
import {emitUiEvent, useUiEvents} from '../util/UiEvent.ts';
import {
  mergeUiProps,
  uiClassProperty,
  uiCommonAttributes,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';

const paginationSizes = ['small', 'medium'] as const;
const paginationAligns = ['start', 'center', 'end'] as const;

const paginationPropMap = {
  current: {value: UiValues.optionalNumber},
  pageSize: {value: UiValues.optionalNumber},
  total: {value: UiValues.optionalNumber},
  disabled: {value: UiValues.optionalBoolean},
  size: {value: UiValues.optionalSelect, options: paginationSizes},
  align: {value: UiValues.optionalSelect, options: paginationAligns},
  showSizeChanger: {value: UiValues.optionalBoolean},
  showQuickJumper: {value: UiValues.optionalBoolean},
  simple: {value: UiValues.optionalBoolean},
  hideOnSinglePage: {value: UiValues.optionalBoolean},
  pageSizeOptions: {value: UiValues.optionalArray},
};

const paginationOmitKeys = new Set(['children', 'ref', 'style', 'className']);

const paginationEvents = ['onChange', 'onShowSizeChange'] as const;

export function UiPagination({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp<HTMLDivElement>(block, {noChildren: true});
  const {
    current,
    pageSize,
    total,
    disabled,
    size,
    align,
    showSizeChanger,
    showQuickJumper,
    simple,
    hideOnSinglePage,
    pageSizeOptions,
  } = useBlockProps(block, paginationPropMap);
  const events = useUiEvents(block, paginationEvents);
  const [controlCurrent, setCurrent] = useControlValue(block, 'current', current);
  const [controlPageSize, setPageSize] = useControlValue(block, 'pageSize', pageSize, {
    outputName: 'pageSizeOutput',
  });

  const handleChange = (nextPage: number, nextPageSize: number) => {
    setCurrent(nextPage);
    setPageSize(nextPageSize);
    block.updateValue('pageSizeOutput', nextPageSize);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextPage, nextPageSize);
    }
    if (events.onChange) {
      emitUiEvent(block, 'onChange', 'change', {
        page: nextPage,
        pageSize: nextPageSize,
      });
    }
  };

  const handleShowSizeChange = (curr: number, nextSize: number) => {
    if (typeof nativeProps?.onShowSizeChange === 'function') {
      nativeProps.onShowSizeChange(curr, nextSize);
    }
    emitUiEvent(block, 'onShowSizeChange', 'showSizeChange', {
      current: curr,
      pageSize: nextSize,
    });
  };

  const shortcuts: Record<string, unknown> = {
    current: controlCurrent ?? 1,
    pageSize: controlPageSize ?? 10,
    total,
    disabled,
    size: size as PaginationProps['size'],
    align: align as PaginationProps['align'],
    showSizeChanger,
    showQuickJumper,
    simple,
    hideOnSinglePage,
    pageSizeOptions: pageSizeOptions as PaginationProps['pageSizeOptions'],
    onChange: handleChange,
    onShowSizeChange: events.onShowSizeChange ? handleShowSizeChange : undefined,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {omitKeys: paginationOmitKeys});
  const wrapperClass = [nativeProps?.className, className].filter(Boolean).join(' ') || undefined;
  const wrapperStyle =
    nativeProps?.style || style
      ? ({...(nativeProps?.style as React.CSSProperties), ...(style as React.CSSProperties)} as React.CSSProperties)
      : undefined;

  return wrap(
    <div ref={ref} style={wrapperStyle} className={wrapperClass}>
      <Pagination {...(mergedProps as PaginationProps)} />
    </div>
  );
}

const paginationOptional: Record<string, PropDesc> = {
  size: {name: 'size', type: 'select', options: paginationSizes},
  align: {name: 'align', type: 'select', options: paginationAligns},
  showSizeChanger: {name: 'showSizeChanger', type: 'toggle'},
  showQuickJumper: {name: 'showQuickJumper', type: 'toggle'},
  simple: {name: 'simple', type: 'toggle'},
  hideOnSinglePage: {name: 'hideOnSinglePage', type: 'toggle'},
  pageSizeOptions: {name: 'pageSizeOptions', type: 'array'},
  pageSizeOutput: {name: 'pageSizeOutput', type: 'number', readonly: true},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onShowSizeChange: {name: 'onShowSizeChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'pagination',
    icon: '^:pgn',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'current', type: 'number', min: 1, step: 1, pinned: true},
      {name: 'pageSize', type: 'number', min: 1, step: 1},
      {name: 'total', type: 'number', default: 0, min: 0, step: 1},
      {name: 'disabled', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: paginationOptional,
    optionalSuggestions: ['showSizeChanger', 'showQuickJumper', 'pageSizeOutput', 'onChange'],
    init: {total: 50},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiPagination}}
);
