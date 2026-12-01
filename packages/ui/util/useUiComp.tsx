import {useContext, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode, type Ref} from 'react';
import {Block, getBlockOrder} from '@ticlo/core';
import {
  attachRef,
  ComponentContext,
  createRefController,
  getChildren,
  identityWrap,
  resolveDefaultElement,
  splitWrapperStyle,
  useBlockProps,
  useComponentRef,
  useUiAddonState,
  wrapWithAddons,
} from '@ticlo/react';
import {UiValues} from './UiValues.ts';

export {resolveDefaultElement};

const basePropMap = {
  'style': {value: UiValues.optionalObject},
  'className': {value: UiValues.optionalString, name: 'class'},
  'nativeProps': {value: UiValues.optionalObject, name: 'props'},
  '#addon': {value: UiValues.any},
};

const childrenConfigMap = {
  '#order': {value: UiValues.any},
  'content': {value: UiValues.any},
};

const orderOnlyConfigMap = {
  '#order': {value: UiValues.any},
};

export function useUiChildren(block: Block, enabled: boolean, ignoreContent = false): (ReactNode | Block)[] {
  const {'#order': orderList, content} = useBlockProps(
    block,
    enabled ? (ignoreContent ? (orderOnlyConfigMap as typeof childrenConfigMap) : childrenConfigMap) : emptyPropMap
  );
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const source = getBlockOrder(block, orderList);
    if (!source) return;
    const owner = source.owner instanceof Block ? source.owner : block;
    const names = [
      ...new Set(source.order.filter((name) => name !== 'content' || (owner !== block && !ignoreContent))),
    ];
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
  }, [block, enabled, orderList, ignoreContent]);

  return useMemo(() => {
    void version;
    if (!enabled) return emptyChildren;
    return getChildren(block, orderList, ignoreContent ? undefined : content);
  }, [block, enabled, orderList, content, ignoreContent, version]);
}

const emptyPropMap: Record<string, never> = {};
const emptyChildren: (ReactNode | Block)[] = [];

export interface UseUiCompOptions<RefType = Element> {
  noChildren?: boolean;
  ignoreContent?: boolean;
  ref?: Ref<RefType>;
  resolveElement?: (instance: RefType | null) => Element | null;
}

/**
 * Subscribe only to base UI config, named `#order` slots, and `#addon` blocks,
 * adapt Ant Design component refs to DOM Elements for `ElementMap`, and reverse-wrap UI addons.
 */
export function useUiComp<RefType = Element>(
  block: Block,
  {noChildren = false, ignoreContent = false, ref: localRef, resolveElement}: UseUiCompOptions<RefType> = {}
) {
  const {elementMap} = useContext(ComponentContext);
  const {style, className, nativeProps, '#addon': rawAddons} = useBlockProps(block, basePropMap);
  const children = useUiChildren(block, !noChildren, ignoreContent);
  const {addons, wrapperIndex} = useUiAddonState(block, rawAddons);
  const hasWrapper = wrapperIndex >= 0;

  const splitStyle = useMemo(() => (hasWrapper ? splitWrapperStyle(style) : undefined), [hasWrapper, style]);
  const hostStyle = hasWrapper ? (splitStyle?.inner as Record<string, unknown> | undefined) : style;

  const componentRef = useComponentRef(block, elementMap, undefined, undefined);
  const resolveElementRef = useRef(resolveElement);
  resolveElementRef.current = resolveElement;

  const hostRefController = useMemo(() => {
    if (hasWrapper && !localRef) return undefined;
    return createRefController<RefType>((instance) => {
      let cleanupDom: (() => void) | undefined;
      if (!hasWrapper) {
        const element = resolveElementRef.current
          ? resolveElementRef.current(instance)
          : resolveDefaultElement(instance);
        cleanupDom = element ? componentRef(element) : undefined;
      }
      const cleanupLocal = attachRef(localRef, instance);
      if (!cleanupDom && !cleanupLocal) return undefined;
      return () => {
        cleanupDom?.();
        cleanupLocal?.();
      };
    });
  }, [componentRef, localRef, hasWrapper]);

  const wrapperRefController = useMemo(() => {
    if (!hasWrapper) return undefined;
    return createRefController<unknown>((instance) => {
      const element = resolveDefaultElement(instance);
      return element ? componentRef(element) : undefined;
    });
  }, [componentRef, hasWrapper]);

  useEffect(() => () => hostRefController?.dispose(), [hostRefController]);
  useEffect(() => () => wrapperRefController?.dispose(), [wrapperRefController]);

  const wrap = useMemo(
    () =>
      addons.length === 0
        ? identityWrap
        : (element: ReactElement) =>
            wrapWithAddons(
              addons,
              element,
              wrapperIndex,
              splitStyle?.outer,
              splitStyle?.fill,
              wrapperRefController?.ref
            ),
    [addons, wrapperIndex, splitStyle, wrapperRefController]
  );

  return {
    style: hostStyle,
    className,
    nativeProps,
    children,
    ref: hostRefController?.ref,
    wrap,
  };
}
