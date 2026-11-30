import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {Input, type InputRef} from 'antd';
import type {TextAreaRef} from 'antd/es/input/TextArea.js';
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
import {resolveDefaultElement, useUiComp} from '../util/useUiComp.tsx';

const inputSizes = ['small', 'medium', 'large'] as const;
const inputStatuses = ['error', 'warning'] as const;
const inputVariants = ['outlined', 'borderless', 'filled', 'underlined'] as const;

const baseTextInputPropMap = {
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
};

const inputWithAffixesPropMap = {
  ...baseTextInputPropMap,
  prefix: {value: UiValues.any},
  suffix: {value: UiValues.any},
};

const textAreaPropMap = {
  ...baseTextInputPropMap,
  rows: {value: UiValues.optionalNumber},
  autoSize: {value: UiValues.any},
};

const inputPasswordPropMap = {
  ...inputWithAffixesPropMap,
  visibilityToggle: {value: UiValues.optionalBoolean},
};

const inputSearchPropMap = {
  ...inputWithAffixesPropMap,
  enterButton: {value: UiValues.any},
  loading: {value: UiValues.optionalBoolean},
};

const inputOmitKeys = new Set(['children', 'ref']);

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

/**
 * Shared controlled-value, cursor-preservation, IME composition, and Ticlo event wiring
 * for `Input`, `Input.TextArea`, `Input.Password`, and `Input.Search`.
 */
function useControlledTextInput<El extends HTMLInputElement | HTMLTextAreaElement>(
  block: Block,
  value: string | undefined,
  getInputElement: () => El | null | undefined,
  nativeProps?: Record<string, unknown>
) {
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
    const inputEl = getInputElement();
    if (!pending || !inputEl) return;
    if (controlledValue === pending.value) {
      if (document.activeElement === inputEl && pending.start !== null && pending.end !== null) {
        inputEl.setSelectionRange(pending.start, pending.end, pending.direction ?? undefined);
      }
      if (value === pending.value) {
        pendingSelectionRef.current = null;
      }
    }
  }, [controlledValue, value, getInputElement]);

  const handleChange = (event: React.ChangeEvent<El>) => {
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

  const handleCompositionStart = (event: React.CompositionEvent<El>) => {
    composingRef.current = true;
    if (draftTimerRef.current !== undefined) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = undefined;
    }
    if (typeof nativeProps?.onCompositionStart === 'function') {
      nativeProps.onCompositionStart(event);
    }
  };

  const handleCompositionEnd = (event: React.CompositionEvent<El>) => {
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

  const handlePressEnter = (event: React.KeyboardEvent<El>) => {
    if (typeof nativeProps?.onPressEnter === 'function') {
      nativeProps.onPressEnter(event);
    }
    emitUiEvent(block, 'onPressEnter', 'pressEnter', {
      value: event.currentTarget.value,
      event: snapshotEvent(event),
    });
  };

  return {
    controlledValue,
    handlers: {
      onChange: handleChange,
      onCompositionStart: handleCompositionStart,
      onCompositionEnd: handleCompositionEnd,
      onPressEnter: handlePressEnter,
    },
  };
}

function buildTextInputShortcuts<El extends HTMLInputElement | HTMLTextAreaElement>(
  props: {
    defaultValue?: string;
    placeholder?: string;
    size?: string;
    disabled?: boolean;
    allowClear?: boolean;
    status?: string;
    variant?: string;
    maxLength?: number;
    showCount?: boolean;
    readOnly?: boolean;
  },
  controlledValue: string | undefined,
  handlers: ReturnType<typeof useControlledTextInput<El>>['handlers'],
  extra?: Record<string, unknown>
) {
  const shortcuts: Record<string, unknown> = {
    defaultValue: props.defaultValue,
    placeholder: props.placeholder,
    size: props.size as SizeType | undefined,
    disabled: props.disabled,
    allowClear: props.allowClear,
    status: props.status as InputStatus | undefined,
    variant: props.variant as Variant | undefined,
    maxLength: props.maxLength,
    showCount: props.showCount,
    readOnly: props.readOnly,
    ...extra,
    ...handlers,
  };
  if (controlledValue !== undefined) {
    shortcuts.value = controlledValue;
  }
  return shortcuts;
}

