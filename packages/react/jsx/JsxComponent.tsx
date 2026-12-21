import React, {useMemo, ComponentType} from 'react';
import {Block, DataMap, FunctionDesc, globalFunctions, PropDesc} from '@ticlo/core';
import {useTicloComp} from '../hooks/useTicloComp.ts';
import {metaKey} from '../comp/Component.tsx';
import {elementAttributes, elementClassProperty, elementConfigs, elementStyleProperty} from '../comp/CommontProps.ts';
import {useBlockConfigs} from '../hooks/useBlockConfigs.ts';
import {useBlockProps} from '../hooks/useBlockProps.tsx';
import {Values} from '../comp/Values.ts';
import {useBlockValue} from '../hooks/useBlockValue.ts';
import {optionalHtmlSuggestions} from '../elements/HtmlAttributes.ts';

const PRECODE = `
const {block, React} = props;
const {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  useTicloComp,
  useBlockConfigs,
  useBlockProps,
  useBlockValue
} = React;`;

const ReactExtra = {...React, useTicloComp, useBlockConfigs, useBlockProps, useBlockValue};

function parseJsx(script: string): ComponentType<{block: Block; React: any}> {
  if (!script || typeof script !== 'string') {
    return null;
  }
  try {
    const Babel = (window as any).Babel;

    if (Babel) {
      const toTransform = `"use strict";const props={};${PRECODE}function _F_(){${script}}`;
      const code = Babel.transform(toTransform, {presets: ['es2017', ['react', {runtime: 'classic'}]]}).code;
      script = code.substring(33).replace('function _F_() ', '');
    }
    return new Function('props', script) as ComponentType<{block: Block; React: any}>;
  } catch (err) {
    return () => String(err);
  }
}

function JsxComponent({block}: {block: Block}) {
  const script = useBlockValue<string>(block, 'script');

  const ParsedCompnent = useMemo(() => parseJsx(script), [script]);
  if (ParsedCompnent) {
    return <ParsedCompnent block={block} React={ReactExtra} />;
  }
  return null;
}
const jsxComponentDesc: FunctionDesc = {
  name: 'jsx',
  icon: '13-1:jsx',
  base: 'react:element',
  optionalSuggestions: optionalHtmlSuggestions,
  attributes: elementAttributes,
  tags: ['react-comp'],
  childrenTags: ['react-comp'],
  init: {
    script: `const {style, optionalHandlers} = useTicloComp(block, {noChildren: true});
return <div style={style} {...optionalHandlers}>jsx</div>;`,
  },
  properties: [
    {
      name: 'script',
      type: 'string',
      mime: 'text/jsx',
      pinned: true,
    },
    elementStyleProperty,
    elementClassProperty,
  ],
};
globalFunctions.addFactory(null, jsxComponentDesc, 'react', undefined, {
  meta: {[metaKey]: JsxComponent},
});
