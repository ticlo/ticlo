import React, {isValidElement, useContext, useMemo, type ReactNode} from 'react';
import {Block, Flow} from '@ticlo/core';
import {
  ComponentContext,
  ComponentRenderContext,
  defaultComponentContext,
  type ComponentContextValue,
} from '../ComponentContext.ts';
import {useBlockValue} from '../hooks/useBlockValue.ts';
import {useUiAddons, wrapWithAddons} from '../util/addons.tsx';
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
  const owner = context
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
      context: rootContext,
      main: main instanceof Block ? main : undefined,
      owner,
      addons: delegatedAddons,
    }),
    [flow, rootContext, main, owner, delegatedAddons]
  );

  let page = fallback;
  if (main instanceof Block) {
    page = <TicloComp {...others} block={main} key={main._blockId} />;
  } else if (isValidElement(main)) {
    page = addons.length ? wrapWithAddons(addons, main) : main;
  }
  return (
    <ComponentRenderContext.Provider value={value}>
      <ComponentContext.Provider value={context ?? defaultComponentContext}>{page}</ComponentContext.Provider>
    </ComponentRenderContext.Provider>
  );
}

export const TicloPage = React.memo(TicloPageView) as typeof TicloPageView;
