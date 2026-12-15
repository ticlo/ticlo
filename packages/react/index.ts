export {useBlockProps} from './hooks/useBlockProps.tsx';
export {useControlValue, useIsPropertyBound, type UseControlValueOptions} from './hooks/useControlValue.ts';
export {useBlockValue} from './hooks/useBlockValue.ts';
export {useValue} from './hooks/useValue.ts';
export {ComponentContext} from './ComponentContext.ts';
export type {ComponentContextValue} from './ComponentContext.ts';
export {ElementMap} from './util/ElementMap.ts';
export {getFlowElementMap, registerFlowElementMap, subscribeFlowElementMap} from './util/FlowElementMap.ts';
export {getChildren, useTicloComp} from './hooks/useTicloComp.ts';
export {useDesignHidden, useDesignHiddenStyle} from './hooks/useDesignHidden.ts';
export {useComponentRef} from './hooks/useComponentRef.ts';
export {useResolvedFilePath} from './hooks/useResolvedFilePath.ts';
export {useFilteredBlocks} from './hooks/useFilteredBlocks.tsx';
export {useWatchBlock} from './hooks/useWatchBlock.tsx';
export {Values} from './comp/Values.ts';
export {metaKey, renderChildren, TicloComp, useComponentUpdate} from './comp/Component.tsx';
export {ReactCreateArray, ReactCreateArrayFunction} from './comp/CreateArray.tsx';
export {TicloPage} from './comp/TicloPage.tsx';
export type {TicloPageProps} from './comp/TicloPage.tsx';
export {PageInclude, resolvePageIncludeTarget} from './comp/PageInclude.tsx';
export {
  DEFAULT_MAX_PAGE_INSTANCES,
  enterPageFlow,
  getManagedPageFlowRef,
  getMaxPageInstances,
  leavePageFlow,
  type PageCloseMode,
} from './comp/PageFlow.ts';
export * from './markdown/index.ts';
export {Horizontal, Vertical, Absolute} from './layout/Layout.tsx';
export {ViewDeck} from './layout/ViewDeck.tsx';
export {
  getActiveOrderKey,
  resolveSelectedIndex,
  revealChild,
  revealChildMetaKey,
  selectedIndexProperty,
  toSelectedIndex,
  type ResolveSelectedIndexOptions,
} from './comp/Selection.ts';
export {parseSelectOptions, selectOptionsProperty, type SelectOptionItem} from './comp/Options.ts';
export {
  addonMetaKey,
  attachRef,
  cloneWithAddonProps,
  createRefController,
  identityWrap,
  mergeAddonRefs,
  resolveAddons,
  resolveDefaultElement,
  UiAddonLayer,
  useUiAddons,
  wrapWithAddons,
  type RefController,
  type UiAddonComponent,
  type UiAddonProps,
} from './util/addons.tsx';

import {globalFunctions} from '@ticlo/core';
import './functions/ToComponent.tsx';
import './functions/RenderDom.ts';
import './functions/GetElement.ts';
import './elements/HtmlAttributes.ts';
import './elements/SvgAttributes.ts';
import './elements/CommonElements.tsx';
import './elements/ImgElement.tsx';
import './elements/InputElement.tsx';
import './elements/SvgElements.tsx';
import './jsx/JsxComponent.tsx';
import './comp/CreateArray.tsx';
import './comp/PageInclude.tsx';

globalFunctions.addCategory({
  id: 'react:',
  name: 'react',
  icon: '20:⚛',
  color: '5ce',
  libraryId: 'react',
});

globalFunctions.addCategory({
  id: 'react:elements',
  name: 'Elements',
  icon: '20:⚛',
  color: '5ce',
  libraryId: 'react',
});

globalFunctions.addCategory({
  id: 'react:svg',
  name: 'SVG',
  icon: '20:⬠',
  color: '5ce',
  libraryId: 'react',
});