export function UiInput({block}: {block: Block}) {
  const inputRef = useRef<InputRef | null>(null);
  const {style, className, nativeProps, ref, wrap} = useUiComp<InputRef>(block, {
    noChildren: true,
    ref: inputRef,
  });
  const props = useBlockProps(block, inputWithAffixesPropMap);
  const {controlledValue, handlers} = useControlledTextInput<HTMLInputElement>(
    block,
    props.value,
    () => inputRef.current?.input,
    nativeProps
  );
  const shortcuts = buildTextInputShortcuts(props, controlledValue, handlers, {
    prefix: props.prefix !== undefined ? renderUiNode(props.prefix) : undefined,
    suffix: props.suffix !== undefined ? renderUiNode(props.suffix) : undefined,
  });
  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: inputOmitKeys});
  if (controlledValue === undefined) {
    delete mergedProps.value;
  }

  return wrap(<Input ref={ref} {...mergedProps} />);
}

export function UiTextArea({block}: {block: Block}) {
  const textAreaRef = useRef<TextAreaRef | null>(null);
  const {style, className, nativeProps, ref, wrap} = useUiComp<TextAreaRef>(block, {
    noChildren: true,
    ref: textAreaRef,
  });
  const props = useBlockProps(block, textAreaPropMap);
  const {controlledValue, handlers} = useControlledTextInput<HTMLTextAreaElement>(
    block,
    props.value,
    () => textAreaRef.current?.resizableTextArea?.textArea,
    nativeProps
  );
  const shortcuts = buildTextInputShortcuts(props, controlledValue, handlers, {
    rows: props.rows,
    autoSize: props.autoSize,
  });
  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: inputOmitKeys});
  if (controlledValue === undefined) {
    delete mergedProps.value;
  }

  return wrap(<Input.TextArea ref={ref} {...mergedProps} />);
}

export function UiInputPassword({block}: {block: Block}) {
  const inputRef = useRef<InputRef | null>(null);
  const {style, className, nativeProps, ref, wrap} = useUiComp<InputRef>(block, {
    noChildren: true,
    ref: inputRef,
  });
  const props = useBlockProps(block, inputPasswordPropMap);
  const {controlledValue, handlers} = useControlledTextInput<HTMLInputElement>(
    block,
    props.value,
    () => inputRef.current?.input,
    nativeProps
  );
  const shortcuts = buildTextInputShortcuts(props, controlledValue, handlers, {
    visibilityToggle: props.visibilityToggle,
    prefix: props.prefix !== undefined ? renderUiNode(props.prefix) : undefined,
    suffix: props.suffix !== undefined ? renderUiNode(props.suffix) : undefined,
  });
  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: inputOmitKeys});
  if (controlledValue === undefined) {
    delete mergedProps.value;
  }

  return wrap(<Input.Password ref={ref} {...mergedProps} />);
}

function resolveSearchElement(instance: InputRef | null): Element | null {
  const el = resolveDefaultElement(instance);
  return el?.closest('.ant-input-search') ?? el;
}

export function UiInputSearch({block}: {block: Block}) {
  const inputRef = useRef<InputRef | null>(null);
  const {style, className, nativeProps, ref, wrap} = useUiComp<InputRef>(block, {
    noChildren: true,
    ref: inputRef,
    resolveElement: resolveSearchElement,
  });
  const props = useBlockProps(block, inputSearchPropMap);
  const {controlledValue, handlers} = useControlledTextInput<HTMLInputElement>(
    block,
    props.value,
    () => inputRef.current?.input,
    nativeProps
  );
  const handleSearch = (
    searchValue: string,
    event?: React.ChangeEvent<HTMLInputElement> | React.MouseEvent<HTMLElement> | React.KeyboardEvent<HTMLInputElement>,
    info?: {source?: 'clear' | 'input'}
  ) => {
    if (typeof nativeProps?.onSearch === 'function') {
      nativeProps.onSearch(searchValue, event, info);
    }
    emitUiEvent(block, 'onSearch', 'search', {
      value: searchValue,
      source: info?.source,
      event: snapshotEvent(event),
    });
  };

  const shortcuts = buildTextInputShortcuts(props, controlledValue, handlers, {
    enterButton:
      props.enterButton !== undefined
        ? typeof props.enterButton === 'boolean'
          ? props.enterButton
          : renderUiNode(props.enterButton)
        : undefined,
    loading: props.loading,
    prefix: props.prefix !== undefined ? renderUiNode(props.prefix) : undefined,
    suffix: props.suffix !== undefined ? renderUiNode(props.suffix) : undefined,
    onSearch: handleSearch,
  });
  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: inputOmitKeys});
  if (controlledValue === undefined) {
    delete mergedProps.value;
  }

  return wrap(<Input.Search ref={ref} {...mergedProps} />);
}

