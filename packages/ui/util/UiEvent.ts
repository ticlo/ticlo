import {Block, Event} from '@ticlo/core';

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
  toJsonEsc() {
    return {type: this.type, data: this.data};
  }
}

export function emitUiEvent(block: Block, name: string, type: string, data?: Record<string, unknown>) {
  block.updateValue(name, new UiEvent(type, data));
}
