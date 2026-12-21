import {ErrorEvent} from '../../block/Event.ts';
import {smartStrCompare} from '../../util/String.ts';

export const MATCH_MODES = [
  '=',
  '>',
  '<',
  '>=',
  '<=',
  '!=',
  'startsWith',
  'endsWith',
  'contains',
  'regex',
  'in',
] as const;
export const ELEMENT_MATCH_MODES = [...MATCH_MODES, 'isEmpty', 'isNotEmpty'] as const;

export type MatchMode = (typeof MATCH_MODES)[number];
export type ElementMatchMode = (typeof ELEMENT_MATCH_MODES)[number];
export type ArrayMatcher = (item: unknown) => boolean;
export type CaseMatcher = (target: unknown) => boolean | ErrorEvent;
export const INVALID_MATCH_MODE = Symbol('invalidMatchMode');

function isEmptyValue(value: unknown): boolean {
  return value === null || value === undefined || value === '' || (typeof value === 'number' && Number.isNaN(value));
}

function toComparableString(item: unknown): string | undefined {
  if (typeof item === 'string') return item;
  if (typeof item === 'number' && !Number.isNaN(item)) return String(item);
  return undefined;
}

function createOrderMatcher(mode: '>' | '<' | '>=' | '<=', search: unknown): ArrayMatcher | null {
  if (typeof search === 'string') {
    switch (mode) {
      case '>':
        return (item) => {
          const str = toComparableString(item);
          return str !== undefined && smartStrCompare(str, search) > 0;
        };
      case '<':
        return (item) => {
          const str = toComparableString(item);
          return str !== undefined && smartStrCompare(str, search) < 0;
        };
      case '>=':
        return (item) => {
          const str = toComparableString(item);
          return str !== undefined && smartStrCompare(str, search) >= 0;
        };
      case '<=':
        return (item) => {
          const str = toComparableString(item);
          return str !== undefined && smartStrCompare(str, search) <= 0;
        };
    }
  }

  if (typeof search === 'number') {
    if (Number.isNaN(search)) return null;
    switch (mode) {
      case '>':
        return (item) => typeof item === 'number' && item > search;
      case '<':
        return (item) => typeof item === 'number' && item < search;
      case '>=':
        return (item) => typeof item === 'number' && item >= search;
      case '<=':
        return (item) => typeof item === 'number' && item <= search;
    }
  }

  if (typeof search === 'bigint') {
    switch (mode) {
      case '>':
        return (item) => typeof item === 'bigint' && item > search;
      case '<':
        return (item) => typeof item === 'bigint' && item < search;
      case '>=':
        return (item) => typeof item === 'bigint' && item >= search;
      case '<=':
        return (item) => typeof item === 'bigint' && item <= search;
    }
  }

  if (typeof search === 'object' && search !== null && !Array.isArray(search)) {
    switch (mode) {
      case '>':
        return (item) =>
          typeof item === 'object' && item !== null && !Array.isArray(item) && (item as any) > (search as any);
      case '<':
        return (item) =>
          typeof item === 'object' && item !== null && !Array.isArray(item) && (item as any) < (search as any);
      case '>=':
        return (item) =>
          typeof item === 'object' && item !== null && !Array.isArray(item) && (item as any) >= (search as any);
      case '<=':
        return (item) =>
          typeof item === 'object' && item !== null && !Array.isArray(item) && (item as any) <= (search as any);
    }
  }

  return null;
}

/** Creates an element predicate for array matching modes, or returns null / ErrorEvent / INVALID_MATCH_MODE. */
export function createArrayMatcher(
  mode: unknown,
  search: unknown
): ArrayMatcher | null | typeof INVALID_MATCH_MODE | ErrorEvent {
  switch (mode) {
    case '=':
      return (item) => item === search;
    case '!=':
      return (item) => item !== search;
    case '>':
    case '<':
    case '>=':
    case '<=':
      return createOrderMatcher(mode, search);
    case 'startsWith':
      if (typeof search !== 'string') return null;
      return (item) => {
        const str = toComparableString(item);
        return str !== undefined && str.startsWith(search);
      };
    case 'endsWith':
      if (typeof search !== 'string') return null;
      return (item) => {
        const str = toComparableString(item);
        return str !== undefined && str.endsWith(search);
      };
    case 'contains':
      if (typeof search !== 'string') return null;
      return (item) => {
        const str = toComparableString(item);
        return str !== undefined && str.includes(search);
      };
    case 'regex': {
      let reg: RegExp;
      if (typeof search === 'string') {
        try {
          reg = new RegExp(search);
        } catch {
          return new ErrorEvent('invalidRegexp');
        }
      } else if (search instanceof RegExp) {
        // Strip stateful flags so reg.test() stays stateless across elements.
        reg = search.global || search.sticky ? new RegExp(search.source, search.flags.replace(/[gy]/g, '')) : search;
      } else {
        return null;
      }
      return (item) => {
        const str = toComparableString(item);
        return str !== undefined && reg.test(str);
      };
    }
    case 'in': {
      if (!Array.isArray(search) || search.length === 0) return null;
      const set = new Set<unknown>(search);
      return (item) => set.has(item);
    }
    case 'isEmpty':
      return isEmptyValue;
    case 'isNotEmpty':
      return (item) => !isEmptyValue(item);
    default:
      return INVALID_MATCH_MODE;
  }
}

