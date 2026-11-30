import {useCallback, useEffect, useRef, useState, useSyncExternalStore} from 'react';
import type {Block, BlockPropertyEvent, BlockPropertySubscriber} from '@ticlo/core';

/** Tracks whether `block[propName]` is driven by an active binding or raw source. */
export function useIsPropertyBound(block: Block, propName: string): boolean {
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      const prop = block?.getProperty(propName, true);
      if (!prop) return () => {};
      const subscriber: BlockPropertySubscriber = {
        onPropertyEvent(change: BlockPropertyEvent) {
          if ('bind' in change) onStoreChange();
        },
      };
      prop.subscribe(subscriber);
      return () => prop.unsubscribe(subscriber);
    },
    [block, propName]
  );
  return useSyncExternalStore(subscribe, () => Boolean(block?.getProperty(propName, true)?.isBound()));
}

export interface UseControlValueOptions {
  /** Output property updated with initial/external values; pass `false` to disable automatic output sync. */
  outputName?: string | false;
}

/**
 * Unifies Ticlo bound (strictly controlled) vs unbound (local state synced on external change) control props.
 */
export function useControlValue<T>(
  block: Block,
  propName: string,
  externalValue: T,
  options?: UseControlValueOptions
): readonly [T, (nextValue: T) => void, boolean] {
  const outputName = options?.outputName === undefined ? '#output' : options.outputName;
  const isControlled = useIsPropertyBound(block, propName);

  const prevRef = useRef({block, externalValue, isControlled, version: 0});
  const prev = prevRef.current;
  const version =
    prev.block !== block || prev.isControlled !== isControlled || !Object.is(prev.externalValue, externalValue)
      ? prev.version + 1
      : prev.version;
  if (version !== prev.version) {
    prevRef.current = {block, externalValue, isControlled, version};
  }

  const [local, setLocal] = useState<{version: number; value: T}>();
  const currentValue = !isControlled && local && local.version === version ? local.value : externalValue;

  const stateRef = useRef({version, isControlled});
  stateRef.current = {version, isControlled};

  const setLocalValue = useCallback((nextValue: T) => {
    const {version: v, isControlled: ctrl} = stateRef.current;
    if (!ctrl) {
      setLocal({version: v, value: nextValue});
    }
  }, []);

  const syncedRef = useRef<{block: Block; name: string | false; value: unknown} | undefined>(undefined);
  useEffect(() => {
    if (!block || !outputName) {
      syncedRef.current = undefined;
      return;
    }
    const prev = syncedRef.current;
    if (!prev || prev.block !== block || prev.name !== outputName) {
      syncedRef.current = {block, name: outputName, value: externalValue};
      if (externalValue !== undefined) block.updateValue(outputName, externalValue);
    } else if (!Object.is(prev.value, externalValue)) {
      prev.value = externalValue;
      block.updateValue(outputName, externalValue);
    }
  }, [block, outputName, externalValue]);

  return [currentValue, setLocalValue, isControlled] as const;
}
