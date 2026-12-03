import {Block, DataMap, FunctionDesc, globalFunctions, PropDesc} from '@ticlo/core';

import {useTicloComp} from '../hooks/useTicloComp.ts';
import {metaKey} from '../comp/Component.tsx';
import React from 'react';
import {elementAttributes, elementClassProperty, elementConfigs, elementStyleProperty} from '../comp/CommontProps.ts';
import {useBlockConfigs} from '../hooks/useBlockConfigs.ts';
import {useResolvedFilePath} from '../hooks/useResolvedFilePath.ts';
import {Values} from '../comp/Values.ts';

const optional: {[key: string]: PropDesc} = {
  crossOrigin: {name: 'crossOrigin', type: 'select', options: ['anonymous', 'use-credentials']},
  decoding: {name: 'decoding', type: 'select', options: ['async', 'auto', 'sync']},
  width: {name: 'width', type: 'any', types: ['number', 'string']},
  height: {name: 'height', type: 'any', types: ['number', 'string']},
  alt: {name: 'alt', type: 'string'},
  size: {name: 'size', type: 'string'},
  srcSet: {name: 'srcSet', type: 'string'},
  useMap: {name: 'useMap', type: 'string'},
};

const imageOptions = {
  noChildren: true,
};

const imagePropMap = {
  src: {value: Values.string},
};

function ImageElement({block}: {block: Block}) {
  const {style, className, optionalHandlers, wrap} = useTicloComp(block, imageOptions);
  const {src} = useBlockConfigs(block, imagePropMap);
  const resolvedSrc = useResolvedFilePath(block, src);
  return wrap(<img src={resolvedSrc} style={style} className={className} {...optionalHandlers} />);
}
const imgElementDesc: FunctionDesc = {
  name: 'img',
  icon: '12^:img',
  base: 'react:element',
  attributes: elementAttributes,
  tags: ['react-comp'],
  properties: [
    {
      name: 'src',
      type: 'file-path',
    },
    elementStyleProperty,
    elementClassProperty,
  ],
  optional,
  optionalSuggestions: ['alt', 'width', 'height', 'srcSet', 'crossOrigin', 'decoding', 'onLoad', 'onError'],
  init: {style: {width: 100, height: 100}},
  category: 'react:elements',
};
globalFunctions.addFactory(null, imgElementDesc, 'react', undefined, {
  meta: {[metaKey]: ImageElement},
});
