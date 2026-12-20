import {toFiniteNumber} from './Aggregate.ts';

export const ARRAY_WINDOW_METHODS = ['delta', 'cumsum', 'movingAvg', 'movingSum', 'percentOfTotal', 'rank'] as const;
export const TABLE_WINDOW_METHODS = [...ARRAY_WINDOW_METHODS, 'rowNumber'] as const;

export type ArrayWindowMethod = (typeof ARRAY_WINDOW_METHODS)[number];
export type TableWindowMethod = (typeof TABLE_WINDOW_METHODS)[number];

const arrayWindowMethodSet = new Set<string>(ARRAY_WINDOW_METHODS);
const tableWindowMethodSet = new Set<string>(TABLE_WINDOW_METHODS);

export function isArrayWindowMethod(val: unknown): val is ArrayWindowMethod {
  return typeof val === 'string' && arrayWindowMethodSet.has(val);
}

export function isTableWindowMethod(val: unknown): val is TableWindowMethod {
  return typeof val === 'string' && tableWindowMethodSet.has(val);
}

/**
 * Compute a window/running metric over one ordered partition of indices,
 * writing results into `out[indices[i]]`.
 */
export function computePartitionWindow(
  indices: readonly number[],
  getAt: (index: number) => unknown,
  out: unknown[],
  method: TableWindowMethod,
  windowSize: number
): void {
  const pLen = indices.length;
  switch (method) {
    case 'rowNumber': {
      for (let i = 0; i < pLen; ++i) {
        out[indices[i]] = i + 1;
      }
      break;
    }
    case 'delta': {
      let prevNum = Number.NaN;
      for (let i = 0; i < pLen; ++i) {
        const idx = indices[i];
        const num = toFiniteNumber(getAt(idx));
        if (Number.isNaN(num)) {
          out[idx] = undefined;
        } else {
          out[idx] = Number.isNaN(prevNum) ? undefined : num - prevNum;
          prevNum = num;
        }
      }
      break;
    }
    case 'cumsum': {
      let sum = 0;
      for (let i = 0; i < pLen; ++i) {
        const idx = indices[i];
        const num = toFiniteNumber(getAt(idx));
        if (Number.isNaN(num)) {
          out[idx] = undefined;
        } else {
          sum += num;
          out[idx] = sum;
        }
      }
      break;
    }
    case 'movingSum':
    case 'movingAvg': {
      const vals = new Array<number>(pLen);
      let sum = 0;
      let count = 0;
      for (let i = 0; i < pLen; ++i) {
        const idx = indices[i];
        const num = toFiniteNumber(getAt(idx));
        vals[i] = num;
        if (!Number.isNaN(num)) {
          sum += num;
          count += 1;
        }
        if (i >= windowSize) {
          const dropped = vals[i - windowSize];
          if (!Number.isNaN(dropped)) {
            sum -= dropped;
            count -= 1;
          }
        }
        out[idx] = count === 0 ? undefined : method === 'movingSum' ? sum : sum / count;
      }
      break;
    }
    case 'percentOfTotal': {
      const vals = new Array<number>(pLen);
      let total = 0;
      for (let i = 0; i < pLen; ++i) {
        const num = toFiniteNumber(getAt(indices[i]));
        vals[i] = num;
        if (!Number.isNaN(num)) total += num;
      }
      for (let i = 0; i < pLen; ++i) {
        const idx = indices[i];
        const num = vals[i];
        out[idx] = Number.isNaN(num) || total === 0 ? undefined : (num / total) * 100;
      }
      break;
    }
    case 'rank': {
      const numericEntries: {idx: number; val: number}[] = [];
      for (let i = 0; i < pLen; ++i) {
        const idx = indices[i];
        const num = toFiniteNumber(getAt(idx));
        if (Number.isNaN(num)) {
          out[idx] = undefined;
        } else {
          numericEntries.push({idx, val: num});
        }
      }
      numericEntries.sort((a, b) => b.val - a.val);
      for (let i = 0; i < numericEntries.length; ++i) {
        const rank =
          i > 0 && numericEntries[i].val === numericEntries[i - 1].val ? out[numericEntries[i - 1].idx] : i + 1;
        out[numericEntries[i].idx] = rank;
      }
      break;
    }
  }
}
