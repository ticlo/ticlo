import React, {
  type ComponentType,
  type CSSProperties,
  type ReactElement,
  type Ref,
  useContext,
  useMemo,
  useSyncExternalStore,
} from 'react';
import {Block} from '@ticlo/core';
import type {PropDispatcher, PropListener} from '@ticlo/core/block/Dispatcher.ts';
import {Library} from '@ticlo/core/block/Library.ts';
import {ComponentRenderContext} from '../ComponentContext.ts';

export const addonMetaKey = 'ui:addon';
export const addonWrapperMetaKey = 'ui:addon-wrapper';

export interface UiAddonProps {
  block: Block;
  children: ReactElement;
  wrapperStyle?: CSSProperties;
  wrapperRef?: Ref<unknown>;
  ref?: Ref<unknown>;
  [key: string]: unknown;
}

export type UiAddonComponent = ComponentType<UiAddonProps>;

export interface UiAddonState {
  readonly addons: readonly Block[];
  readonly wrapperIndex: number;
}

export interface RefController<T> {
  readonly ref: (instance: T | null) => (() => void) | undefined;
  readonly dispose: () => void;
}

export interface SplitWrapperStyleResult {
  outer?: CSSProperties;
  inner?: CSSProperties;
  fill?: CSSProperties;
}

interface AddonMetaSnapshot {
  readonly Component?: UiAddonComponent;
  readonly isWrapper: boolean;
}

const emptyAddons: readonly Block[] = [];
const emptyAddonState: UiAddonState = {addons: emptyAddons, wrapperIndex: -1};
const emptyAddonMeta: AddonMetaSnapshot = {isWrapper: false};
const noop = () => {};
const emptyAddonStore = {
  getSnapshot: () => emptyAddonState,
  subscribe: () => noop,
};

export const identityWrap = (element: ReactElement) => element;

const OUTER_LAYOUT_KEYS = new Set([
  'position',
  'top',
  'right',
  'bottom',
  'left',
  'inset',
  'insetBlock',
  'insetBlockStart',
  'insetBlockEnd',
  'insetInline',
  'insetInlineStart',
  'insetInlineEnd',
  'zIndex',
  'transform',
  'transformOrigin',
  'translate',
  'rotate',
  'scale',
  'opacity',
  'visibility',
  'margin',
  'marginTop',
  'marginRight',
  'marginBottom',
  'marginLeft',
  'marginBlock',
  'marginBlockStart',
  'marginBlockEnd',
  'marginInline',
  'marginInlineStart',
  'marginInlineEnd',
  'float',
  'clear',
  'flex',
  'flexGrow',
  'flexShrink',
  'flexBasis',
  'alignSelf',
  'justifySelf',
  'placeSelf',
  'order',
  'gridArea',
  'gridColumn',
  'gridColumnStart',
  'gridColumnEnd',
  'gridRow',
  'gridRowStart',
  'gridRowEnd',
  'width',
  'minWidth',
  'maxWidth',
  'height',
  'minHeight',
  'maxHeight',
]);

const nodeTypeGetter =
  typeof Node !== 'undefined' ? Object.getOwnPropertyDescriptor(Node.prototype, 'nodeType')?.get : undefined;

function isNativeElement(value: unknown): value is Element {
  if (!(value instanceof Element)) return false;
  if (!nodeTypeGetter) return true;
  try {
    nodeTypeGetter.call(value);
    return true;
  } catch {
    return false;
  }
}

/** Resolve a real DOM Element from a component ref handle, Proxy handle, or raw Element instance. */
export function resolveDefaultElement(instance: unknown): Element | null {
  if (isNativeElement(instance)) return instance;
  if (instance && typeof instance === 'object') {
    const obj = instance as {
      nativeElement?: unknown;
      input?: unknown;
      resizableTextArea?: {textArea?: unknown};
    };
    if (isNativeElement(obj.nativeElement)) return obj.nativeElement;
    if (isNativeElement(obj.input)) return obj.input;
    if (isNativeElement(obj.resizableTextArea?.textArea)) return obj.resizableTextArea.textArea;
  }
  return null;
}

