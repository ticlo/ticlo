import type {ValueType} from '../../block/Descriptor.ts';

export const AGGREGATE_METHODS = [
  'first',
  'last',
  'sum',
  'average',
  'min',
  'max',
  'count',
  'countUnique',
  'median',
  'mode',
  'variance',
  'stdDev',
  'concat',
  'concatUnique',
  'delta',
] as const;

export type AggregateMethod = (typeof AGGREGATE_METHODS)[number];

const aggregateMethodSet = new Set<string>(AGGREGATE_METHODS);

export function isAggregateMethod(val: unknown): val is AggregateMethod {
  return typeof val === 'string' && aggregateMethodSet.has(val);
}

export function toFiniteNumber(val: unknown): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : Number.NaN;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed === '') return Number.NaN;
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : Number.NaN;
  }
  return Number.NaN;
}

function isPresent(val: unknown): boolean {
  return val !== null && val !== undefined && !(typeof val === 'number' && Number.isNaN(val));
}

function computeVariance(length: number, getAt: (index: number) => unknown): number | undefined {
  let n = 0;
  let mean = 0;
  let m2 = 0;
  for (let i = 0; i < length; ++i) {
    const num = toFiniteNumber(getAt(i));
    if (Number.isNaN(num)) continue;
    n += 1;
    const delta = num - mean;
    mean += delta / n;
    m2 += delta * (num - mean);
  }
  return n >= 2 ? m2 / n : undefined;
}

/**
 * Aggregate `length` values supplied by `getAt` without intermediate allocations
 * (except for `median`, which sorts collected finite numbers).
 */
export function aggregateByIndex(
  length: number,
  getAt: (index: number) => unknown,
  method: AggregateMethod,
  separator = ','
): unknown {
  switch (method) {
    case 'first':
      return length > 0 ? getAt(0) : undefined;
    case 'last':
      return length > 0 ? getAt(length - 1) : undefined;
    case 'sum': {
      let sum = 0;
      for (let i = 0; i < length; ++i) {
        const num = toFiniteNumber(getAt(i));
        if (!Number.isNaN(num)) sum += num;
      }
      return sum;
    }
    case 'average': {
      let sum = 0;
      let count = 0;
      for (let i = 0; i < length; ++i) {
        const num = toFiniteNumber(getAt(i));
        if (!Number.isNaN(num)) {
          sum += num;
          count += 1;
        }
      }
      return count > 0 ? sum / count : undefined;
    }
    case 'min': {
      let result = Infinity;
      let found = false;
      for (let i = 0; i < length; ++i) {
        const num = toFiniteNumber(getAt(i));
        if (!Number.isNaN(num) && (!found || num < result)) {
          result = num;
          found = true;
        }
      }
      return found ? result : undefined;
    }
    case 'max': {
      let result = -Infinity;
      let found = false;
      for (let i = 0; i < length; ++i) {
        const num = toFiniteNumber(getAt(i));
        if (!Number.isNaN(num) && (!found || num > result)) {
          result = num;
          found = true;
        }
      }
      return found ? result : undefined;
    }
    case 'count': {
      let count = 0;
      for (let i = 0; i < length; ++i) {
        if (isPresent(getAt(i))) count += 1;
      }
      return count;
    }
    case 'countUnique': {
      const seen = new Set<unknown>();
      for (let i = 0; i < length; ++i) {
        const val = getAt(i);
        if (isPresent(val)) seen.add(val);
      }
      return seen.size;
    }
    case 'median': {
      const nums: number[] = [];
      for (let i = 0; i < length; ++i) {
        const num = toFiniteNumber(getAt(i));
        if (!Number.isNaN(num)) nums.push(num);
      }
      if (nums.length === 0) return undefined;
      nums.sort((a, b) => a - b);
      const mid = nums.length >> 1;
      return nums.length & 1 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
    }
    case 'mode': {
      const counts = new Map<unknown, number>();
      let bestVal: unknown = undefined;
      let bestCount = 0;
      for (let i = 0; i < length; ++i) {
        const val = getAt(i);
        if (!isPresent(val)) continue;
        const nextCount = (counts.get(val) ?? 0) + 1;
        counts.set(val, nextCount);
        if (nextCount > bestCount) {
          bestCount = nextCount;
          bestVal = val;
        }
      }
      return bestCount > 0 ? bestVal : undefined;
    }
    case 'variance':
      return computeVariance(length, getAt);
    case 'stdDev': {
      const variance = computeVariance(length, getAt);
      return variance !== undefined ? Math.sqrt(variance) : undefined;
    }
    case 'concat': {
      const parts: string[] = [];
      for (let i = 0; i < length; ++i) {
        const val = getAt(i);
        if (isPresent(val)) parts.push(String(val));
      }
      return parts.join(separator);
    }
    case 'concatUnique': {
      const seen = new Set<string>();
      const parts: string[] = [];
      for (let i = 0; i < length; ++i) {
        const val = getAt(i);
        if (!isPresent(val)) continue;
        const str = String(val);
        if (!seen.has(str)) {
          seen.add(str);
          parts.push(str);
        }
      }
      return parts.join(separator);
    }
    case 'delta': {
      let hasValue = false;
      let firstNum = 0;
      let lastNum = 0;
      for (let i = 0; i < length; ++i) {
        const num = toFiniteNumber(getAt(i));
        if (Number.isNaN(num)) continue;
        if (!hasValue) {
          firstNum = num;
          hasValue = true;
        }
        lastNum = num;
      }
      return hasValue ? lastNum - firstNum : undefined;
    }
  }
}

export function aggregateArray(values: readonly unknown[], method: AggregateMethod, separator = ','): unknown {
  return aggregateByIndex(values.length, (i) => values[i], method, separator);
}

export function inferredAggregateColumnType(method: AggregateMethod, srcType?: ValueType): ValueType {
  switch (method) {
    case 'sum':
    case 'average':
    case 'min':
    case 'max':
    case 'count':
    case 'countUnique':
    case 'median':
    case 'variance':
    case 'stdDev':
    case 'delta':
      return 'number';
    case 'concat':
    case 'concatUnique':
      return 'string';
    case 'first':
    case 'last':
    case 'mode':
      return srcType ?? 'any';
  }
}
