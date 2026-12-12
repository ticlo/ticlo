import React, {useMemo} from 'react';
import {Mentions} from 'antd';
import type {MentionProps, MentionsOptionProps, MentionsRef} from 'antd/es/mentions/index.js';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import type {InputStatus} from 'antd/es/_util/statusUtils.js';
import type {Variant} from 'antd/es/config-provider/index.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, parseSelectOptions, selectOptionsProperty, useBlockProps} from '@ticlo/react';
import {useUiFormControl} from '../util/formField.tsx';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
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

const mentionsPlacements = ['top', 'bottom'] as const;
const mentionsStatuses = ['error', 'warning'] as const;
const mentionsVariants = ['outlined', 'borderless', 'filled', 'underlined'] as const;
const mentionsSizes = ['small', 'medium', 'large'] as const;

const mentionsPropMap = {
  options: {value: UiValues.any},
  value: {value: UiValues.optionalString},
  prefix: {value: UiValues.any},
  split: {value: UiValues.optionalString},
  placeholder: {value: UiValues.optionalString},
  allowClear: {value: UiValues.optionalBoolean},
  disabled: {value: UiValues.optionalBoolean},
};

const mentionsOptionalMap = {
  rows: {value: UiValues.optionalNumber},
  autoSize: {value: UiValues.any},
  placement: {value: UiValues.optionalSelect, options: mentionsPlacements},
  status: {value: UiValues.optionalSelect, options: mentionsStatuses},
  variant: {value: UiValues.optionalSelect, options: mentionsVariants},
  size: {value: UiValues.optionalSelect, options: mentionsSizes},
  readOnly: {value: UiValues.optionalBoolean},
  loading: {value: UiValues.optionalBoolean},
  onChange: UiOptional.event,
  onSelect: UiOptional.event,
  onSearch: UiOptional.event,
};

const mentionsOmitKeys = new Set(['children', 'ref']);

export function UiMentions({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp<MentionsRef>(block, {noChildren: true});
  const {
    options: rawOptions,
    value,
    prefix,
    split,
    placeholder,
    allowClear,
    disabled,
  } = useBlockProps(block, mentionsPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, mentionsOptionalMap);

  const [controlValue, setValue, , formField] = useUiFormControl(block, 'value', value);
  const options = useMemo<MentionsOptionProps[] | undefined>(() => {
    const parsed = parseSelectOptions(rawOptions);
    return parsed?.map((item) => ({
      value: String(item.value),
      label: item.label !== undefined ? renderUiNode(item.label) : undefined,
      disabled: item.disabled,
    }));
  }, [rawOptions]);

  const handleChange = (nextValue: string) => {
    setValue(nextValue);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextValue);
    }
    if (opt.onChange) {
      emitUiEvent(block, 'onChange', 'change', {value: nextValue});
    }
  };

  const handleSelect = (option: MentionsOptionProps, selectedPrefix: string) => {
    if (typeof nativeProps?.onSelect === 'function') {
      nativeProps.onSelect(option, selectedPrefix);
    }
    emitUiEvent(block, 'onSelect', 'select', {
      option: projectScalarObject(option),
      prefix: selectedPrefix,
    });
  };

  const handleSearch = (text: string, searchPrefix: string) => {
    if (typeof nativeProps?.onSearch === 'function') {
      nativeProps.onSearch(text, searchPrefix);
    }
    emitUiEvent(block, 'onSearch', 'search', {text, prefix: searchPrefix});
  };

  const shortcuts: Record<string, unknown> = {
    id: nativeProps?.id === undefined ? formField?.id : undefined,
    options,
    value: controlValue ?? '',
    prefix: prefix as MentionProps['prefix'],
    split,
    placeholder,
    allowClear,
    disabled,
    rows: opt.rows,
    autoSize: opt.autoSize as MentionProps['autoSize'],
    placement: opt.placement as MentionProps['placement'],
    status: opt.status as InputStatus | undefined,
    variant: opt.variant as Variant | undefined,
    size: opt.size as SizeType | undefined,
    readOnly: opt.readOnly,
    loading: opt.loading,
    onChange: handleChange,
    onSelect: opt.onSelect ? handleSelect : undefined,
    onSearch: opt.onSearch ? handleSearch : undefined,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: mentionsOmitKeys});

  return wrap(<Mentions ref={ref} {...(mergedProps as MentionProps)} />);
}

const mentionsOptional: Record<string, PropDesc> = {
  rows: {name: 'rows', type: 'number', min: 1, step: 1},
  autoSize: {name: 'autoSize', type: 'any', types: ['toggle', 'object']},
  placement: {name: 'placement', type: 'select', options: mentionsPlacements},
  status: {name: 'status', type: 'select', options: mentionsStatuses},
  variant: {name: 'variant', type: 'select', options: mentionsVariants},
  size: {name: 'size', type: 'select', options: mentionsSizes},
  readOnly: {name: 'readOnly', type: 'toggle'},
  loading: {name: 'loading', type: 'toggle'},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onSelect: {name: 'onSelect', type: 'event', readonly: true},
  onSearch: {name: 'onSearch', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'mentions',
    icon: 'antd:message',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      selectOptionsProperty,
      {name: 'value', type: 'string', pinned: true},
      {name: 'prefix', type: 'any', types: ['string', 'array'], default: '@'},
      {name: 'split', type: 'string', default: ' '},
      {name: 'placeholder', type: 'string'},
      {name: 'allowClear', type: 'toggle'},
      {name: 'disabled', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: mentionsOptional,
    optionalSuggestions: ['onChange', 'onSelect', 'onSearch', 'status'],
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiMentions}}
);
