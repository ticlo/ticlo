import {
  type CSSProperties,
  isValidElement,
  type ReactElement,
  ReactNode,
  SyntheticEvent,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Ref,
} from 'react';
import {Block, BlockOrder, BlockProperty, Event, getBlockOrder} from '@ticlo/core';
import {PropMap} from '../comp/PropType.ts';
import {Values} from '../comp/Values.ts';
import {ComponentContext} from '../ComponentContext.ts';
import {useBlockConfigs} from './useBlockConfigs.ts';
import {useComponentRef} from './useComponentRef.ts';
import {
  attachRef,
  createRefController,
  identityWrap,
  resolveDefaultElement,
  splitWrapperStyle,
  useUiAddonState,
  wrapWithAddons,
} from '../util/addons.tsx';
import {useMemoUpdate, useValueRef} from '../util/react-tools.ts';

const configsMap: PropMap = {
  '#order': {value: Values.any, pinned: true},
  '#addon': {value: Values.any, pinned: true},
  '#optional': {value: Values.arrayOptional, pinned: true},
};
const noChildrenConfigsMap: PropMap = {
  '#addon': {value: Values.any, pinned: true},
  '#optional': {value: Values.arrayOptional, pinned: true},
};

function isReactChild(child: unknown): child is ReactNode | Block {
  return child instanceof Block || isValidElement(child) || typeof child === 'string' || typeof child === 'number';
}

export function getChildren(block: Block, order?: unknown, content?: unknown): (ReactNode | Block)[] {
  const result: (ReactNode | Block)[] = [];
  const source = getBlockOrder(block, order);
  const appendContent = (value: unknown) => {
    result.push(...(Array.isArray(value) ? value : [value]).filter(isReactChild));
  };

  // inline children
  if (source) {
    for (const name of source.order) {
      const child = source.getValue(name);
      if (name === 'content') {
        appendContent(source.owner === block ? content : child);
      } else if (child instanceof Block) {
        result.push(child);
      }
    }
  }
  // Only an order owned by this Block can consume its content slot.
  if (source?.owner !== block || !source.order.includes('content')) appendContent(content);

  return result;
}

