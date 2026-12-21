import {isEmptyCellValue} from '../../util/Table.ts';
import {toFiniteNumber} from './Aggregate.ts';

export const FILL_MISSING_METHODS = ['constant', 'forward', 'backward', 'linear'] as const;
export type FillMethod = (typeof FILL_MISSING_METHODS)[number];

const fillMethodSet = new Set<string>(FILL_MISSING_METHODS);

export function isFillMethod(val: unknown): val is FillMethod {
  return typeof val === 'string' && fillMethodSet.has(val);
}

/**
 * Fill missing values (`null`, `undefined`, `''`, `NaN`) in a sequence supplied by `getAt`.
 * Invokes `setAt(index, nextVal)` only for indices that are replaced.
 */
export function fillMissingByIndex(
  length: number,
  getAt: (index: number) => unknown,
  setAt: (index: number, value: unknown) => void,
  method: FillMethod,
  constantValue: unknown
): void {
  switch (method) {
    case 'constant': {
      for (let i = 0; i < length; ++i) {
        if (isEmptyCellValue(getAt(i))) {
          setAt(i, constantValue);
        }
      }
      break;
    }
    case 'forward': {
      let hasPrev = false;
      let prevVal: unknown = undefined;
      for (let i = 0; i < length; ++i) {
        const cell = getAt(i);
        if (isEmptyCellValue(cell)) {
          if (hasPrev) setAt(i, prevVal);
        } else {
          prevVal = cell;
          hasPrev = true;
        }
      }
      break;
    }
    case 'backward': {
      let hasNext = false;
      let nextVal: unknown = undefined;
      for (let i = length - 1; i >= 0; --i) {
        const cell = getAt(i);
        if (isEmptyCellValue(cell)) {
          if (hasNext) setAt(i, nextVal);
        } else {
          nextVal = cell;
          hasNext = true;
        }
      }
      break;
    }
    case 'linear': {
      let prevIdx = -1;
      let prevNum = Number.NaN;
      let i = 0;
      while (i < length) {
        const cell = getAt(i);
        if (!isEmptyCellValue(cell)) {
          const num = toFiniteNumber(cell);
          if (!Number.isNaN(num)) {
            prevIdx = i;
            prevNum = num;
          } else {
            prevIdx = -1;
            prevNum = Number.NaN;
          }
          i += 1;
          continue;
        }
        const gapStart = i;
        while (i < length && isEmptyCellValue(getAt(i))) {
          i += 1;
        }
        if (prevIdx >= 0 && i < length) {
          const nextNum = toFiniteNumber(getAt(i));
          if (!Number.isNaN(nextNum)) {
            const span = i - prevIdx;
            for (let g = gapStart; g < i; ++g) {
              setAt(g, prevNum + ((nextNum - prevNum) * (g - prevIdx)) / span);
            }
            prevIdx = i;
            prevNum = nextNum;
          } else {
            prevIdx = -1;
            prevNum = Number.NaN;
          }
          i += 1;
        }
      }
      break;
    }
  }
}