function createCaseOrderMatcher(mode: '>' | '<' | '>=' | '<=', input: unknown): CaseMatcher | null {
  if (typeof input === 'string') {
    switch (mode) {
      case '>':
        return (target) => typeof target === 'string' && smartStrCompare(input, target) > 0;
      case '<':
        return (target) => typeof target === 'string' && smartStrCompare(input, target) < 0;
      case '>=':
        return (target) => typeof target === 'string' && smartStrCompare(input, target) >= 0;
      case '<=':
        return (target) => typeof target === 'string' && smartStrCompare(input, target) <= 0;
    }
  }

  if (typeof input === 'number') {
    if (Number.isNaN(input)) return null;
    const inputStr = String(input);
    switch (mode) {
      case '>':
        return (target) =>
          typeof target === 'number'
            ? input > target
            : typeof target === 'string' && smartStrCompare(inputStr, target) > 0;
      case '<':
        return (target) =>
          typeof target === 'number'
            ? input < target
            : typeof target === 'string' && smartStrCompare(inputStr, target) < 0;
      case '>=':
        return (target) =>
          typeof target === 'number'
            ? input >= target
            : typeof target === 'string' && smartStrCompare(inputStr, target) >= 0;
      case '<=':
        return (target) =>
          typeof target === 'number'
            ? input <= target
            : typeof target === 'string' && smartStrCompare(inputStr, target) <= 0;
    }
  }

  if (typeof input === 'bigint') {
    switch (mode) {
      case '>':
        return (target) => typeof target === 'bigint' && input > target;
      case '<':
        return (target) => typeof target === 'bigint' && input < target;
      case '>=':
        return (target) => typeof target === 'bigint' && input >= target;
      case '<=':
        return (target) => typeof target === 'bigint' && input <= target;
    }
  }

  if (typeof input === 'object' && input !== null && !Array.isArray(input)) {
    switch (mode) {
      case '>':
        return (target) =>
          typeof target === 'object' && target !== null && !Array.isArray(target) && (input as any) > (target as any);
      case '<':
        return (target) =>
          typeof target === 'object' && target !== null && !Array.isArray(target) && (input as any) < (target as any);
      case '>=':
        return (target) =>
          typeof target === 'object' && target !== null && !Array.isArray(target) && (input as any) >= (target as any);
      case '<=':
        return (target) =>
          typeof target === 'object' && target !== null && !Array.isArray(target) && (input as any) <= (target as any);
    }
  }

  return null;
}

/** Creates a case target predicate for a fixed input value, or returns null / INVALID_MATCH_MODE. */
export function createCaseMatcher(mode: unknown, input: unknown): CaseMatcher | null | typeof INVALID_MATCH_MODE {
  switch (mode) {
    case '=':
      return (target) => input === target;
    case '!=':
      return (target) => input !== target;
    case '>':
    case '<':
    case '>=':
    case '<=':
      return createCaseOrderMatcher(mode, input);
    case 'startsWith': {
      const str = toComparableString(input);
      if (str === undefined) return null;
      return (target) => typeof target === 'string' && str.startsWith(target);
    }
    case 'endsWith': {
      const str = toComparableString(input);
      if (str === undefined) return null;
      return (target) => typeof target === 'string' && str.endsWith(target);
    }
    case 'contains': {
      const str = toComparableString(input);
      if (str === undefined) return null;
      return (target) => typeof target === 'string' && str.includes(target);
    }
    case 'regex': {
      const str = toComparableString(input);
      if (str === undefined) return null;
      return (target) => {
        let reg: RegExp;
        if (typeof target === 'string') {
          try {
            reg = new RegExp(target);
          } catch {
            return new ErrorEvent('invalidRegexp');
          }
        } else if (target instanceof RegExp) {
          // Strip stateful flags so reg.test() stays stateless across repeated evaluations.
          reg = target.global || target.sticky ? new RegExp(target.source, target.flags.replace(/[gy]/g, '')) : target;
        } else {
          return false;
        }
        return reg.test(str);
      };
    }
    case 'in':
      return (target) => Array.isArray(target) && target.includes(input);
    default:
      return INVALID_MATCH_MODE;
  }
}
