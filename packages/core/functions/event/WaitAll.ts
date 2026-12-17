import type {Block} from '../../block/Block.ts';
import {BaseFunction} from '../../block/BlockFunction.ts';
import type {BlockIO} from '../../block/BlockProperty.ts';
import {Event, EventType, NO_EMIT} from '../../block/Event.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {getInputsLength} from '../../block/FunctonData.ts';

export class EventWaitAllFunction extends BaseFunction<Block> {
  private readonly _seen = new Set<number>();
  private _order?: number[];
  private _complete = false;

  onCall() {
    return false;
  }

  // Handle each trigger here so repeated inputs in one resolver round are not coalesced.
  inputChanged(input: BlockIO, val: unknown): boolean {
    const name = input._name;
    if (name === '[]' || name === 'orderMode') {
      this.clearProgress();
      return false;
    }
    if (Event.check(val) !== EventType.TRIGGER || this._data._flow._loading || !this._data._flow._enabled) {
      return false;
    }
    if (name === 'reset') {
      this.cleanup();
      return false;
    }

    if (this._complete) return false;
    const length = getInputsLength(this._data, '');
    const index = Number(name);
    if (!Number.isInteger(index) || index < 0 || index >= length || String(index) !== name) return false;

    const mode = this._data.getValue('orderMode');
    if (mode === 'last') this._seen.delete(index);
    this._seen.add(index);
    const complete = this._seen.size === length;
    this._complete = complete;
    if (mode === 'all') {
      this._order = this._order ? [...this._order, index] : [index];
      this._data.output(this._order, 'order');
    } else if (complete && (mode === 'first' || mode === 'last')) {
      this._data.output([...this._seen], 'order');
    }
    if (complete) this._data.emit(new Event('complete'));
    return false;
  }

  run() {
    return NO_EMIT;
  }

  private clearProgress() {
    this._seen.clear();
    this._order = undefined;
    this._data.output(undefined, 'order');
  }

  cleanup() {
    this._complete = false;
    this.clearProgress();
  }
}

globalFunctions.addFactory(EventWaitAllFunction, {
  id: 'event:wait-all',
  name: 'wait-all',
  category: 'event',
  icon: 'svg:code-branch',
  color: '1bb',
  mode: 'onChange',
  recipient: '0',
  properties: [
    {
      name: '',
      type: 'group',
      defaultLen: 2,
      properties: [{name: '', type: 'event', pinned: true}],
    },
    {name: 'reset', type: 'event', pinned: true},
    {name: 'orderMode', type: 'select', options: ['none', 'first', 'last', 'all'], default: 'none'},
    {name: 'order', type: 'array', readonly: true, pinned: true},
  ],
});
