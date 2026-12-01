import React, {
  isValidElement,
  useContext,
  useEffect,
  useMemo,
  type CSSProperties,
  type ReactElement,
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
import type {ElementMap} from '../util/ElementMap.ts';
import {
  createRefController,
  resolveDefaultElement,
  splitWrapperStyle,
  useUiAddonState,
  wrapWithAddons,
  type UiAddonState,
} from '../util/addons.tsx';
import {TicloComp, type BaseProps} from './Component.tsx';

export interface TicloPageProps extends BaseProps {
  context?: ComponentContextValue<Block | string>;
  fallback?: ReactNode;
}

function WrappedElementPage({
  element,
  addonState,
  owner,
  elementMap,
}: {
  element: ReactElement;
  addonState: UiAddonState;
  owner: Block | undefined;
  elementMap: ElementMap | undefined;
}) {
  const {addons, wrapperIndex} = addonState;
  const hasWrapper = wrapperIndex >= 0;
  const rawStyle = (element.props as {style?: Record<string, unknown>} | null)?.style;
  const splitStyle = useMemo(() => (hasWrapper ? splitWrapperStyle(rawStyle) : undefined), [hasWrapper, rawStyle]);

  const wrapperRefController = useMemo(() => {
    if (!hasWrapper || !owner || !elementMap) return undefined;
    return createRefController<unknown>((instance) => {
      const dom = resolveDefaultElement(instance);
      return dom ? elementMap.connect(owner, dom) : undefined;
    });
  }, [hasWrapper, owner, elementMap]);

  useEffect(() => () => wrapperRefController?.dispose(), [wrapperRefController]);

  const hostElement =
    hasWrapper && splitStyle?.outer
      ? React.cloneElement(element as ReactElement<{style?: CSSProperties}>, {style: splitStyle.inner})
      : element;

  return wrapWithAddons(
    addons,
    hostElement,
    wrapperIndex,
    splitStyle?.outer,
    splitStyle?.fill,
    wrapperRefController?.ref
  );
}

/** Render a flow's #main or a component's #return, retaining its root DOM ownership. */
function TicloPageView<T extends TicloPageProps = TicloPageProps>({block, context, fallback = null, ...others}: T) {
  const main = useBlockValue(block, block instanceof Flow ? '#main' : '#return');
  const addonHost = block instanceof Flow ? undefined : block;
  const rawAddons = useBlockValue(addonHost, '#addon');
  const addonState = useUiAddonState(addonHost, rawAddons, !context);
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
  const delegatedAddons = addonState.addons.length ? addonState : undefined;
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
    page = addonState.addons.length ? (
      <WrappedElementPage element={main} addonState={addonState} owner={owner} elementMap={rootContext.elementMap} />
    ) : (
      main
    );
  }
  return (
    <ComponentRenderContext.Provider value={value}>
      <ComponentContext.Provider value={context ?? defaultComponentContext}>{page}</ComponentContext.Provider>
    </ComponentRenderContext.Provider>
  );
}

export const TicloPage = React.memo(TicloPageView) as typeof TicloPageView;
