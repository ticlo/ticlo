import React from 'react';
import {Pagination, type PaginationProps} from 'antd';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues} from '../util/UiValues.ts';
import {emitUiEvent} from '../util/UiEvent.ts';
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

const paginationSizes = ['small', 'medium'] as const;
const paginationAligns = ['start', 'center', 'end'] as const;

const paginationPropMap = {
  current: {value: UiValues.optionalNumber},
  pageSize: {value: UiValues.optionalNumber},
  total: {value: UiValues.optionalNumber},
  disabled: {value: UiValues.optionalBoolean},
  size: {value: UiValues.optionalSelect, options: paginationSizes},
  showSizeChanger: {value: UiValues.optionalBoolean},
  showQuickJumper: {value: UiValues.optionalBoolean},
};

const paginationOptionalMap = {
  align: {value: UiValues.optionalSelect, options: paginationAligns},
  simple: {value: UiValues.optionalBoolean},
  hideOnSinglePage: {value: UiValues.optionalBoolean},
  pageSizeOptions: {value: UiValues.optionalArray},
  pageSizeOutput: UiOptional.output,
  onChange: UiOptional.event,
  onShowSizeChange: UiOptional.event,
};

const paginationOmitKeys = new Set(['children', 'ref', 'style', 'className']);

export function UiPagination({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp<HTMLDivElement>(block, {noChildren: true});
  const {current, pageSize, total, disabled, size, showSizeChanger, showQuickJumper} = useBlockProps(
    block,
    paginationPropMap
  );
  const {optional: opt, nativeProps} = useUiOptional(block, paginationOptionalMap);
  const [controlCurrent, setCurrent] = useControlValue(block, 'current', current);
  const [controlPageSize, setPageSize] = useControlValue(block, 'pageSize', pageSize, {
    outputName: opt.pageSizeOutput ? 'pageSizeOutput' : false,
  });

  const handleChange = (nextPage: number, nextPageSize: number, info?: {recommendPage?: number}) => {
    setCurrent(nextPage);
    setPageSize(nextPageSize);
    if (opt.pageSizeOutput) {
      block.updateValue('pageSizeOutput', nextPageSize);
    }
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextPage, nextPageSize, info);
    }
    if (opt.onChange) {
      emitUiEvent(block, 'onChange', 'change', {
        page: nextPage,
        pageSize: nextPageSize,
        ...(info?.recommendPage !== undefined ? {recommendPage: info.recommendPage} : undefined),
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
    align: opt.align as PaginationProps['align'],
    showSizeChanger,
    showQuickJumper,
    simple: opt.simple,
    hideOnSinglePage: opt.hideOnSinglePage,
    pageSizeOptions: opt.pageSizeOptions as PaginationProps['pageSizeOptions'],
    onChange: handleChange,
    onShowSizeChange: opt.onShowSizeChange ? handleShowSizeChange : undefined,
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
  align: {name: 'align', type: 'select', options: paginationAligns},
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
    icon: 'svg:ellipsis',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      {name: 'current', type: 'number', min: 1, step: 1, pinned: true},
      {name: 'pageSize', type: 'number', min: 1, step: 1},
      {name: 'total', type: 'number', default: 0, min: 0, step: 1},
      {name: 'disabled', type: 'toggle'},
      {name: 'size', type: 'select', options: paginationSizes},
      {name: 'showSizeChanger', type: 'toggle'},
      {name: 'showQuickJumper', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: paginationOptional,
    optionalSuggestions: ['pageSizeOutput', 'onChange'],
    init: {total: 50},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiPagination}}
);
