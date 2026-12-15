import {isValidElement} from 'react';
import {Block, BlockOrder, type DataMap, isStringArray, type PropDesc} from '@ticlo/core';
import {Library} from '@ticlo/core/block/Library.ts';

export const selectedIndexProperty: PropDesc = {
  name: 'selectedIndex',
  type: 'any',
  types: ['number', 'string'],
  min: 0,
  step: 1,
};

export interface ResolveSelectedIndexOptions {
  ignoreContent?: boolean;
  order?: unknown;
  content?: unknown;
}

/** Single selection uses a nonnegative integer; containers choose their own empty/default index. */
export function toSelectedIndex(value: unknown, defaultIndex = -1): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return defaultIndex;
  const index = Math.trunc(value);
  return index < 0 ? defaultIndex : index;
}

function isReactChildValue(value: unknown): boolean {
  return value instanceof Block || isValidElement(value) || typeof value === 'string' || typeof value === 'number';
}

function countReactChildren(value: unknown): number {
  if (Array.isArray(value)) {
    let count = 0;
    for (let i = 0; i < value.length; i++) {
      if (isReactChildValue(value[i])) count++;
    }
    return count;
  }
  return isReactChildValue(value) ? 1 : 0;
}

function unpackBlockOrder(rawOrder: unknown, fallbackOwner: Block): [Block | DataMap, string[]] | undefined {
  if (rawOrder instanceof BlockOrder) return [rawOrder.owner, rawOrder.order];
  if (isStringArray(rawOrder)) return [fallbackOwner, rawOrder];
  return undefined;
}

/**
 * Resolves a numeric index or `#order` child name to a rendered child index.
 * String values only match `#order` child Blocks and never search `content`/repeater children.
 */
export function resolveSelectedIndex(
  block: Block,
  value: unknown,
  defaultIndex = -1,
  options?: ResolveSelectedIndexOptions
): number {
  if (typeof value !== 'string') return toSelectedIndex(value, defaultIndex);
  if (!value || value === 'content') return defaultIndex;

  const rawOrder = options && 'order' in options ? options.order : block.getValue('#order');
  const unpacked = unpackBlockOrder(rawOrder, block);
  if (!unpacked) return defaultIndex;

  const [owner, orderList] = unpacked;
  const orderPos = orderList.indexOf(value);
  if (orderPos < 0) return defaultIndex;

  const target = owner instanceof Block ? owner.getValue(value) : owner[value];
  if (!(target instanceof Block)) return defaultIndex;

  let index = 0;
  for (let i = 0; i < orderPos; i++) {
    const name = orderList[i];
    if (name === 'content') {
      if (!options?.ignoreContent) {
        const contentVal =
          owner === block
            ? options && 'content' in options
              ? options.content
              : block.getValue('content')
            : owner instanceof Block
              ? owner.getValue('content')
              : owner.content;
        index += countReactChildren(contentVal);
      }
    } else {
      const entry = owner instanceof Block ? owner.getValue(name) : owner[name];
      if (entry instanceof Block) index++;
    }
  }
  return index;
}

/** Resolves the `#order` key for an active child Block, returning `undefined` for non-`#order` children. */
export function getActiveOrderKey(block: Block, child: unknown, rawOrder?: unknown): string | undefined {
  if (!(child instanceof Block)) return undefined;
  const orderValue = rawOrder !== undefined ? rawOrder : block.getValue('#order');
  const unpacked = unpackBlockOrder(orderValue, block);
  if (!unpacked) return undefined;

  const [owner, orderList] = unpacked;
  const name = child._prop._name;
  if (name && name !== 'content' && orderList.includes(name)) {
    const entry = owner instanceof Block ? owner.getValue(name) : owner[name];
    if (entry === child) return name;
  }
  for (let i = 0; i < orderList.length; i++) {
    const key = orderList[i];
    if (key === 'content') continue;
    const entry = owner instanceof Block ? owner.getValue(key) : owner[key];
    if (entry === child) return key;
  }
  return undefined;
}

/** Optional renderer metadata for revealing a direct child without saving an edit. */
export const revealChildMetaKey = 'react:reveal-child';

export function revealChild(block: Block, child: Block) {
  const functionId = block.getValue('#is');
  if (typeof functionId !== 'string' || !functionId) return;
  const reveal = Library.getFunctions(functionId, block._flow)?.getMeta(functionId, revealChildMetaKey) as
    | ((block: Block, child: Block) => void)
    | undefined;
  reveal?.(block, child);
}
