import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';

const MAX_RANGE_LENGTH = 100_000;

/** Pure function that generates a numeric sequence array. */
export class ArrayRangeFunction extends PureFunction {
  run(): void {
    const rawStart = this._data.getValue('start');
    const rawEnd = this._data.getValue('end');
    const rawStep = this._data.getValue('step');
    const start = rawStart === undefined ? 0 : rawStart;
    const end = rawEnd === undefined ? 10 : rawEnd;
    const step = rawStep === undefined ? 1 : rawStep;

    if (
      typeof start !== 'number' ||
      !Number.isFinite(start) ||
      typeof end !== 'number' ||
      !Number.isFinite(end) ||
      typeof step !== 'number' ||
      !Number.isFinite(step) ||
      step === 0
    ) {
      this._data.output(undefined);
      return;
    }

    if ((end - start) * step < 0) {
      this._data.output([]);
      return;
    }

    const inclusive = Boolean(this._data.getValue('inclusive'));
    const result: number[] = [];

    for (let i = 0; i < MAX_RANGE_LENGTH; ++i) {
      const value = start + i * step;
      const inBounds = step > 0 ? (inclusive ? value <= end : value < end) : inclusive ? value >= end : value > end;
      if (!inBounds) break;
      result.push(value);
    }

    this._data.output(result);
  }
}

globalFunctions.addFactory(ArrayRangeFunction, {
  id: 'array:range',
  name: 'range',
  icon: '12^:1..n',
  priority: 1,
  category: 'array',
  properties: [
    {name: 'start', pinned: true, type: 'number', default: 0},
    {name: 'end', pinned: true, type: 'number', default: 10},
    {name: 'step', pinned: true, type: 'number', default: 1},
    {name: 'inclusive', type: 'toggle', default: false},
    {name: '#output', pinned: true, type: 'array', readonly: true},
  ],
});
