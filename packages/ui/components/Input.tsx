import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {Input, type InputRef} from 'antd';
import type {OTPRef, OTPProps} from 'antd/es/input/OTP/index.js';
import type {TextAreaRef} from 'antd/es/input/TextArea.js';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import type {Variant} from 'antd/es/config-provider/index.js';
import type {InputStatus} from 'antd/es/_util/statusUtils.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {metaKey, useBlockProps} from '@ticlo/react';
import {useUiFormControl} from '../util/formField.tsx';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {emitUiEvent, snapshotEvent} from '../util/UiEvent.ts';
import {
  mergeUiProps,
  uiClassProperty,
  uiLeafAttributes,
  uiLeafConfigs,
  uiNativePropsProperty,
  uiNodeSlot,
  uiStyleProperty,
} from '../util/props.ts';
import {resolveDefaultElement, useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';

const inputSizes = ['small', 'medium', 'large'] as const;
const inputStatuses = ['error', 'warning'] as const;
const inputVariants = ['outlined', 'borderless', 'filled', 'underlined'] as const;

const baseTextInputPropMap = {
  value: {value: UiValues.optionalString},
  placeholder: {value: UiValues.optionalString},
  size: {value: UiValues.optionalSelect, options: inputSizes},
  disabled: {value: UiValues.optionalBoolean},
  allowClear: {value: UiValues.optionalBoolean},
};

const textAreaPropMap = {
  ...baseTextInputPropMap,
  rows: {value: UiValues.optionalNumber},
  autoSize: {value: UiValues.any},
};

const inputSearchPropMap = {
  ...baseTextInputPropMap,
  enterButton: {value: UiValues.any},
  loading: {value: UiValues.optionalBoolean},
};

const inputOtpPropMap = {
  value: {value: UiValues.optionalString},
  length: {value: UiValues.optionalNumber},
  mask: {value: UiValues.any},
  size: {value: UiValues.optionalSelect, options: inputSizes},
  disabled: {value: UiValues.optionalBoolean},
};

const commonTextInputOptionalMap = {
  status: {value: UiValues.optionalSelect, options: inputStatuses},
  variant: {value: UiValues.optionalSelect, options: inputVariants},
  maxLength: {value: UiValues.optionalNumber},
  showCount: {value: UiValues.optionalBoolean},
  readOnly: {value: UiValues.optionalBoolean},
  onChange: UiOptional.event,
  onPressEnter: UiOptional.event,
};

const affixOptionalMap = {
  ...commonTextInputOptionalMap,
  prefix: {value: UiValues.any},
  suffix: {value: UiValues.any},
};

const inputPasswordOptionalMap = {
  ...affixOptionalMap,
  visibilityToggle: {value: UiValues.optionalBoolean},
};

const inputSearchOptionalMap = {
  ...affixOptionalMap,
  onSearch: UiOptional.event,
};

const inputOtpOptionalMap = {
  status: {value: UiValues.optionalSelect, options: inputStatuses},
  variant: {value: UiValues.optionalSelect, options: inputVariants},
  separator: {value: UiValues.any},
  onChange: UiOptional.event,
  onInput: UiOptional.event,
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
 * Shared text input handling for bindings, cursor position, IME composition, and Ticlo events
 * for `Input`, `Input.TextArea`, `Input.Password`, and `Input.Search`.
 */
function useControlledTextInput<El extends HTMLInputElement | HTMLTextAreaElement>(
  block: Block,
  value: string | undefined,
  getInputElement: () => El | null | undefined,
  eventFlags: {onChange: boolean; onPressEnter: boolean},
  nativeProps?: Record<string, unknown>
) {
  const [controlValue, setValue, isBound, formField] = useUiFormControl(block, 'value', value);
  const isAsyncControlled = isBound;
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

  const boundKey = controlValue ?? '';
  const activeDraft = isAsyncControlled && draft && draft.forValue === boundKey ? draft.text : undefined;
  const renderedValue = activeDraft ?? boundKey;

  useLayoutEffect(() => {
    const pending = pendingSelectionRef.current;
    const inputEl = getInputElement();
    if (!pending || !inputEl) return;
    if (renderedValue === pending.value) {
      if (
        document.activeElement === inputEl &&
        pending.start !== null &&
        pending.end !== null &&
        (inputEl.selectionStart !== pending.start || inputEl.selectionEnd !== pending.end)
      ) {
        inputEl.setSelectionRange(pending.start, pending.end, pending.direction ?? undefined);
      }
      if (!isAsyncControlled || boundKey === pending.value) {
        pendingSelectionRef.current = null;
      }
    }
  }, [renderedValue, boundKey, isAsyncControlled, getInputElement]);

  const handleChange = (event: React.ChangeEvent<El>) => {
    const nextValue = event.target.value;
    pendingSelectionRef.current = {
      value: nextValue,
      start: event.target.selectionStart,
      end: event.target.selectionEnd,
      direction: event.target.selectionDirection,
    };
    if (isAsyncControlled) {
      setDraft({forValue: boundKey, text: nextValue});
      if (!composingRef.current) scheduleDraftCleanup();
    }
    setValue(nextValue);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(event);
    }
    if (eventFlags.onChange) {
      emitUiEvent(block, 'onChange', 'change', {
        value: nextValue,
        event: snapshotEvent(event),
      });
    }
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
    pendingSelectionRef.current = {
      value: nextValue,
      start: event.currentTarget.selectionStart,
      end: event.currentTarget.selectionEnd,
      direction: event.currentTarget.selectionDirection,
    };
    if (isAsyncControlled) {
      setDraft({forValue: boundKey, text: nextValue});
      scheduleDraftCleanup();
    }
    setValue(nextValue);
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
    controlledValue: renderedValue,
    fieldId: formField?.id,
    handlers: {
      onChange: handleChange,
      onCompositionStart: handleCompositionStart,
      onCompositionEnd: handleCompositionEnd,
      onPressEnter: eventFlags.onPressEnter ? handlePressEnter : undefined,
    },
  };
}

function buildTextInputShortcuts<El extends HTMLInputElement | HTMLTextAreaElement>(
  props: {
    placeholder?: string;
    size?: string;
    disabled?: boolean;
    allowClear?: boolean;
  },
  opt: {
    status?: string;
    variant?: string;
    maxLength?: number;
    showCount?: boolean;
    readOnly?: boolean;
  },
  controlledValue: string,
  handlers: ReturnType<typeof useControlledTextInput<El>>['handlers'],
  extra?: Record<string, unknown>
) {
  return {
    value: controlledValue,
    placeholder: props.placeholder,
    size: props.size as SizeType | undefined,
    disabled: props.disabled,
    allowClear: props.allowClear,
    status: opt.status as InputStatus | undefined,
    variant: opt.variant as Variant | undefined,
    maxLength: opt.maxLength,
    showCount: opt.showCount,
    readOnly: opt.readOnly,
    ...extra,
    ...handlers,
  };
}

export function UiInput({block}: {block: Block}) {
  const inputRef = useRef<InputRef | null>(null);
  const {style, className, ref, wrap} = useUiComp<InputRef>(block, {
    noChildren: true,
    ref: inputRef,
  });
  const props = useBlockProps(block, baseTextInputPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, affixOptionalMap);
  const {controlledValue, fieldId, handlers} = useControlledTextInput<HTMLInputElement>(
    block,
    props.value,
    () => inputRef.current?.input,
    opt,
    nativeProps
  );
  const shortcuts = buildTextInputShortcuts(props, opt, controlledValue, handlers, {
    id: nativeProps?.id === undefined ? fieldId : undefined,
    prefix: opt.prefix !== undefined ? renderUiNode(opt.prefix) : undefined,
    suffix: opt.suffix !== undefined ? renderUiNode(opt.suffix) : undefined,
  });
  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: inputOmitKeys});

  return wrap(<Input ref={ref} {...mergedProps} />);
}

