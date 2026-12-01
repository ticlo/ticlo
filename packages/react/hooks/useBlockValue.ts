import {useMemo, useSyncExternalStore} from 'react';
import {Block} from '@ticlo/core';

const noop = () => {};
const emptyStore = {
  getSnapshot: (): undefined => undefined,
  subscribe: () => noop,
};

export function useBlockValue<T = unknown>(block: Block, name: string): T;
export function useBlockValue<T = unknown>(block: Block | null | undefined, name: string): T | undefined;
export function useBlockValue<T = unknown>(block: Block | null | undefined, name: string): T | undefined {
  const store = useMemo(
    () =>
      block
        ? {
            getSnapshot: () => (!block._destroyed ? (block.getValue(name) as T) : undefined),
            subscribe: (onChange: () => void) => {
              if (block._destroyed) return noop;
              const property = block.getProperty(name, true);
              const listener = {onChange};
              property.listen(listener);
              return () => property.unlisten(listener);
            },
          }
        : emptyStore,
    [block, name]
  );
  return useSyncExternalStore(store.subscribe, store.getSnapshot) as T | undefined;
}
