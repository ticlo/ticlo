import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';

const PAD_SIDES = ['start', 'end'] as const;
const MAX_PAD_LENGTH = 10_000;

/** Pure function that pads a string or finite number to a target length. */
export class StringPadFunction extends PureFunction {
  run(): void {
    const input = this._data.getValue('input');
    let str: string;
    if (typeof input === 'string') {
      str = input;
    } else if (typeof input === 'number' && Number.isFinite(input)) {
      str = String(input);
    } else {
      this._data.output(undefined);
      return;
    }

    const rawLen = this._data.getValue('length');
    const len =
      typeof rawLen === 'number' && Number.isFinite(rawLen)
        ? Math.max(0, Math.min(MAX_PAD_LENGTH, Math.trunc(rawLen)))
        : 0;
    const rawFill = this._data.getValue('fill');
    const fill = typeof rawFill === 'string' && rawFill.length > 0 ? rawFill : '0';
    const side = this._data.getValue('side') === 'end' ? 'end' : 'start';

    this._data.output(side === 'end' ? str.padEnd(len, fill) : str.padStart(len, fill));
  }
}

globalFunctions.addFactory(StringPadFunction, {
  id: 'string:pad',
  name: 'pad',
  category: 'string',
  icon: '12-1:pad',
  recipient: 'input',
  properties: [
    {name: 'input', type: 'any', types: ['string', 'number'], pinned: true},
    {name: 'length', type: 'number', min: 0, step: 1, default: 0, pinned: true},
    {name: 'fill', type: 'string', default: '0', pinned: true},
    {name: 'side', type: 'select', options: PAD_SIDES, default: 'start'},
    {name: '#output', type: 'string', readonly: true, pinned: true},
  ],
});