export function UiTextArea({block}: {block: Block}) {
  const textAreaRef = useRef<TextAreaRef | null>(null);
  const {style, className, ref, wrap} = useUiComp<TextAreaRef>(block, {
    noChildren: true,
    ref: textAreaRef,
  });
  const props = useBlockProps(block, textAreaPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, commonTextInputOptionalMap);
  const {controlledValue, fieldId, handlers} = useControlledTextInput<HTMLTextAreaElement>(
    block,
    props.value,
    () => textAreaRef.current?.resizableTextArea?.textArea,
    opt,
    nativeProps
  );
  const shortcuts = buildTextInputShortcuts(props, opt, controlledValue, handlers, {
    id: nativeProps?.id === undefined ? fieldId : undefined,
    rows: props.rows,
    autoSize: props.autoSize,
  });
  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: inputOmitKeys});

  return wrap(<Input.TextArea ref={ref} {...mergedProps} />);
}

export function UiInputPassword({block}: {block: Block}) {
  const inputRef = useRef<InputRef | null>(null);
  const {style, className, ref, wrap} = useUiComp<InputRef>(block, {
    noChildren: true,
    ref: inputRef,
  });
  const props = useBlockProps(block, baseTextInputPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, inputPasswordOptionalMap);
  const {controlledValue, fieldId, handlers} = useControlledTextInput<HTMLInputElement>(
    block,
    props.value,
    () => inputRef.current?.input,
    opt,
    nativeProps
  );
  const shortcuts = buildTextInputShortcuts(props, opt, controlledValue, handlers, {
    id: nativeProps?.id === undefined ? fieldId : undefined,
    visibilityToggle: opt.visibilityToggle,
    prefix: opt.prefix !== undefined ? renderUiNode(opt.prefix) : undefined,
    suffix: opt.suffix !== undefined ? renderUiNode(opt.suffix) : undefined,
  });
  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: inputOmitKeys});

  return wrap(<Input.Password ref={ref} {...mergedProps} />);
}

