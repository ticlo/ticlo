import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';

const TRANSFORM_MODES = ['trim', 'trimStart', 'trimEnd', 'lower', 'upper', 'capitalize'] as const;

/** Pure function that transforms string whitespace or letter casing. */
export class StringTransformFunction extends PureFunction {
  run(): void {
    const input = this._data.getValue('input');
    if (typeof input !== 'string') {
      this._data.output(undefined);
      return;
    }

    const rawMode = this._data.getValue('mode');
    const mode = rawMode === undefined ? 'trim' : rawMode;
    switch (mode) {
      case 'trim':
        this._data.output(input.trim());
        return;
      case 'trimStart':
        this._data.output(input.trimStart());
        return;
      case 'trimEnd':
        this._data.output(input.trimEnd());
        return;
      case 'lower':
        this._data.output(input.toLowerCase());
        return;
      case 'upper':
        this._data.output(input.toUpperCase());
        return;
      case 'capitalize':
        this._data.output(input.length === 0 ? '' : input[0].toUpperCase() + input.slice(1));
        return;
      default:
        this._data.output(undefined);
    }
  }
}

globalFunctions.addFactory(StringTransformFunction, {
  id: 'string:transform',
  name: 'transform',
  category: 'string',
  icon: '13-1:Aa',
  recipient: 'input',
  properties: [
    {name: 'input', type: 'string', pinned: true},
    {name: 'mode', type: 'select', options: TRANSFORM_MODES, default: 'trim', pinned: true},
    {name: '#output', type: 'string', readonly: true, pinned: true},
  ],
});
