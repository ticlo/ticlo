import type {PropDesc} from '@ticlo/core';

export interface SelectOptionItem {
  value?: string | number;
  label?: unknown;
  disabled?: boolean;
  [key: string]: unknown;
}

export const selectOptionsProperty: PropDesc = {
  name: 'options',
  type: 'any',
  types: ['string', 'array', 'table'],
  placeholder: 'Comma-separated (e.g. a, b, c)',
  rowType: 'object',
  columns: [
    {key: 'value', title: 'Value', type: 'any', types: ['string', 'number']},
    {key: 'label', title: 'Label', type: 'string'},
    {key: 'disabled', title: 'Disabled', type: 'toggle'},
  ],
};

/** Parse comma-separated strings or option arrays into structured option items. */
export function parseSelectOptions(raw: unknown): SelectOptionItem[] | undefined {
  if (typeof raw === 'string') {
    const items = raw
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    return items.length ? items.map((item) => ({value: item, label: item})) : undefined;
  }
  if (Array.isArray(raw)) {
    if (raw.some((item) => typeof item === 'string' || typeof item === 'number')) {
      return raw.map((item) =>
        typeof item === 'string' || typeof item === 'number' ? {value: item, label: String(item)} : item
      ) as SelectOptionItem[];
    }
    return raw as SelectOptionItem[];
  }
  return undefined;
}