const eventFields = [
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

export interface FormChangeData {
  value: string | string[];
  checked?: boolean;
}

class ReactEvent extends Event<SyntheticEvent> {
  constructor(
    event: SyntheticEvent,
    private readonly formChange?: FormChangeData
  ) {
    super(event.type || 'react', formChange ? Object.assign(event, formChange) : event);
  }

  toArrow() {
    const data: Record<string, string | string[] | number | boolean> = {...this.formChange};
    for (const key of eventFields) {
      const value: unknown = Reflect.get(this.data, key);
      if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') data[key] = value;
    }
    return {type: this.type, data};
  }
}

function useOptionalHandlers(
  block: Block,
  optionalList: string[],
  optionalHandler: ((block: Block, name: string) => unknown) | undefined,
  designMode: boolean
) {
  // cache handlers
  const cache = useRef<Record<string, Function>>({});
  return useMemoUpdate(() => {
    const result: Record<string, unknown> = {};
    if (Array.isArray(optionalList) && optionalList.length) {
      for (const name of optionalList) {
        if (cache.current[name]) {
          result[name] = cache.current[name];
          continue;
        }

        if (optionalHandler) {
          const handlerResult = optionalHandler(block, name);
          if (handlerResult !== undefined) {
            if (typeof handlerResult === 'function') {
              cache.current[name] = handlerResult;
              result[name] = cache.current[name];
            } else {
              result[name] = handlerResult;
            }
            continue;
          }
        }

        const isEvent = name.startsWith('on');
        if (isEvent) {
          // build event handlers
          cache.current[name] = (event: SyntheticEvent, formChange?: FormChangeData) => {
            block.updateValue(name, new ReactEvent(event, formChange));
          };
          result[name] = cache.current[name];
        } else if (name === 'ref') {
          cache.current[name] = (value: unknown) => {
            block.updateValue(name, value);
          };
          result[name] = cache.current[name];
        } else {
          result[name] = block.getValue(name);
        }
      }
      return result;
    }
    return undefined;
  }, [block, optionalList, optionalHandler, optionalList?.length ? designMode : null]);
}

export function useTicloComp(
  block: Block,
  {
    optionalHandler,
    noChildren,
    ref,
  }: {
    optionalHandler?: (block: Block, name: string) => unknown;
    noChildren?: boolean;
    ref?: Ref<Element>;
  } = {}
) {
  const componentContext = useContext(ComponentContext);
  const {designMode, elementMap} = componentContext;
  // put the noChildren option in a ref so it can never change
  const needChildren = useRef(noChildren !== true).current;
  const [style, setStyle] = useState(() => block.getValue('style'));
  const [className, setClassName] = useState(() => block.getValue('class') as string);
  const {
    '#order': orderList,
    '#addon': rawAddons,
    '#optional': optionalList,
  } = useBlockConfigs(block, noChildren ? noChildrenConfigsMap : configsMap);

  const {addons, wrapperIndex} = useUiAddonState(block, rawAddons);
  const hasWrapper = wrapperIndex >= 0;

  const splitStyle = useMemo(
    () => (hasWrapper ? splitWrapperStyle(style as Record<string, unknown> | undefined) : undefined),
    [hasWrapper, style]
  );
  const hostStyle = (hasWrapper ? splitStyle?.inner : style) as CSSProperties | undefined;

  // resolve content from override children or ordered children
  const [content, setContent] = useState(needChildren ? block.getValue('content') : undefined);

  const orderRef = useValueRef(orderList);
  const [resolvedChildren, updateResolvedChildren] = useMemoUpdate(
    () => (needChildren ? getChildren(block, orderList, content) : []),
    [block, orderList, content]
  );

  // resolve optional properties
  const optionalRef = useValueRef(optionalList);
  const [optionalHandlers, updateOptionalHandlers] = useOptionalHandlers(
    block,
    optionalList,
    optionalHandler,
    designMode
  );
  const handlerRef = optionalHandlers?.ref as Ref<Element> | undefined;
  const componentRef = useComponentRef(block, elementMap, ref, handlerRef);
  const domMapRef = useComponentRef(block, elementMap, undefined, undefined);

  const hostRef = useMemo(() => {
    if (!hasWrapper) return componentRef;
    if (!ref && !handlerRef) return undefined;
    const targets = [...new Set([ref, handlerRef])];
    return (element: Element | null) => {
      const cleanups = targets.map((target) => attachRef(target, element));
      return () => {
        for (const cleanup of cleanups) cleanup?.();
      };
    };
  }, [componentRef, hasWrapper, ref, handlerRef]);

  const wrapperRefController = useMemo(() => {
    if (!hasWrapper) return undefined;
    return createRefController<unknown>((instance) => {
      const element = resolveDefaultElement(instance);
      return element ? domMapRef(element) : undefined;
    });
  }, [domMapRef, hasWrapper]);

  useEffect(() => () => wrapperRefController?.dispose(), [wrapperRefController]);

  const handlers = useMemo<Record<string, unknown>>(
    () => ({...optionalHandlers, ref: hostRef}),
    [optionalHandlers, hostRef]
  );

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

  const onPropertyChange = useCallback(
    (property: BlockProperty, saved?: boolean) => {
      switch (property._name) {
        case 'content':
          if (needChildren) {
            setContent(property.getValue());
          }
          break;
        case 'style':
          setStyle(property.getValue());
          break;
        case 'class':
          setClassName(property.getValue());
          break;
      }
      const order = getBlockOrder(block, orderRef.current);
      if (needChildren && order?.owner === block && order.order.includes(property._name)) {
        updateResolvedChildren();
      } else if (Array.isArray(optionalRef.current) && optionalRef.current.includes(property._name)) {
        updateOptionalHandlers();
      }
    },
    [block, needChildren, orderRef, optionalRef, updateResolvedChildren, updateOptionalHandlers]
  );

  useEffect(() => {
    const listener = {onChildChange: onPropertyChange};
    block.watch(listener);
    setStyle(block.getValue('style'));
    setClassName(block.getValue('class') as string);
    if (needChildren) {
      setContent(block.getValue('content'));
    }
    return () => {
      block.unwatch(listener);
    };
  }, [block, needChildren, onPropertyChange]);

  useEffect(() => {
    if (!(orderList instanceof BlockOrder) || !(orderList.owner instanceof Block) || orderList.owner === block) return;
    const owner = orderList.owner;
    const listener = {
      onChildChange(property: BlockProperty) {
        if (orderList.order.includes(property._name)) updateResolvedChildren();
      },
    };
    owner.watch(listener);
    return () => owner.unwatch(listener);
  }, [block, orderList, updateResolvedChildren]);

  return {
    className,
    style: hostStyle,
    children: resolvedChildren,
    optionalHandlers: handlers,
    wrap,
  };
}
