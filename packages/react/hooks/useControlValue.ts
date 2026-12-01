import {useCallback, useEffect, useSyncExternalStore} from 'react';
import {Block, type BlockPropertyEvent, type BlockPropertySubscriber} from '@ticlo/core';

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
  /** Optional secondary output that mirrors the input, such as pageSizeOutput. */
  outputName?: string | false;
}

/** Render the subscribed property value and publish edits while the property is unbound. */
export function useControlValue<T>(
  block: Block,
  propName: string,
  externalValue: T,
  options?: UseControlValueOptions
): readonly [T, (nextValue: T) => void, boolean] {
  const isControlled = useIsPropertyBound(block, propName);
  const setValue = useCallback(
    (nextValue: T) => {
      const property = block?.getProperty(propName, nextValue !== undefined);
      // Replacing a child Block would destroy it and remove it from the saved flow.
      if (property && !property.isBound() && !(property.getValue() instanceof Block)) property.setOutput(nextValue);
    },
    [block, propName]
  );

  const outputName = options?.outputName;
  useEffect(() => {
    if (block && outputName && outputName !== propName) block.output(externalValue, outputName);
  }, [block, propName, outputName, externalValue]);

  return [externalValue, setValue, isControlled] as const;
}