function resolveSearchElement(instance: InputRef | null): Element | null {
  const el = resolveDefaultElement(instance);
  return el?.closest('.ant-input-search') ?? el;
}

export function UiInputSearch({block}: {block: Block}) {
  const inputRef = useRef<InputRef | null>(null);
  const {style, className, ref, wrap} = useUiComp<InputRef>(block, {
    noChildren: true,
    ref: inputRef,
    resolveElement: resolveSearchElement,
  });
  const props = useBlockProps(block, inputSearchPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, inputSearchOptionalMap);
  const {controlledValue, fieldId, handlers} = useControlledTextInput<HTMLInputElement>(
    block,
    props.value,
    () => inputRef.current?.input,
    opt,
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

  const shortcuts = buildTextInputShortcuts(props, opt, controlledValue, handlers, {
    id: nativeProps?.id === undefined ? fieldId : undefined,
    enterButton:
      props.enterButton !== undefined
        ? typeof props.enterButton === 'boolean'
          ? props.enterButton
          : renderUiNode(props.enterButton)
        : undefined,
    loading: props.loading,
    prefix: opt.prefix !== undefined ? renderUiNode(opt.prefix) : undefined,
    suffix: opt.suffix !== undefined ? renderUiNode(opt.suffix) : undefined,
    onSearch: opt.onSearch ? handleSearch : undefined,
  });
  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: inputOmitKeys});

  return wrap(<Input.Search ref={ref} {...mergedProps} />);
}

export function UiInputOTP({block}: {block: Block}) {
  const {style, className, ref, wrap} = useUiComp<OTPRef>(block, {noChildren: true});
  const props = useBlockProps(block, inputOtpPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, inputOtpOptionalMap);
  const [controlValue, setValue, , formField] = useUiFormControl(block, 'value', props.value);

  const handleInput = (values: string[]) => {
    const joined = values.join('');
    setValue(joined);
    if (typeof nativeProps?.onInput === 'function') {
      nativeProps.onInput(values);
    }
    emitUiEvent(block, 'onInput', 'input', {values});
  };

  const handleChange = (nextValue: string) => {
    setValue(nextValue);
    if (typeof nativeProps?.onChange === 'function') {
      nativeProps.onChange(nextValue);
    }
    if (opt.onChange) {
      emitUiEvent(block, 'onChange', 'change', {value: nextValue});
    }
  };

  const shortcuts: Record<string, unknown> = {
    id: nativeProps?.id === undefined ? formField?.id : undefined,
    value: controlValue ?? '',
    length: props.length,
    mask: props.mask as OTPProps['mask'],
    size: props.size as SizeType | undefined,
    disabled: props.disabled,
    status: opt.status as InputStatus | undefined,
    variant: opt.variant as Variant | undefined,
    separator: opt.separator !== undefined ? renderUiNode(opt.separator) : undefined,
    onInput: opt.onInput ? handleInput : undefined,
    onChange: handleChange,
  };
  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: inputOmitKeys});

  return wrap(<Input.OTP ref={ref} {...(mergedProps as OTPProps)} />);
}