const commonTextInputProperties: PropDesc[] = [
  {name: 'value', type: 'string'},
  {name: 'defaultValue', type: 'string'},
  {name: 'placeholder', type: 'string'},
  {name: 'size', type: 'select', options: inputSizes},
  {name: 'disabled', type: 'toggle'},
  {name: 'allowClear', type: 'toggle'},
  {name: 'output', type: 'string', readonly: true, pinned: true},
  uiStyleProperty,
  uiClassProperty,
];

const commonTextInputOptional: Record<string, PropDesc> = {
  status: {name: 'status', type: 'select', options: inputStatuses},
  variant: {name: 'variant', type: 'select', options: inputVariants},
  maxLength: {name: 'maxLength', type: 'number', min: 0, step: 1},
  showCount: {name: 'showCount', type: 'toggle'},
  readOnly: {name: 'readOnly', type: 'toggle'},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onPressEnter: {name: 'onPressEnter', type: 'event', readonly: true},
  props: uiNativePropsProperty,
  addons: uiAddonsProperty,
};

const affixOptional: Record<string, PropDesc> = {
  ...commonTextInputOptional,
  prefix: {name: 'prefix', type: 'any'},
  suffix: {name: 'suffix', type: 'any'},
};

globalFunctions.addFactory(
  null,
  {
    name: 'input',
    icon: '^:in',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: commonTextInputProperties,
    optional: affixOptional,
    optionalSuggestions: ['onChange', 'onPressEnter', 'prefix', 'suffix', 'status', 'addons'],
    init: {'@d-seal': true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiInput}}
);

globalFunctions.addFactory(
  null,
  {
    name: 'textarea',
    icon: 'antd:edit',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: commonTextInputProperties,
    optional: {
      ...commonTextInputOptional,
      rows: {name: 'rows', type: 'number', min: 1, step: 1},
      autoSize: {name: 'autoSize', type: 'any'},
    },
    optionalSuggestions: ['rows', 'autoSize', 'onChange', 'onPressEnter', 'status', 'addons'],
    init: {'@d-seal': true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiTextArea}}
);

globalFunctions.addFactory(
  null,
  {
    name: 'input-password',
    icon: 'antd:lock',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: commonTextInputProperties,
    optional: {
      ...affixOptional,
      visibilityToggle: {name: 'visibilityToggle', type: 'toggle', default: true},
    },
    optionalSuggestions: ['visibilityToggle', 'onChange', 'onPressEnter', 'prefix', 'status', 'addons'],
    init: {'@d-seal': true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiInputPassword}}
);

globalFunctions.addFactory(
  null,
  {
    name: 'input-search',
    icon: 'antd:search',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiCommonAttributes,
    properties: [
      {name: 'value', type: 'string'},
      {name: 'defaultValue', type: 'string'},
      {name: 'placeholder', type: 'string'},
      {name: 'enterButton', type: 'any'},
      {name: 'loading', type: 'toggle'},
      {name: 'size', type: 'select', options: inputSizes},
      {name: 'disabled', type: 'toggle'},
      {name: 'allowClear', type: 'toggle'},
      {name: 'output', type: 'string', readonly: true, pinned: true},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: {
      ...affixOptional,
      onSearch: {name: 'onSearch', type: 'event', readonly: true},
    },
    optionalSuggestions: ['onSearch', 'onChange', 'enterButton', 'loading', 'status', 'addons'],
    init: {'@d-seal': true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiInputSearch}}
);
