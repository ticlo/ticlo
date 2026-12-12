import {useCallback, useEffect, useMemo, useSyncExternalStore} from 'react';
import {Block, BlockProperty, type BlockPropertyEvent, type BlockPropertySubscriber, type PropDesc} from '@ticlo/core';
import {UiValues} from './UiValues.ts';

const noop = () => {};

export interface UiOptionalFlag {
  readonly flag: true;
}

/** Marker descriptors for event and readonly output entries in `useUiOptional`. */
export const UiOptional = {
  event: {flag: true} as UiOptionalFlag,
  output: {flag: true} as UiOptionalFlag,
  flag: {flag: true} as UiOptionalFlag,
} as const;

export interface UiOptionalInputEntry<V = any> {
  readonly flag?: false;
  readonly value: {
    convert: (value: unknown, block?: Block, desc?: Partial<PropDesc>) => V;
    desc: Omit<PropDesc, 'name'>;
  };
  readonly name?: string;
  readonly options?: readonly string[] | readonly (string | number)[];
}

export type UiOptionalEntry = UiOptionalFlag | UiOptionalInputEntry;

export type UiOptionalMap = Record<string, UiOptionalEntry>;

export type UiOptionalValues<T extends UiOptionalMap> = {
  readonly [K in keyof T]: T[K] extends UiOptionalFlag
    ? boolean
    : T[K] extends UiOptionalInputEntry<infer V>
      ? V
      : unknown;
};

export interface UiOptionalResult<T extends UiOptionalMap> {
  readonly optional: UiOptionalValues<T>;
  readonly nativeProps: Record<string, unknown> | undefined;
  readonly enabled: ReadonlySet<string>;
}

const emptyOptionalMap: Record<string, never> = {};

function isOptionalFlag(entry: UiOptionalEntry): entry is UiOptionalFlag {
  return 'flag' in entry && entry.flag === true;
}

function readRawOptionalSet(block: Block | undefined): Set<string> {
  const raw = block?.getValue('#optional');
  const set = new Set<string>();
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string') set.add(item);
    }
  }
  return set;
}

function setsEqual(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false;
  for (const item of a) {
    if (!b.has(item)) return false;
  }
  return true;
}

/**
 * Subscribe strictly to declared `#optional` properties (inputs, events, readonly outputs, and `props`).
 * Inactive optional inputs are never read or subscribed, and inactive flags evaluate to `false`.
 */
