import React, {useCallback} from 'react';
import {Transfer, type TransferProps} from 'antd';
import type {TransferDirection, TransferItem, TransferRef} from 'antd/es/transfer/index.js';
import type {TransferKey} from 'antd/es/transfer/interface.js';
import type {InputStatus} from 'antd/es/_util/statusUtils.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps, useControlValue} from '@ticlo/react';
import {useUiFormControl} from '../util/formField.tsx';
import {UiValues} from '../util/UiValues.ts';
import {emitUiEvent} from '../util/UiEvent.ts';
import {projectScalarObject} from '../util/luxonPicker.ts';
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

const transferStatuses = ['error', 'warning'] as const;

const transferPropMap = {
  dataSource: {value: UiValues.optionalArray},
  targetKeys: {value: UiValues.optionalArray},
  selectedKeys: {value: UiValues.optionalArray},
  titles: {value: UiValues.optionalArray},
  showSearch: {value: UiValues.optionalBoolean},
  disabled: {value: UiValues.optionalBoolean},
};

const transferOptionalMap = {
  oneWay: {value: UiValues.optionalBoolean},
  showSelectAll: {value: UiValues.optionalBoolean},
  pagination: {value: UiValues.any},
  status: {value: UiValues.optionalSelect, options: transferStatuses},
  labelField: {value: UiValues.optionalString},
  rowKeyField: {value: UiValues.optionalString},
  selectedKeysOutput: UiOptional.output,
  onChange: UiOptional.event,
  onSelectChange: UiOptional.event,
  onSearch: UiOptional.event,
};

const transferOmitKeys = new Set(['children', 'ref']);

const sampleTransferData: TransferItem[] = [
  {key: '1', title: 'Item 1'},
  {key: '2', title: 'Item 2'},
  {key: '3', title: 'Item 3'},
];

export function UiTransfer({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp<TransferRef>(block, {noChildren: true});
  const {dataSource, targetKeys, selectedKeys, titles, showSearch, disabled} = useBlockProps(block, transferPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, transferOptionalMap);

  const [controlTargetKeys, setTargetKeys, , formField] = useUiFormControl(block, 'targetKeys', targetKeys);
  const [controlSelectedKeys, setSelectedKeys] = useControlValue(block, 'selectedKeys', selectedKeys, {
    outputName: opt.selectedKeysOutput ? 'selectedKeysOutput' : false,
  });

  const resolvedLabelField = opt.labelField ?? 'title';
  const resolvedKeyField = opt.rowKeyField ?? 'key';

  const defaultRender = useCallback(
    (item: TransferItem) => {
      const label = item?.[resolvedLabelField] ?? item?.label ?? item?.[resolvedKeyField];
      return label !== undefined && label !== null ? String(label) : '';
    },
    [resolvedLabelField, resolvedKeyField]
  );

  const defaultRowKey = useCallback(
    (record: TransferItem): TransferKey => {
      const val = record?.[resolvedKeyField];
      return typeof val === 'string' || typeof val === 'number' ? val : String(val ?? '');
    },
    [resolvedKeyField]
  );

  const handleChange = (nextTargetKeys: TransferKey[], direction: TransferDirection, moveKeys: TransferKey[]) => {
    setTargetKeys(nextTargetKeys);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextTargetKeys, direction, moveKeys);
    }
    if (opt.onChange) {
      emitUiEvent(block, 'onChange', 'change', {
        targetKeys: projectScalarObject(nextTargetKeys),
        direction,
        moveKeys: projectScalarObject(moveKeys),
      });
    }
  };

  const handleSelectChange = (sourceSelectedKeys: TransferKey[], targetSelectedKeys: TransferKey[]) => {
    const combined = [...sourceSelectedKeys, ...targetSelectedKeys];
    setSelectedKeys(combined);
    if (opt.selectedKeysOutput) {
      block.updateValue('selectedKeysOutput', combined);
    }
    if (typeof nativeProps?.onSelectChange === 'function') {
      nativeProps.onSelectChange(sourceSelectedKeys, targetSelectedKeys);
    }
    if (opt.onSelectChange) {
      emitUiEvent(block, 'onSelectChange', 'selectChange', {
        sourceSelectedKeys: projectScalarObject(sourceSelectedKeys),
        targetSelectedKeys: projectScalarObject(targetSelectedKeys),
      });
    }
  };

  const handleSearch = (direction: TransferDirection, value: string) => {
    if (typeof nativeProps?.onSearch === 'function') {
      nativeProps.onSearch(direction, value);
    }
    emitUiEvent(block, 'onSearch', 'search', {direction, value});
  };

  const shortcuts: Record<string, unknown> = {
    dataSource: dataSource as TransferItem[] | undefined,
    targetKeys: (formField && controlTargetKeys === undefined ? [] : controlTargetKeys) as TransferKey[] | undefined,
    selectedKeys: controlSelectedKeys as TransferKey[] | undefined,
    titles: titles as React.ReactNode[] | undefined,
    showSearch,
    disabled,
    oneWay: opt.oneWay,
    showSelectAll: opt.showSelectAll,
    pagination: opt.pagination as TransferProps['pagination'],
    status: opt.status as InputStatus | undefined,
    render: typeof nativeProps?.render === 'function' ? nativeProps.render : defaultRender,
    rowKey: typeof nativeProps?.rowKey === 'function' ? nativeProps.rowKey : defaultRowKey,
    onChange: handleChange,
    onSelectChange: handleSelectChange,
    onSearch: opt.onSearch ? handleSearch : undefined,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: transferOmitKeys});

  return wrap(<Transfer ref={ref} {...(mergedProps as TransferProps)} />);
}

const transferOptional: Record<string, PropDesc> = {
  oneWay: {name: 'oneWay', type: 'toggle'},
  showSelectAll: {name: 'showSelectAll', type: 'toggle', default: true},
  pagination: {name: 'pagination', type: 'any', types: ['toggle', 'object']},
  status: {name: 'status', type: 'select', options: transferStatuses},
  labelField: {name: 'labelField', type: 'string', default: 'title'},
  rowKeyField: {name: 'rowKeyField', type: 'string', default: 'key'},
  selectedKeysOutput: {name: 'selectedKeysOutput', type: 'array', readonly: true},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onSelectChange: {name: 'onSelectChange', type: 'event', readonly: true},
  onSearch: {name: 'onSearch', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'transfer',
    icon: 'svg:right-left',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      {name: 'dataSource', type: 'array'},
      {name: 'targetKeys', type: 'array', pinned: true},
      {name: 'selectedKeys', type: 'array'},
      {name: 'titles', type: 'array'},
      {name: 'showSearch', type: 'toggle'},
      {name: 'disabled', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: transferOptional,
    optionalSuggestions: ['selectedKeysOutput', 'oneWay', 'onChange', 'onSelectChange'],
    init: {
      dataSource: sampleTransferData,
      titles: ['Source', 'Target'],
    },
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiTransfer}}
);
