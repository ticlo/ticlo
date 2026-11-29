import React, {type ComponentType, type ReactElement, useMemo, useSyncExternalStore} from 'react';
import {Block} from '@ticlo/core';
import {Library} from '@ticlo/core/block/Library.ts';
import {useBlockValue} from '@ticlo/react';

export const addonMetaKey = 'ui:addon';

export type UiAddonComponent = ComponentType<{block: Block; children: ReactElement}>;

function useAddonRenderer(block: Block) {
  const funcId = useBlockValue<string>(block, '#is');
  const store = useMemo(() => {
    const dispatcher = funcId ? Library.getFunctions(funcId, block._flow)?.listen(funcId, null) : undefined;
    return {
      getSnapshot: () => dispatcher?.getValue()?.getMeta(addonMetaKey) as UiAddonComponent | undefined,
      subscribe: (onChange: () => void) => {
        const listener = {onChange};
        dispatcher?.listen(listener);
        return () => dispatcher?.unlisten(listener);
      },
    };
  }, [funcId, block]);
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}

/** Resolve addon Block references from a single Block, or an array of Blocks / child property names. */
export function resolveAddons(block: Block, raw: unknown): Block[] {
  if (raw instanceof Block) return [raw];
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const result: Block[] = [];
  for (const entry of raw) {
    if (entry instanceof Block) {
      if (!result.includes(entry)) result.push(entry);
    } else if (typeof entry === 'string' && entry) {
      const child = block.getValue(entry);
      if (child instanceof Block && !result.includes(child)) result.push(child);
    }
  }
  return result;
}

const emptyAddons: Block[] = [];

/** Subscribe only to named addon child properties on `block` and keep unchanged array snapshots stable. */
export function useUiAddons(block: Block, rawAddons: unknown): readonly Block[] {
  const store = useMemo(() => {
    const names = Array.isArray(rawAddons)
      ? [...new Set(rawAddons.filter((item): item is string => typeof item === 'string' && item.length > 0))]
      : [];
    let snapshot = resolveAddons(block, rawAddons);
    if (snapshot.length === 0) snapshot = emptyAddons;
    return {
      getSnapshot: () => snapshot,
      subscribe: (onChange: () => void) => {
        if (!names.length) return () => {};
        const listener = {
          onChange() {
            const next = resolveAddons(block, rawAddons);
            const normalized = next.length === 0 ? emptyAddons : next;
            if (normalized.length === snapshot.length && normalized.every((item, index) => item === snapshot[index])) {
              return;
            }
            snapshot = normalized;
            onChange();
          },
        };
        const properties = names.map((name) => {
          const property = block.getProperty(name, true);
          property.listen(listener);
          return property;
        });
        return () => {
          for (const property of properties) property.unlisten(listener);
        };
      },
    };
  }, [block, rawAddons]);

  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}

export function UiAddonLayer({block, children}: {block: Block; children: ReactElement}) {
  const Addon = useAddonRenderer(block);
  return Addon ? <Addon block={block}>{children}</Addon> : children;
}

/**
 * Reverse-wrap a rendered host element with attached addons.
 * `addons[0]` wraps `element` directly, and subsequent addons wrap outward in order.
 */
export function wrapWithAddons(addons: readonly Block[], element: ReactElement): ReactElement {
  let current = element;
  for (const addon of addons) {
    current = (
      <UiAddonLayer key={addon._blockId} block={addon}>
        {current}
      </UiAddonLayer>
    );
  }
  return current;
}
