import {createElement, isValidElement, type ReactNode} from 'react';
import {Block, type PropDesc} from '@ticlo/core';
import {TicloComp} from '@ticlo/react';

type DescOmit = Omit<PropDesc, 'name'>;

function isPlainObjectValue(value: unknown): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    !(value instanceof Block) &&
    !isValidElement(value)
  );
}

/** Optional-preserving value converters that keep `undefined` intact for Ant Design props. */
export const UiValues = {
  optionalBoolean: {
    convert: (value: unknown): boolean | undefined => (typeof value === 'boolean' ? value : undefined),
    desc: {type: 'toggle'} as DescOmit,
  },
  optionalString: {
    convert: (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined),
    desc: {type: 'string'} as DescOmit,
  },
  optionalNumber: {
    convert: (value: unknown): number | undefined =>
      typeof value === 'number' && Number.isFinite(value) ? value : undefined,
    desc: {type: 'number'} as DescOmit,
  },
  optionalStrOrNum: {
    convert: (value: unknown): string | number | undefined =>
      typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value)) ? value : undefined,
    desc: {type: 'any', types: ['number', 'string']} as DescOmit,
  },
  optionalSelect: {
    convert: (value: unknown, _block?: Block, desc?: Partial<PropDesc>): string | undefined =>
      typeof value === 'string' && desc?.options?.includes(value) ? value : undefined,
    desc: {type: 'select'} as DescOmit,
  },
  optionalObject: {
    convert: (value: unknown): Record<string, unknown> | undefined => (isPlainObjectValue(value) ? value : undefined),
    desc: {type: 'object'} as DescOmit,
  },
  optionalArray: {
    convert: (value: unknown): unknown[] | undefined => (Array.isArray(value) ? value : undefined),
    desc: {type: 'array'} as DescOmit,
  },
  any: {
    convert: (value: unknown): unknown => value,
    desc: {type: 'any'} as DescOmit,
  },
};

/** Render a Ticlo slot value (Block, string, number, ReactElement, or array) into safe ReactNode. */
export function renderUiNode(value: unknown): ReactNode {
  if (value === undefined) return undefined;
  if (value === null || value === false) return null;
  if (typeof value === 'string' || typeof value === 'number') return value;
  if (value instanceof Block) return createElement(TicloComp, {block: value, key: value._blockId});
  if (isValidElement(value)) return value;
  if (Array.isArray(value)) {
    const items: ReactNode[] = [];
    for (const item of value) {
      const rendered = renderUiNode(item);
      if (rendered !== undefined && rendered !== null) items.push(rendered);
    }
    return items.length ? items : null;
  }
  return undefined;
}