/** Split layout/positioning styles for an outer DOM wrapper from inner host box styles. */
export function splitWrapperStyle(style: Record<string, unknown> | undefined): SplitWrapperStyleResult | undefined {
  if (!style) return undefined;
  let outer: Record<string, unknown> | undefined;
  let inner: Record<string, unknown> | undefined;
  for (const key in style) {
    if (!Object.hasOwn(style, key)) continue;
    const value = style[key];
    if (value === undefined) continue;
    if (OUTER_LAYOUT_KEYS.has(key) || (key === 'display' && value === 'none')) {
      (outer ??= {})[key] = value;
    } else {
      (inner ??= {})[key] = value;
    }
  }
  if (!outer) {
    return {inner: style as CSSProperties};
  }
  let fill: CSSProperties | undefined;
  if (
    outer.width !== undefined ||
    outer.minWidth !== undefined ||
    outer.flex !== undefined ||
    outer.flexGrow !== undefined ||
    outer.flexBasis !== undefined ||
    outer.gridArea !== undefined ||
    outer.gridColumn !== undefined ||
    outer.alignSelf === 'stretch' ||
    outer.justifySelf === 'stretch' ||
    outer.placeSelf === 'stretch'
  ) {
    (fill ??= {}).width = '100%';
  } else if (outer.maxWidth !== undefined) {
    (fill ??= {}).maxWidth = '100%';
  }
  if (
    outer.height !== undefined ||
    outer.minHeight !== undefined ||
    outer.gridArea !== undefined ||
    outer.gridRow !== undefined ||
    outer.alignSelf === 'stretch' ||
    outer.placeSelf === 'stretch'
  ) {
    (fill ??= {}).height = '100%';
  } else if (outer.maxHeight !== undefined) {
    (fill ??= {}).maxHeight = '100%';
  }
  if (fill) {
    inner = inner ? {...(fill as Record<string, unknown>), ...inner} : (fill as Record<string, unknown>);
  }
  return {
    outer: outer as CSSProperties,
    inner: inner as CSSProperties | undefined,
    fill,
  };
}

/** Create a disposable React callback ref controller with deterministic cleanup across re-attachments. */
export function createRefController<T>(attach: (instance: T) => (() => void) | undefined): RefController<T> {
  let activeCleanup: (() => void) | undefined;
  const dispose = () => {
    activeCleanup?.();
    activeCleanup = undefined;
  };
  return {
    dispose,
    ref: (instance: T | null) => {
      dispose();
      if (!instance) return;
      const cleanup = attach(instance);
      if (!cleanup) return;
      activeCleanup = cleanup;
      return () => {
        if (activeCleanup === cleanup) {
          dispose();
        }
      };
    },
  };
}

function getAddonFactoryDispatcher(addon: Block) {
  const funcId = addon.getValue('#is');
  return typeof funcId === 'string' && funcId
    ? Library.getFunctions(funcId, addon._flow)?.listen(funcId, null)
    : undefined;
}

function hasOwnKeys(obj: Record<string, unknown>): boolean {
  for (const key in obj) {
    if (Object.hasOwn(obj, key)) return true;
  }
  return false;
}

function isPlainStyleObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function composeCallbacks<Args extends unknown[]>(
  ...handlers: Array<((...args: Args) => void) | unknown>
): ((...args: Args) => void) | undefined {
  const fns = handlers.filter((fn): fn is (...args: Args) => void => typeof fn === 'function');
  if (!fns.length) return undefined;
  if (fns.length === 1) return fns[0];
  return (...args: Args) => {
    for (const fn of fns) fn(...args);
  };
}

