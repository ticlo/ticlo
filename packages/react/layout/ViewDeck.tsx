import React, {useContext, useEffect, useRef} from 'react';
import {Block, globalFunctions} from '@ticlo/core';
import {metaKey} from '../comp/Component.tsx';
import {elementAttributes, elementConfigs, elementProps} from '../comp/CommontProps.ts';
import {getActiveOrderKey, resolveSelectedIndex, revealChildMetaKey, selectedIndexProperty} from '../comp/Selection.ts';
import {optionalHtmlSuggestions} from '../elements/HtmlAttributes.ts';
import {useBlockValue} from '../hooks/useBlockValue.ts';
import {getChildren, useTicloComp} from '../hooks/useTicloComp.ts';
import {ComponentContext} from '../ComponentContext.ts';
import {ViewDeckContent} from './ViewDeckContent.tsx';
import {deckAnimations} from './ViewDeckAnimation.ts';

const viewDeckIgnoredOptional = new Set(['activeKey']);

export function ViewDeck({block}: {block: Block}) {
  const elementRef = useRef<HTMLDivElement>(null);
  const {style, className, children, optionalHandlers, optionalList, orderList, wrap} = useTicloComp(block, {
    ref: elementRef,
    ignoreOptional: viewDeckIgnoredOptional,
  });
  const selectedIndex = resolveSelectedIndex(block, useBlockValue(block, 'selectedIndex'), 0, {order: orderList});
  const activeKeyEnabled = Array.isArray(optionalList) && optionalList.includes('activeKey');
  const activeKey = activeKeyEnabled ? getActiveOrderKey(block, children[selectedIndex], orderList) : undefined;
  const {designMode} = useContext(ComponentContext);

  useEffect(() => {
    if (activeKeyEnabled) {
      block.updateValue('activeKey', activeKey);
    }
  }, [block, activeKeyEnabled, activeKey]);

  return wrap(
    <ViewDeckContent
      index={selectedIndex}
      designMode={designMode}
      animation={useBlockValue(block, 'animation')}
      showEffect={useBlockValue(block, 'showEffect')}
      hideEffect={useBlockValue(block, 'hideEffect')}
      style={style}
      className={className}
      handlers={optionalHandlers}
      elementRef={elementRef}
    >
      {children}
    </ViewDeckContent>
  );
}

globalFunctions.addFactory(
  null,
  {
    name: 'view-deck',
    icon: '14^:-D-',
    base: 'react:element',
    optionalSuggestions: ['activeKey', ...optionalHtmlSuggestions],
    attributes: elementAttributes,
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: elementConfigs,
    properties: [
      ...elementProps,
      {...selectedIndexProperty, default: 0},
      {name: 'animation', type: 'select', options: deckAnimations, default: 'none'},
      {name: 'showEffect', type: 'string'},
      {name: 'hideEffect', type: 'string'},
    ],
    optional: {
      activeKey: {name: 'activeKey', type: 'string', readonly: true},
    },
    init: {style: {width: 200, height: 200}},
  },
  'react',
  undefined,
  {
    meta: {
      [metaKey]: ViewDeck,
      [revealChildMetaKey](block: Block, child: Block) {
        const index = getChildren(block, block.getValue('#order'), block.getValue('content')).indexOf(child);
        if (index >= 0) {
          block.updateValue('selectedIndex', index);
          if (block.getOptionalProps().includes('activeKey')) {
            block.updateValue('activeKey', getActiveOrderKey(block, child));
          }
        }
      },
    },
  }
);