const commonTextInputProperties: PropDesc[] = [
  {name: 'value', type: 'string', pinned: true},
  {name: 'placeholder', type: 'string'},
  {name: 'size', type: 'select', options: inputSizes},
  {name: 'disabled', type: 'toggle'},
  {name: 'allowClear', type: 'toggle'},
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
};

const affixOptional: Record<string, PropDesc> = {
  ...commonTextInputOptional,
  prefix: uiNodeSlot('prefix'),
  suffix: uiNodeSlot('suffix'),
};

globalFunctions.addFactory(
  null,
  {
    name: 'input',
    icon: '-2:in',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: commonTextInputProperties,
    optional: affixOptional,
    optionalSuggestions: ['onChange', 'onPressEnter', 'prefix', 'suffix', 'status'],
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiInput}}
);

globalFunctions.addFactory(
  null,
  {
    name: 'textarea',
    icon: 'svg:pen-to-square',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      ...commonTextInputProperties,
      {name: 'rows', type: 'number', min: 1, step: 1},
      {name: 'autoSize', type: 'any'},
    ],
    optional: commonTextInputOptional,
    optionalSuggestions: ['onChange', 'onPressEnter', 'status'],
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiTextArea}}
);

globalFunctions.addFactory(
  null,
  {
    name: 'input-password',
    icon: 'svg:lock',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: commonTextInputProperties,
    optional: {
      ...affixOptional,
      visibilityToggle: {name: 'visibilityToggle', type: 'toggle', default: true},
    },
    optionalSuggestions: ['visibilityToggle', 'onChange', 'onPressEnter', 'prefix', 'status'],
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiInputPassword}}
);

globalFunctions.addFactory(
  null,
  {
    name: 'input-search',
    icon: 'svg:magnifying-glass',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      {name: 'value', type: 'string', pinned: true},
      {name: 'placeholder', type: 'string'},
      uiNodeSlot('enterButton', ['toggle', 'string', 'block']),
      {name: 'loading', type: 'toggle'},
      {name: 'size', type: 'select', options: inputSizes},
      {name: 'disabled', type: 'toggle'},
      {name: 'allowClear', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: {
      ...affixOptional,
      onSearch: {name: 'onSearch', type: 'event', readonly: true},
    },
    optionalSuggestions: ['onSearch', 'onChange', 'status'],
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiInputSearch}}
);

globalFunctions.addFactory(
  null,
  {
    name: 'input-otp',
    icon: 'svg:key',
    tags: ['react-comp'],
    configs: uiLeafConfigs,
    attributes: uiLeafAttributes,
    properties: [
      {name: 'value', type: 'string', pinned: true},
      {name: 'length', type: 'number', default: 6, min: 1, step: 1},
      {name: 'mask', type: 'any', types: ['toggle', 'string']},
      {name: 'size', type: 'select', options: inputSizes},
      {name: 'disabled', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: {
      status: {name: 'status', type: 'select', options: inputStatuses},
      variant: {name: 'variant', type: 'select', options: inputVariants},
      separator: uiNodeSlot('separator'),
      onChange: {name: 'onChange', type: 'event', readonly: true},
      onInput: {name: 'onInput', type: 'event', readonly: true},
      props: uiNativePropsProperty,
    },
    optionalSuggestions: ['onChange', 'onInput', 'separator', 'status'],
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiInputOTP}}
);
