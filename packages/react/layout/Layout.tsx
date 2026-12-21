import React from 'react';
import {Block, globalFunctions} from '@ticlo/core';
import {metaKey, renderChildren} from '../comp/Component.tsx';
import {elementAttributes, elementConfigs, elementProps} from '../comp/CommontProps.ts';
import {useTicloComp} from '../hooks/useTicloComp.ts';
import {optionalHtmlSuggestions} from '../elements/HtmlAttributes.ts';

function createLayout(name: string, icon: string) {
  function Layout({block}: {block: Block}) {
    const {style, className, children, optionalHandlers, wrap} = useTicloComp(block);
    const layoutClass = `ticl-${name}`;
    return wrap(
      <div style={style} className={className ? `${layoutClass} ${className}` : layoutClass} {...optionalHandlers}>
        {renderChildren(children)}
      </div>
    );
  }

  globalFunctions.addFactory(
    null,
    {
      name,
      icon,
      base: 'react:element',
      optionalSuggestions: optionalHtmlSuggestions,
      attributes: elementAttributes,
      tags: ['react-comp'],
      childrenTags: ['react-comp'],
      configs: elementConfigs,
      properties: elementProps,
      init: {style: {width: 200, height: 200}},
    },
    'react',
    undefined,
    {meta: {[metaKey]: Layout}}
  );
  return Layout;
}

export const Horizontal = createLayout('horizontal', 'svg:layout-vertical-fill');
export const Vertical = createLayout('vertical', 'svg:layout-horizontal-fill');
export const Absolute = createLayout('absolute', ':🄰');
