import {useCallback, useMemo, useSyncExternalStore} from 'react';
import {Block, Event} from '@ticlo/core';

const noop = () => {};

const eventFields = [
  'type',
  'timeStamp',
  'defaultPrevented',
  'clientX',
  'clientY',
  'button',
  'buttons',
  'pointerId',
  'pointerType',
  'key',
  'code',
  'repeat',
  'altKey',
  'ctrlKey',
  'metaKey',
  'shiftKey',
  'deltaX',
  'deltaY',
  'deltaMode',
] as const;

export type ScalarEventSnapshot = Record<string, string | number | boolean>;

/** Extract scalar fields from a DOM/SyntheticEvent without retaining DOM or React references. */
export function snapshotEvent(event: unknown): ScalarEventSnapshot | undefined {
  if (!event || typeof event !== 'object') return undefined;
  const data: ScalarEventSnapshot = {};
  let hasField = false;
  for (const key of eventFields) {
    const value: unknown = Reflect.get(event, key);
    if (
      typeof value === 'string' ||
      typeof value === 'boolean' ||
      (typeof value === 'number' && Number.isFinite(value))
    ) {
      data[key] = value;
      hasField = true;
    }
  }
  return hasField ? data : undefined;
}

/** Serializable Ticlo event carrying a sanitized scalar/DTO payload. */
export class UiEvent<T extends Record<string, unknown> = Record<string, unknown>> extends Event<T> {
  toArrow() {
    return {type: this.type, data: this.data};
  }
}

export function emitUiEvent(block: Block, name: string, type: string, data?: Record<string, unknown>) {
  block.updateValue(name, new UiEvent(type, data));
}

function readOptionalEventMask(block: Block | undefined, names: readonly string[]): number {
  const optional = block?.getValue('#optional');
  if (!Array.isArray(optional) || optional.length === 0) return 0;
  let mask = 0;
  for (let i = 0; i < names.length; ++i) {
    if (optional.includes(names[i])) mask |= 1 << i;
  }
  return mask;
}

function buildOptionalEventSnapshot<T extends readonly string[]>(
  names: T,
  mask: number
): Readonly<Record<T[number], boolean>> {
  const result: Record<string, boolean> = {};
  for (let i = 0; i < names.length; ++i) {
    result[names[i]] = Boolean(mask & (1 << i));
  }
  return result as Readonly<Record<T[number], boolean>>;
}

/**
 * Subscribe to whether named optional events are enabled in `block.#optional`,
 * keeping snapshots stable across unrelated `#optional` edits.
 */
export function useUiEvents<const T extends readonly string[]>(
  block: Block,
  names: T
): Readonly<Record<T[number], boolean>> {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!block) return noop;
      const property = block.getProperty('#optional', true);
      const listener = {onChange};
      property.listen(listener);
      return () => property.unlisten(listener);
    },
    [block]
  );
  const mask = useSyncExternalStore(subscribe, () => readOptionalEventMask(block, names));
  const namesKey = names.join('\0');
  return useMemo(
    () => buildOptionalEventSnapshot(namesKey ? namesKey.split('\0') : [], mask),
    [mask, namesKey]
  ) as Readonly<Record<T[number], boolean>>;
}
