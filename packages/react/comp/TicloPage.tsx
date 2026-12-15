import React, {
  cloneElement,
  isValidElement,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import {Block, Flow} from '@ticlo/core';
import {
  ComponentContext,
  ComponentRenderContext,
  defaultComponentContext,
  type ComponentContextValue,
} from '../ComponentContext.ts';
import {useBlockValue} from '../hooks/useBlockValue.ts';
import {useUiAddons, wrapWithAddons} from '../util/addons.tsx';
import {ElementMap} from '../util/ElementMap.ts';
import {registerFlowElementMap} from '../util/FlowElementMap.ts';
import {TicloComp, type BaseProps} from './Component.tsx';

export interface TicloPageProps extends BaseProps {
  context?: ComponentContextValue<Block | string>;
  fallback?: ReactNode;
}

/** Render a flow's #main or a component's #return, retaining its root DOM ownership. */
function TicloPageView<T extends TicloPageProps = TicloPageProps>({block, context, fallback = null, ...others}: T) {
  const main = useBlockValue(block, block instanceof Flow ? '#main' : '#return');
  const addonHost = block instanceof Flow ? undefined : block;
  const rawAddons = useBlockValue(addonHost, '#addon');
  const addons = useUiAddons(addonHost, rawAddons, !context);
  const parentContext = useContext(ComponentContext);
  const parent = useContext(ComponentRenderContext);
  const flow = context ? block._flow : (parent?.flow ?? block._flow);
  const rootContext = context ?? parent?.context ?? parentContext;
  const [fallbackElementMap] = useState(() => new ElementMap());
  const isRuntimeFlowRoot = block instanceof Flow && !rootContext.designMode;
  const runtimeElementMap = isRuntimeFlowRoot ? (rootContext.elementMap ?? fallbackElementMap) : undefined;
  const effectiveRootContext = useMemo(
    () =>
      isRuntimeFlowRoot && runtimeElementMap && runtimeElementMap !== rootContext.elementMap
        ? {...rootContext, elementMap: runtimeElementMap}
        : rootContext,
    [isRuntimeFlowRoot, runtimeElementMap, rootContext]
  );

  useLayoutEffect(() => {
    if (isRuntimeFlowRoot && runtimeElementMap) {
      return registerFlowElementMap(block, runtimeElementMap);
    }
    return undefined;
  }, [block, isRuntimeFlowRoot, runtimeElementMap]);

  const rawHidden = Boolean(useBlockValue(effectiveRootContext.designMode ? addonHost : undefined, '@d-hide'));
  const hidden = Boolean(effectiveRootContext.designMode && (rawHidden || (block === parent?.main && parent?.hidden)));
  const owner =
    context || block instanceof Flow
      ? undefined
      : block === parent?.main && parent.owner
        ? parent.owner
        : block._flow === flow
          ? block
          : undefined;
  const delegatedAddons = addons.length ? addons : undefined;
  const value = useMemo(
    () => ({
      flow,
      context: effectiveRootContext,
      main: main instanceof Block ? main : undefined,
      owner,
      addons: delegatedAddons,
      hidden,
    }),
    [flow, effectiveRootContext, main, owner, delegatedAddons, hidden]
  );

  let page = fallback;
  if (main instanceof Block) {
    page = <TicloComp {...others} block={main} key={main._blockId} />;
  } else if (isValidElement(main)) {
    const element = hidden
      ? cloneElement(main as React.ReactElement<{style?: CSSProperties}>, {
          style: {...(main.props as {style?: CSSProperties})?.style, visibility: 'hidden'},
        })
      : main;
    page = addons.length ? wrapWithAddons(addons, element) : element;
  }
  const providedContext = context
    ? effectiveRootContext
    : isRuntimeFlowRoot
      ? effectiveRootContext
      : defaultComponentContext;
  return (
    <ComponentRenderContext.Provider value={value}>
      <ComponentContext.Provider value={providedContext}>{page}</ComponentContext.Provider>
    </ComponentRenderContext.Provider>
  );
}

export const TicloPage = React.memo(TicloPageView) as typeof TicloPageView;
