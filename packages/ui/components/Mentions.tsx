import React, {useMemo} from 'react';
import {Mentions} from 'antd';
import type {MentionProps, MentionsOptionProps, MentionsRef} from 'antd/es/mentions/index.js';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import type {InputStatus} from 'antd/es/_util/statusUtils.js';
import type {Variant} from 'antd/es/config-provider/index.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, parseSelectOptions, selectOptionsProperty, useBlockProps, useControlValue} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent, useUiEvents} from '../util/UiEvent.ts';
import {projectScalarObject} from '../util/luxonPicker.ts';
import {
  mergeUiProps,
  uiClassProperty,
  uiCommonAttributes,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';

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
  rows: {value: UiValues.optionalNumber},
  autoSize: {value: UiValues.any},
  placement: {value: UiValues.optionalSelect, options: mentionsPlacements},
  status: {value: UiValues.optionalSelect, options: mentionsStatuses},
  variant: {value: UiValues.optionalSelect, options: mentionsVariants},
  size: {value: UiValues.optionalSelect, options: mentionsSizes},
  readOnly: {value: UiValues.optionalBoolean},
  loading: {value: UiValues.optionalBoolean},
};

const mentionsOmitKeys = new Set(['children', 'ref']);

const mentionsEvents = ['onChange', 'onSelect', 'onSearch'] as const;

export function UiMentions({block}: {block: Block}) {
  const {style, className, nativeProps, ref, wrap} = useUiComp<MentionsRef>(block, {noChildren: true});
  const {
    options: rawOptions,
    value,
    prefix,
    split,
    placeholder,
    allowClear,
    disabled,
    rows,
    autoSize,
    placement,
    status,
    variant,
    size,
    readOnly,
    loading,
  } = useBlockProps(block, mentionsPropMap);
  const events = useUiEvents(block, mentionsEvents);

  const [controlValue, setValue] = useControlValue(block, 'value', value);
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
    if (events.onChange) {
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
    options,
    value: controlValue ?? '',
    prefix: prefix as MentionProps['prefix'],
    split,
    placeholder,
    allowClear,
    disabled,
    rows,
    autoSize: autoSize as MentionProps['autoSize'],
    placement: placement as MentionProps['placement'],
    status: status as InputStatus | undefined,
    variant: variant as Variant | undefined,
    size: size as SizeType | undefined,
    readOnly,
    loading,
    onChange: handleChange,
    onSelect: events.onSelect ? handleSelect : undefined,
    onSearch: events.onSearch ? handleSearch : undefined,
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
    attributes: uiCommonAttributes,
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
