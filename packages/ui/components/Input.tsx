import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {Input, type InputRef} from 'antd';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import type {Variant} from 'antd/es/config-provider/index.js';
import type {InputStatus} from 'antd/es/_util/statusUtils.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent, snapshotEvent} from '../util/UiEvent.ts';
import {
  mergeUiProps,
  uiAddonsProperty,
  uiClassProperty,
  uiCommonAttributes,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';

const inputSizes = ['small', 'medium', 'large'] as const;
const inputStatuses = ['error', 'warning'] as const;
const inputVariants = ['outlined', 'borderless', 'filled', 'underlined'] as const;

const inputPropMap = {
  value: {value: UiValues.optionalString},
  defaultValue: {value: UiValues.optionalString},
  placeholder: {value: UiValues.optionalString},
  size: {value: UiValues.optionalSelect, options: inputSizes},
  disabled: {value: UiValues.optionalBoolean},
  allowClear: {value: UiValues.optionalBoolean},
  status: {value: UiValues.optionalSelect, options: inputStatuses},
  variant: {value: UiValues.optionalSelect, options: inputVariants},
  maxLength: {value: UiValues.optionalNumber},
  showCount: {value: UiValues.optionalBoolean},
  readOnly: {value: UiValues.optionalBoolean},
  prefix: {value: UiValues.any},
  suffix: {value: UiValues.any},
};

const inputOmitKeys = new Set(['children', 'ref']);

function resolveInputElement(instance: InputRef | null): Element | null {
  return instance?.nativeElement ?? instance?.input ?? null;
}

interface PendingSelection {
  value: string;
  start: number | null;
  end: number | null;
  direction: 'forward' | 'backward' | 'none' | null;
}

interface DraftState {
  forValue: string;
  text: string;
}

export function UiInput({block}: {block: Block}) {
  const inputRef = useRef<InputRef | null>(null);
  const {style, className, nativeProps, ref, wrap} = useUiComp<InputRef>(block, {
    noChildren: true,
    ref: inputRef,
    resolveElement: resolveInputElement,
  });
  const {
    value,
    defaultValue,
    placeholder,
    size,
    disabled,
    allowClear,
    status,
    variant,
    maxLength,
    showCount,
    readOnly,
    prefix,
    suffix,
  } = useBlockProps(block, inputPropMap);

  const composingRef = useRef(false);
  const pendingSelectionRef = useRef<PendingSelection | null>(null);
  const [draft, setDraft] = useState<DraftState | undefined>();
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (draftTimerRef.current !== undefined) clearTimeout(draftTimerRef.current);
    };
  }, []);

  const scheduleDraftCleanup = () => {
    if (draftTimerRef.current !== undefined) clearTimeout(draftTimerRef.current);
    draftTimerRef.current = setTimeout(() => {
      draftTimerRef.current = undefined;
      if (!composingRef.current) {
        setDraft(undefined);
      }
    }, 50);
  };

  const activeDraft = draft && value !== undefined && draft.forValue === value ? draft.text : undefined;
  const controlledValue = value !== undefined ? (activeDraft ?? value) : undefined;

  useLayoutEffect(() => {
    const pending = pendingSelectionRef.current;
    const inputEl = inputRef.current?.input;
    if (!pending || !inputEl) return;
    if (controlledValue === pending.value) {
      if (document.activeElement === inputEl && pending.start !== null && pending.end !== null) {
        inputEl.setSelectionRange(pending.start, pending.end, pending.direction ?? undefined);
      }
      if (value === pending.value) {
        pendingSelectionRef.current = null;
      }
    }
  }, [controlledValue, value]);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const nextValue = event.target.value;
    if (value !== undefined) {
      pendingSelectionRef.current = {
        value: nextValue,
        start: event.target.selectionStart,
        end: event.target.selectionEnd,
        direction: event.target.selectionDirection,
      };
      setDraft({forValue: value, text: nextValue});
      if (!composingRef.current) scheduleDraftCleanup();
    }
    block.updateValue('output', nextValue);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(event);
    }
    emitUiEvent(block, 'onChange', 'change', {
      value: nextValue,
      event: snapshotEvent(event),
    });
  };

  const handleCompositionStart = (event: React.CompositionEvent<HTMLInputElement>) => {
    composingRef.current = true;
    if (draftTimerRef.current !== undefined) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = undefined;
    }
    if (typeof nativeProps?.onCompositionStart === 'function') {
      nativeProps.onCompositionStart(event);
    }
  };

  const handleCompositionEnd = (event: React.CompositionEvent<HTMLInputElement>) => {
    composingRef.current = false;
    const nextValue = event.currentTarget.value;
    if (value !== undefined) {
      pendingSelectionRef.current = {
        value: nextValue,
        start: event.currentTarget.selectionStart,
        end: event.currentTarget.selectionEnd,
        direction: event.currentTarget.selectionDirection,
      };
      setDraft({forValue: value, text: nextValue});
      scheduleDraftCleanup();
    }
    if (typeof nativeProps?.onCompositionEnd === 'function') {
      nativeProps.onCompositionEnd(event);
    }
  };

  const handlePressEnter = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof nativeProps?.onPressEnter === 'function') {
      nativeProps.onPressEnter(event);
    }
    emitUiEvent(block, 'onPressEnter', 'pressEnter', {
      value: event.currentTarget.value,
      event: snapshotEvent(event),
    });
  };

  const shortcuts: Record<string, unknown> = {
    defaultValue,
    placeholder,
    size: size as SizeType | undefined,
    disabled,
    allowClear,
    status: status as InputStatus | undefined,
    variant: variant as Variant | undefined,
    maxLength,
    showCount,
    readOnly,
    prefix: prefix !== undefined ? renderUiNode(prefix) : undefined,
    suffix: suffix !== undefined ? renderUiNode(suffix) : undefined,
    onChange: handleChange,
    onCompositionStart: handleCompositionStart,
    onCompositionEnd: handleCompositionEnd,
    onPressEnter: handlePressEnter,
  };
  if (controlledValue !== undefined) {
    shortcuts.value = controlledValue;
  }

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: inputOmitKeys});
  if (controlledValue === undefined) {
    delete mergedProps.value;
  }

  return wrap(<Input ref={ref} {...mergedProps} />);
}

const inputOptional: Record<string, PropDesc> = {
  status: {name: 'status', type: 'select', options: inputStatuses},
  variant: {name: 'variant', type: 'select', options: inputVariants},
  maxLength: {name: 'maxLength', type: 'number', min: 0, step: 1},
  showCount: {name: 'showCount', type: 'toggle'},
  readOnly: {name: 'readOnly', type: 'toggle'},
  prefix: {name: 'prefix', type: 'any'},
  suffix: {name: 'suffix', type: 'any'},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onPressEnter: {name: 'onPressEnter', type: 'event', readonly: true},
  props: uiNativePropsProperty,
  addons: uiAddonsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'input',
    icon: '^:in',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'value', type: 'string'},
      {name: 'defaultValue', type: 'string'},
      {name: 'placeholder', type: 'string'},
      {name: 'size', type: 'select', options: inputSizes},
      {name: 'disabled', type: 'toggle'},
      {name: 'allowClear', type: 'toggle'},
      {name: 'output', type: 'string', readonly: true, pinned: true},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: inputOptional,
    optionalSuggestions: ['onChange', 'onPressEnter', 'prefix', 'suffix', 'status', 'addons'],
    init: {'@d-seal': true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiInput}}
);