export function useUiOptional<T extends UiOptionalMap = Record<string, never>>(
  block: Block,
  optionalMap: T = emptyOptionalMap as T
): UiOptionalResult<T> {
  const store = useMemo(() => {
    const entries = Object.entries(optionalMap);

    const buildSnapshot = (): UiOptionalResult<T> => {
      const rawSet = readRawOptionalSet(block);
      const enabled = new Set<string>();
      const optionalValues: Record<string, unknown> = {};

      let nativeProps: Record<string, unknown> | undefined;
      if (rawSet.has('props')) {
        enabled.add('props');
        nativeProps = UiValues.optionalObject.convert(block?.getValue('props'));
      }

      for (const [key, entry] of entries) {
        if (isOptionalFlag(entry)) {
          const isOn = rawSet.has(key);
          optionalValues[key] = isOn;
          if (isOn) enabled.add(key);
        } else {
          const propName = entry.name || key;
          if (rawSet.has(propName)) {
            enabled.add(propName);
            optionalValues[key] = entry.value.convert(block?.getValue(propName), block, entry as Partial<PropDesc>);
          } else {
            optionalValues[key] = undefined;
          }
        }
      }

      return {
        optional: optionalValues as UiOptionalValues<T>,
        nativeProps,
        enabled,
      };
    };

    const snapshotsEqual = (a: UiOptionalResult<T>, b: UiOptionalResult<T>): boolean => {
      if (!Object.is(a.nativeProps, b.nativeProps)) return false;
      if (!setsEqual(a.enabled, b.enabled)) return false;
      const optA = a.optional as Record<string, unknown>;
      const optB = b.optional as Record<string, unknown>;
      for (const [key] of entries) {
        if (!Object.is(optA[key], optB[key])) return false;
      }
      return true;
    };

    let snapshot = buildSnapshot();

    return {
      getSnapshot: () => snapshot,
      subscribe: (onChange: () => void) => {
        if (!block) return noop;
        const activeInputs = new Map<string, BlockProperty>();
        let syncing = false;

        const inputListener = {
          onChange() {
            if (syncing) return;
            const next = buildSnapshot();
            if (snapshotsEqual(snapshot, next)) return;
            snapshot = next;
            onChange();
          },
        };

        const syncInputListeners = (enabled: ReadonlySet<string>) => {
          const desired = new Set<string>();
          if (enabled.has('props')) desired.add('props');
          for (const [key, entry] of entries) {
            if (isOptionalFlag(entry)) continue;
            const propName = entry.name || key;
            if (enabled.has(propName)) desired.add(propName);
          }

          for (const [name, prop] of activeInputs) {
            if (!desired.has(name)) {
              prop.unlisten(inputListener);
              activeInputs.delete(name);
            }
          }

          syncing = true;
          try {
            for (const name of desired) {
              if (!activeInputs.has(name)) {
                const prop = block.getProperty(name, true);
                activeInputs.set(name, prop);
                prop.listen(inputListener);
              }
            }
          } finally {
            syncing = false;
          }
        };

        const optionalListener = {
          onChange() {
            if (syncing) return;
            const next = buildSnapshot();
            syncInputListeners(next.enabled);
            if (snapshotsEqual(snapshot, next)) return;
            snapshot = next;
            onChange();
          },
        };

        snapshot = buildSnapshot();
        syncInputListeners(snapshot.enabled);

        const optionalProp = block.getProperty('#optional', true);
        syncing = true;
        try {
          optionalProp.listen(optionalListener);
        } finally {
          syncing = false;
        }

        return () => {
          optionalProp.unlisten(optionalListener);
          for (const prop of activeInputs.values()) {
            prop.unlisten(inputListener);
          }
          activeInputs.clear();
        };
      },
    };
  }, [block, optionalMap]);

  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}

export interface UseOptionalControlValueOptions {
  readonly enabled: boolean;
  readonly outputName?: string | false;
}

/** Controlled state hook for optional properties: reads, tracks bindings, and writes outputs only when `enabled`. */
export function useOptionalControlValue<T>(
  block: Block,
  propName: string,
  externalValue: T,
  options: UseOptionalControlValueOptions
): readonly [T, (nextValue: T) => void, boolean] {
  const {enabled, outputName} = options;
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      if (!enabled || !block) return noop;
      const prop = block.getProperty(propName, true);
      if (!prop) return noop;
      const subscriber: BlockPropertySubscriber = {
        onPropertyEvent(change: BlockPropertyEvent) {
          if ('bind' in change) onStoreChange();
        },
      };
      prop.subscribe(subscriber);
      return () => prop.unsubscribe(subscriber);
    },
    [block, propName, enabled]
  );

  const isControlled = useSyncExternalStore(subscribe, () =>
    enabled ? Boolean(block?.getProperty(propName, true)?.isBound()) : false
  );

  const setValue = useCallback(
    (nextValue: T) => {
      if (!enabled) return;
      const property = block?.getProperty(propName, nextValue !== undefined);
      if (property && !property.isBound() && !(property.getValue() instanceof Block)) {
        property.setOutput(nextValue);
      }
    },
    [block, propName, enabled]
  );

  useEffect(() => {
    if (enabled && block && outputName && outputName !== propName) {
      block.output(externalValue, outputName);
    }
  }, [enabled, block, propName, outputName, externalValue]);

  return [enabled ? externalValue : (undefined as T), setValue, isControlled] as const;
}