/** Merge forwarded addon props (handlers, className, style, etc.) onto a child ReactElement without clobbering existing handlers. */
export function cloneWithAddonProps(element: ReactElement, extra: Record<string, unknown>): ReactElement {
  if (!hasOwnKeys(extra)) return element;
  const origProps = (element.props ?? {}) as Record<string, unknown>;
  const patched: Record<string, unknown> = {};
  let hasPatch = false;
  for (const key in extra) {
    if (!Object.hasOwn(extra, key)) continue;
    const val = extra[key];
    if (val === undefined) continue;
    hasPatch = true;
    const orig = origProps[key];
    if (key === 'ref') {
      patched[key] = orig ? mergeAddonRefs(orig as Ref<unknown> | undefined, val as Ref<unknown> | undefined) : val;
    } else if (typeof val === 'function' && typeof orig === 'function') {
      patched[key] = composeCallbacks(orig, val);
    } else if (key === 'className' && typeof orig === 'string' && typeof val === 'string') {
      patched[key] = orig && val ? `${orig} ${val}` : orig || val;
    } else if (key === 'style' && isPlainStyleObject(orig) && isPlainStyleObject(val)) {
      patched[key] = {...orig, ...val};
    } else {
      patched[key] = val;
    }
  }
  return hasPatch ? React.cloneElement(element, patched) : element;
}

/** Attach a function or object React ref and return its cleanup callback, if any. */
export function attachRef<T>(ref: Ref<T> | undefined, value: T | null): (() => void) | undefined {
  if (typeof ref === 'function') {
    const cleanup = ref(value);
    return typeof cleanup === 'function' ? cleanup : () => ref(null);
  }
  if (ref) {
    ref.current = value;
    return () => {
      if (ref.current === value) ref.current = null;
    };
  }
}

/** Combine two React refs into a single callback ref with deterministic cleanup. */
export function mergeAddonRefs<T>(a?: Ref<T>, b?: Ref<T>): Ref<T> | undefined {
  if (!a) return b;
  if (!b) return a;
  let cleanupA: (() => void) | undefined;
  let cleanupB: (() => void) | undefined;
  return (instance: T | null) => {
    cleanupA?.();
    cleanupA = undefined;
    cleanupB?.();
    cleanupB = undefined;
    if (!instance) return;
    cleanupA = attachRef(a, instance);
    cleanupB = attachRef(b, instance);
    if (!cleanupA && !cleanupB) return;
    return () => {
      cleanupA?.();
      cleanupA = undefined;
      cleanupB?.();
      cleanupB = undefined;
    };
  };
}

