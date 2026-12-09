import {BaseFunction} from '../../block/BlockFunction.ts';
import {type Block} from '../../block/Block.ts';
import {BlockIO} from '../../block/BlockProperty.ts';
import {Event, EventType} from '../../block/Event.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';

export class CounterFunction extends BaseFunction<Block> {
  private _value = 0;
  private _pendingCall = false;
  private _pendingReset = false;

  onCall(val: unknown): boolean {
    if (Event.check(val) === EventType.TRIGGER) {
      if (this._pendingReset) {
        this._value = 0;
        this._pendingReset = false;
      }
      this._pendingCall = true;
      return true;
    }
    return super.onCall(val);
  }

  inputChanged(input: BlockIO, val: unknown): boolean {
    if (input._name === 'reset' && Event.check(val) === EventType.TRIGGER) {
      this._pendingCall = false;
      this._pendingReset = true;
      if (this._data && !this._data._disabled && this._data._flow._enabled) {
        if (this._data._sync) {
          if (this._data._queued) {
            this._data.run();
          } else {
            this._data._queued = true;
            this._data.run();
            this._data._queued = false;
          }
          return false;
        }
        if (this._data._runOnChange) {
          return true;
        }
        this._data._queueFunction();
      }
    }
    return false;
  }

  private _increment() {
    const rawStep = this._data.getValue('step');
    let step = 1;
    if (rawStep != null && rawStep !== '') {
      const parsed = Number(rawStep);
      if (Number.isFinite(parsed)) {
        step = parsed;
      }
    }

    let next = this._value + step;
    const rawModulo = this._data.getValue('modulo');
    const modulo = typeof rawModulo === 'number' ? rawModulo : Number(rawModulo);
    if (Number.isFinite(modulo) && modulo > 1) {
      next = ((next % modulo) + modulo) % modulo;
    }
    if (next === 0) {
      next = 0;
    }

    this._value = next;
  }

  run() {
    if (this._pendingReset) {
      this._pendingReset = false;
      this._value = 0;
    } else if (this._pendingCall) {
      this._pendingCall = false;
      this._increment();
    }
    this._data.output(this._value);
  }

  cleanup(): void {
    this._value = 0;
    this._pendingCall = false;
    this._pendingReset = false;
    this._data.output(undefined);
  }
}

globalFunctions.addFactory(CounterFunction, {
  name: 'counter',
  icon: '14:+1',
  mode: 'onLoad',
  priority: 1,
  properties: [
    {name: 'step', type: 'number', default: 1},
    {name: 'modulo', type: 'number', min: 0},
    {name: 'reset', type: 'event', pinned: true},
    {name: '#output', type: 'number', readonly: true, pinned: true},
  ],
  category: 'data',
  color: '1bb',
});
