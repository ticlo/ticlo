import type {CSSProperties} from 'react';
import {
  BaseFunction,
  Block,
  BlockIO,
  defaultConfigs,
  Event,
  EventType,
  NO_EMIT,
  type PropDesc,
  type ValueType,
} from '@ticlo/core';

export const uiReactCompTags = ['react-comp'] as const;

export function uiBlockSlot(name: string): PropDesc {
  return {name, type: 'block', blockTags: uiReactCompTags};
}

export function uiNodeSlot(
  name: string,
  types: ValueType[] = ['string', 'block'],
  extra?: Partial<PropDesc>
): PropDesc {
  return {name, type: 'any', types, blockTags: uiReactCompTags, ...extra};
}

export const uiCommonAttributes = ['@d-lock', '@d-seal', '@d-hide'];
export const uiLeafAttributes = ['@d-lock', '@d-hide'];
export const uiCommonConfigs = defaultConfigs.concat('#order');
export const uiLeafConfigs = defaultConfigs;

export const uiShowProperty: PropDesc = {
  name: 'show',
  type: 'event',
};

export const uiHideProperty: PropDesc = {
  name: 'hide',
  type: 'event',
};

function setUnboundOpen(block: Block, nextOpen: boolean) {
  const property = block.getProperty('open', true);
  // Replacing a child Block would destroy it and remove it from the saved flow.
  if (property && !property.isBound() && !(property.getValue() instanceof Block)) {
    property.setOutput(nextOpen);
  }
}

export class UiOpenFunction extends BaseFunction<Block> {
  onCall(): boolean {
    return false;
  }

  inputChanged(input: BlockIO, val: unknown): boolean {
    if (!this._data || this._data._disabled || !this._data._flow._enabled) return false;
    if (input._name === 'show') {
      if (Event.check(val) === EventType.TRIGGER) {
        setUnboundOpen(this._data, true);
      }
    } else if (input._name === 'hide') {
      if (Event.check(val) === EventType.TRIGGER) {
        setUnboundOpen(this._data, false);
      }
    }
    return false;
  }

  run() {
    return NO_EMIT;
  }
}

/** Variant of `UiOpenFunction` for controls whose `open`, `show`, and `hide` live in `#optional`. */
export class UiOptionalOpenFunction extends UiOpenFunction {
  inputChanged(input: BlockIO, val: unknown): boolean {
    if (!this._data || this._data._disabled || !this._data._flow._enabled) return false;
    const optional = this._data.getOptionalProps();
    if (!optional.includes('open') || !optional.includes(input._name)) return false;
    return super.inputChanged(input, val);
  }
}

export const uiStyleProperty: PropDesc = {
  name: 'style',
  type: 'object',
  create: 'html:create-style',
};

export const uiClassProperty: PropDesc = {
  name: 'class',
  type: 'string',
};

export const uiNativePropsProperty: PropDesc = {
  name: 'props',
  type: 'object',
};

const unsafeKeys = new Set(['__proto__', 'constructor', 'prototype']);

function isStyleObject(value: unknown): value is CSSProperties {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Merge native `props`, explicit shortcut props (only defined values override),
 * and top-level `style` / `className` without mutating any inputs.
 */
export function mergeUiProps(
  nativeProps: Record<string, unknown> | undefined,
  shortcuts: Record<string, unknown>,
  options: {
    style?: unknown;
    className?: string;
    omitKeys?: ReadonlySet<string>;
  } = {}
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  const {style, className, omitKeys} = options;

  if (nativeProps) {
    for (const [key, value] of Object.entries(nativeProps)) {
      if (unsafeKeys.has(key) || key.startsWith('#') || key.startsWith('@') || omitKeys?.has(key)) {
        continue;
      }
      if (value !== undefined) result[key] = value;
    }
  }

  for (const [key, value] of Object.entries(shortcuts)) {
    if (value !== undefined && !unsafeKeys.has(key)) {
      result[key] = value;
    }
  }

  const nativeClass = typeof result.className === 'string' && result.className ? result.className : undefined;
  const blockClass = typeof className === 'string' && className ? className : undefined;
  if (nativeClass && blockClass) {
    result.className = `${nativeClass} ${blockClass}`;
  } else if (blockClass) {
    result.className = blockClass;
  } else if (nativeClass) {
    result.className = nativeClass;
  }

  const nativeStyle = isStyleObject(result.style) ? result.style : undefined;
  const blockStyle = isStyleObject(style) ? style : undefined;
  if (nativeStyle && blockStyle) {
    result.style = {...nativeStyle, ...blockStyle};
  } else if (blockStyle) {
    result.style = blockStyle;
  } else if (nativeStyle) {
    result.style = nativeStyle;
  }

  return result;
}

/** Invoke non-null function callbacks in order without letting spread overwrite handlers. */
export function composeCallbacks<Args extends unknown[]>(
  ...handlers: Array<((...args: Args) => void) | unknown>
): ((...args: Args) => void) | undefined {
  const fns = handlers.filter((fn): fn is (...args: Args) => void => typeof fn === 'function');
  if (!fns.length) return undefined;
  if (fns.length === 1) return fns[0];
  return (...args: Args) => {
    for (const fn of fns) fn(...args);
  };
}
