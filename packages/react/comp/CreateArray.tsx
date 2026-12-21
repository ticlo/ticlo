import React, {isValidElement, useMemo, type ReactNode} from 'react';
import {Block, globalFunctions, PureFunction} from '@ticlo/core';
import {getInputsArray} from '@ticlo/core/block/FunctonData.ts';
import {useBlockValue} from '../hooks/useBlockValue.ts';
import {metaKey, renderChildren} from './Component.tsx';

function isRenderableChild(item: unknown): item is ReactNode | Block {
  return item instanceof Block || isValidElement(item) || typeof item === 'string' || typeof item === 'number';
}

/** Pure function that collects indexed React component slots into a filtered array output. */
export class ReactCreateArrayFunction extends PureFunction {
  run() {
    const items = getInputsArray(this._data, '', 1);
    const result: unknown[] = [];
    for (const item of items) {
      if (item !== undefined) {
        result.push(item);
      }
    }
    this._data.output(result);
  }
}

/** Renders `react:create-array` items directly as a React Fragment without a wrapper element. */
export function ReactCreateArray({block}: {block: Block}) {
  const output = useBlockValue<unknown>(block, '#output');
  const children = useMemo(() => {
    if (!Array.isArray(output)) return null;
    const items = output.filter(isRenderableChild);
    return items.length ? items : null;
  }, [output]);

  return children ? <>{renderChildren(children)}</> : null;
}

globalFunctions.addFactory(
  ReactCreateArrayFunction,
  {
    name: 'create-array',
    icon: '-2:[ ]',
    tags: ['react-comp'],
    properties: [
      {
        name: '',
        type: 'group',
        defaultLen: 1,
        properties: [{name: '', type: 'any', types: ['block', 'string'], blockTags: ['react-comp'], pinned: true}],
      },
      {name: '#output', pinned: true, type: 'array', readonly: true},
    ],
  },
  'react',
  undefined,
  {meta: {[metaKey]: ReactCreateArray}}
);
