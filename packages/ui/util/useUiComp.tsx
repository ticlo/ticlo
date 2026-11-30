import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import {Block, getBlockOrder} from '@ticlo/core';
import {ComponentContext, getChildren, useBlockProps, useComponentRef} from '@ticlo/react';
import {UiValues} from './UiValues.ts';
import {useUiAddons, wrapWithAddons} from './addons.tsx';

const basePropMap = {
  style: {value: UiValues.optionalObject},
  className: {value: UiValues.optionalString, name: 'class'},
  nativeProps: {value: UiValues.optionalObject, name: 'props'},
  addons: {value: UiValues.any},
};

const childrenConfigMap = {
  '#order': {value: UiValues.any},
  'content': {value: UiValues.any},
};

function attachRef<T>(ref: Ref<T> | undefined, value: T | null): (() => void) | undefined {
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

function useUiChildren(block: Block, enabled: boolean): (ReactNode | Block)[] {
  const {'#order': orderList, content} = useBlockProps(block, enabled ? childrenConfigMap : emptyPropMap);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const source = getBlockOrder(block, orderList);
    if (!source) return;
    const owner = source.owner instanceof Block ? source.owner : block;
    const names = [...new Set(source.order.filter((name) => name !== 'content' || owner !== block))];
    if (!names.length) return;
    let mounted = true;
    let subscribing = true;
    const listener = {
      onChange() {
        if (!subscribing && mounted) setVersion((v) => v + 1);
      },
    };
    const properties = names.map((name) => {
      const property = owner.getProperty(name, true);
      property.listen(listener);
      return property;
    });
    subscribing = false;
    return () => {
      mounted = false;
      for (const property of properties) property.unlisten(listener);
    };
  }, [block, enabled, orderList]);

  return useMemo(() => {
    void version;
    if (!enabled) return emptyChildren;
    return getChildren(block, orderList, content);
  }, [block, enabled, orderList, content, version]);
}

const emptyPropMap: Record<string, never> = {};
const emptyChildren: (ReactNode | Block)[] = [];

export interface UseUiCompOptions<RefType = Element> {
  noChildren?: boolean;
  ref?: Ref<RefType>;
  resolveElement?: (instance: RefType | null) => Element | null;
}

/** Resolves a DOM Element from an Ant Design ref object or raw Element instance. */
export function resolveDefaultElement(instance: unknown): Element | null {
  if (instance instanceof Element) return instance;
  if (instance && typeof instance === 'object') {
    const obj = instance as {
      nativeElement?: unknown;
      input?: unknown;
      resizableTextArea?: {textArea?: unknown};
    };
    if (obj.nativeElement instanceof Element) return obj.nativeElement;
    if (obj.input instanceof Element) return obj.input;
    if (obj.resizableTextArea?.textArea instanceof Element) return obj.resizableTextArea.textArea;
  }
  return null;
}

/**
 * Subscribe only to base UI config, named `#order` slots, and named `addons`,
 * adapt Ant Design component refs to DOM Elements for `ElementMap`, and reverse-wrap addons.
 */
export function useUiComp<RefType = Element>(
  block: Block,
  {noChildren = false, ref: localRef, resolveElement}: UseUiCompOptions<RefType> = {}
) {
  const {elementMap} = useContext(ComponentContext);
  const {style, className, nativeProps, addons: rawAddons} = useBlockProps(block, basePropMap);
  const children = useUiChildren(block, !noChildren);
  const addons = useUiAddons(block, rawAddons);

  const componentRef = useComponentRef(block, elementMap, undefined, undefined);
  const resolveElementRef = useRef(resolveElement);
  resolveElementRef.current = resolveElement;
  const cleanupRef = useRef<(() => void) | undefined>(undefined);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = undefined;
    };
  }, [componentRef, localRef]);

  const ref = useMemo(
    () => (instance: RefType | null) => {
      cleanupRef.current?.();
      cleanupRef.current = undefined;
      if (!instance) return;
      const element = resolveElementRef.current ? resolveElementRef.current(instance) : resolveDefaultElement(instance);
      const cleanupDom = element ? componentRef(element) : undefined;
      const cleanupLocal = attachRef(localRef, instance);
      if (!cleanupDom && !cleanupLocal) return;
      const cleanup = () => {
        cleanupDom?.();
        cleanupLocal?.();
        if (cleanupRef.current === cleanup) {
          cleanupRef.current = undefined;
        }
      };
      cleanupRef.current = cleanup;
      return cleanup;
    },
    [componentRef, localRef]
  );

  const wrap = useCallback((element: ReactElement) => wrapWithAddons(addons, element), [addons]);

  return {
    style,
    className,
    nativeProps,
    children,
    ref,
    wrap,
  };
}