function useAddonMeta(block: Block): AddonMetaSnapshot {
  const store = useMemo(() => {
    const isProp = block.getProperty('#is', true);
    let snapshot = emptyAddonMeta;

    const readMeta = (): AddonMetaSnapshot => {
      const factory = getAddonFactoryDispatcher(block)?.getValue();
      const Component = factory?.getMeta(addonMetaKey) as UiAddonComponent | undefined;
      const isWrapper = Boolean(factory?.getMeta(addonWrapperMetaKey));
      if (snapshot.Component === Component && snapshot.isWrapper === isWrapper) {
        return snapshot;
      }
      snapshot = Component || isWrapper ? {Component, isWrapper} : emptyAddonMeta;
      return snapshot;
    };

    readMeta();

    return {
      getSnapshot: () => snapshot,
      subscribe: (onChange: () => void) => {
        let subscribing = true;
        let currentDispatcher: ReturnType<typeof getAddonFactoryDispatcher>;
        const factoryListener: PropListener<unknown> = {
          onChange() {
            const prev = snapshot;
            if (!subscribing && readMeta() !== prev) {
              onChange();
            }
          },
        };
        const bindFactoryDispatcher = () => {
          const nextDispatcher = getAddonFactoryDispatcher(block);
          if (nextDispatcher === currentDispatcher) return;
          currentDispatcher?.unlisten(factoryListener);
          currentDispatcher = nextDispatcher;
          currentDispatcher?.listen(factoryListener);
        };
        const isListener: PropListener<unknown> = {
          onChange() {
            const wasSubscribing = subscribing;
            subscribing = true;
            bindFactoryDispatcher();
            subscribing = wasSubscribing;
            const prev = snapshot;
            if (!subscribing && readMeta() !== prev) {
              onChange();
            }
          },
        };

        isProp.listen(isListener);
        bindFactoryDispatcher();
        readMeta();
        subscribing = false;

        return () => {
          isProp.unlisten(isListener);
          currentDispatcher?.unlisten(factoryListener);
          currentDispatcher = undefined;
        };
      },
    };
  }, [block]);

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

/** Combine inner (own) and outer (delegated host) UI addon states while keeping zero-allocation fast paths. */
export function mergeUiAddonStates(inner: UiAddonState, outer?: UiAddonState): UiAddonState {
  if (!outer || outer.addons.length === 0) return inner;
  if (inner.addons.length === 0) return outer;

  let hasDuplicate = false;
  for (const addon of outer.addons) {
    if (inner.addons.includes(addon)) {
      hasDuplicate = true;
      break;
    }
  }
  if (!hasDuplicate) {
    return {
      addons: [...inner.addons, ...outer.addons],
      wrapperIndex: outer.wrapperIndex >= 0 ? inner.addons.length + outer.wrapperIndex : inner.wrapperIndex,
    };
  }

  const merged = [...inner.addons];
  for (const addon of outer.addons) {
    if (!merged.includes(addon)) merged.push(addon);
  }
  let wrapperIndex = -1;
  for (let i = 0; i < merged.length; i++) {
    if (getAddonFactoryDispatcher(merged[i])?.getValue()?.getMeta(addonWrapperMetaKey)) {
      wrapperIndex = i;
    }
  }
  return {addons: merged, wrapperIndex};
}

/**
 * Subscribe to resolved addon blocks and filter to addons that provide UI renderer metadata.
 * Returns a shared static store when `rawAddons` is empty to keep the no-addon hot path allocation-free.
 */
export function useUiAddonState(
  block: Block | null | undefined,
  rawAddons: unknown,
  inheritDelegated = true
): UiAddonState {
  const renderContext = useContext(ComponentRenderContext);
  const store = useMemo(() => {
    const hasBlock = rawAddons instanceof Block;
    if (!block || (!hasBlock && (!Array.isArray(rawAddons) || rawAddons.length === 0))) {
      return emptyAddonStore;
    }

    const names = hasBlock
      ? []
      : [...new Set(rawAddons.filter((item): item is string => typeof item === 'string' && item.length > 0))];

    let resolvedBlocks: Block[] = [];

    const computeState = (prev?: UiAddonState): UiAddonState => {
      resolvedBlocks = resolveAddons(block, rawAddons);
      if (resolvedBlocks.length === 0) return emptyAddonState;
      let uiAddons: Block[] | undefined;
      let wrapperIndex = -1;
      for (const addon of resolvedBlocks) {
        const factory = getAddonFactoryDispatcher(addon)?.getValue();
        if (!factory?.getMeta(addonMetaKey)) continue;
        const idx = (uiAddons ??= []).length;
        uiAddons.push(addon);
        if (factory.getMeta(addonWrapperMetaKey)) {
          wrapperIndex = idx;
        }
      }
      if (!uiAddons) return emptyAddonState;
      if (
        prev &&
        prev.wrapperIndex === wrapperIndex &&
        prev.addons.length === uiAddons.length &&
        uiAddons.every((item, index) => item === prev.addons[index])
      ) {
        return prev;
      }
      return {addons: uiAddons, wrapperIndex};
    };

    let snapshot = computeState();

    return {
      getSnapshot: () => snapshot,
      subscribe: (onChange: () => void) => {
        let subscribing = true;
        const listenedTargets = new Set<PropDispatcher<unknown>>();

        const onAddonChange: PropListener<unknown> = {
          onChange() {
            if (subscribing) return;
            const prev = snapshot;
            snapshot = computeState(prev);
            const wasSubscribing = subscribing;
            subscribing = true;
            syncMetaListeners();
            subscribing = wasSubscribing;
            if (snapshot !== prev) onChange();
          },
        };

        function clearMetaListeners() {
          for (const target of listenedTargets) {
            target.unlisten(onAddonChange);
          }
          listenedTargets.clear();
        }

        function syncMetaListeners() {
          const desired = new Set<PropDispatcher<unknown>>();
          for (const addon of resolvedBlocks) {
            desired.add(addon.getProperty('#is', true) as unknown as PropDispatcher<unknown>);
            const dispatcher = getAddonFactoryDispatcher(addon) as PropDispatcher<unknown> | undefined;
            if (dispatcher) desired.add(dispatcher);
          }
          for (const target of listenedTargets) {
            if (!desired.has(target)) {
              target.unlisten(onAddonChange);
              listenedTargets.delete(target);
            }
          }
          for (const target of desired) {
            if (!listenedTargets.has(target)) {
              target.listen(onAddonChange);
              listenedTargets.add(target);
            }
          }
        }

        const slotProperties = names.map((name) => {
          const property = block.getProperty(name, true);
          property.listen(onAddonChange);
          return property;
        });

        snapshot = computeState(snapshot);
        syncMetaListeners();
        subscribing = false;

        return () => {
          for (const property of slotProperties) property.unlisten(onAddonChange);
          clearMetaListeners();
        };
      },
    };
  }, [block, rawAddons]);

  const ownState = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const delegated = inheritDelegated && block && block === renderContext?.main ? renderContext.addons : undefined;
  return useMemo(() => mergeUiAddonStates(ownState, delegated), [ownState, delegated]);
}

/** Subscribe only to UI addon blocks attached to `block` and keep unchanged array snapshots stable. */
export function useUiAddons(block: Block, rawAddons: unknown): readonly Block[] {
  return useUiAddonState(block, rawAddons).addons;
}

export function UiAddonLayer({block, children, wrapperStyle, wrapperRef, ...rest}: UiAddonProps) {
  const {Component: Addon, isWrapper} = useAddonMeta(block);
  if (!Addon) {
    return cloneWithAddonProps(children, rest);
  }
  if (isWrapper) {
    return (
      <Addon block={block} wrapperStyle={wrapperStyle} wrapperRef={wrapperRef} {...rest}>
        {children}
      </Addon>
    );
  }
  return (
    <Addon block={block} {...rest}>
      {children}
    </Addon>
  );
}

/**
 * Reverse-wrap a rendered host element with attached addons.
 * `addons[0]` wraps `element` directly, and subsequent addons wrap outward in order.
 */
export function wrapWithAddons(
  addons: readonly Block[],
  element: ReactElement,
  wrapperIndex = -1,
  outerStyle?: CSSProperties,
  fillStyle?: CSSProperties,
  outerRef?: Ref<unknown>
): ReactElement {
  let current = element;
  for (let i = 0; i < addons.length; i++) {
    const addon = addons[i];
    if (i === wrapperIndex) {
      current = (
        <UiAddonLayer key={addon._blockId} block={addon} wrapperStyle={outerStyle} wrapperRef={outerRef}>
          {current}
        </UiAddonLayer>
      );
    } else if (wrapperIndex >= 0 && i < wrapperIndex && fillStyle) {
      current = (
        <UiAddonLayer key={addon._blockId} block={addon} wrapperStyle={fillStyle}>
          {current}
        </UiAddonLayer>
      );
    } else {
      current = (
        <UiAddonLayer key={addon._blockId} block={addon}>
          {current}
        </UiAddonLayer>
      );
    }
  }
  return current;
}
