import {BaseFunction} from '../../block/BlockFunction.ts';
import {type Block} from '../../block/Block.ts';
import {BlockIO} from '../../block/BlockProperty.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {getInputsLength} from '../../block/FunctonData.ts';

export class HubFunction extends BaseFunction<Block> {
  private _hasRun = false;
  private _lastValue: unknown = undefined;

  private _isHubInput(name: string): boolean {
    if (name === 'default') return true;
    const idx = Number(name);
    return Number.isInteger(idx) && idx >= 0 && String(idx) === name && idx < getInputsLength(this._data, '', 2);
  }

  inputChanged(input: BlockIO, val: unknown): boolean {
    if (!this._isHubInput(input._name)) {
      return false;
    }
    if (!this._hasRun) {
      return true;
    }
    this._lastValue = val;
    if (this._data._sync) {
      if (this._data._runOnChange && this._data._flow._enabled && !this._data._disabled) {
        this._data.output(val);
      }
      return false;
    }
    return true;
  }

  run() {
    if (!this._hasRun) {
      this._hasRun = true;
      this._lastValue = this._data.getValue('default');
    }
    this._data.output(this._lastValue);
  }

  cleanup(): void {
    this._hasRun = false;
    this._lastValue = undefined;
    this._data.output(undefined);
  }
}

globalFunctions.addFactory(HubFunction, {
  id: 'event:hub',
  name: 'hub',
  category: 'event',
  icon: 'svg:code-branch',
  mode: 'onLoad',
  properties: [
    {name: 'default', type: 'any', pinned: true},
    {
      name: '',
      type: 'group',
      defaultLen: 2,
      properties: [{name: '', type: 'any', pinned: true}],
    },
    {name: '#output', pinned: true, type: 'any', readonly: true},
  ],
  recipient: '0',
  color: '1bb',
});
