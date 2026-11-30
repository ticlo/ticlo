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
  const outputName = options?.outputName === undefined ? 'output' : options.outputName;
  const isControlled = useIsPropertyBound(block, propName);

  const [local, setLocal] = useState<{block: Block; external: T; value: T}>();
  const currentValue =
    !isControlled && local && local.block === block && Object.is(local.external, externalValue)
      ? local.value
      : externalValue;

  const stateRef = useRef({block, externalValue, isControlled});
  stateRef.current = {block, externalValue, isControlled};

  const setLocalValue = useCallback((nextValue: T) => {
    const {block: b, externalValue: ext, isControlled: ctrl} = stateRef.current;
    if (!ctrl) {
      setLocal({block: b, external: ext, value: nextValue});
    }
  }, []);

  useEffect(() => {
    if (isControlled) setLocal(undefined);
  }, [isControlled]);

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
