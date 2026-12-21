import {globalFunctions} from '../../block/FunctionModule.ts';
import {BaseFunction, StatefulFunction} from '../../block/BlockFunction.ts';
import {BlockIO} from '../../block/BlockProperty.ts';
import {EventType, NO_EMIT, WAIT} from '../../block/Event.ts';
import type {Block} from '../../block/Block.ts';
import {BlockMode} from '../../block/Descriptor.ts';

const MIN_DELAY = 0.001;
const DEFAULT_DELAY = 1;

export class DelayFunction extends BaseFunction<Block> {
  // REFACTOR(design.md): MUST retain the delayed payload explicitly with this timer and release it on cancellation.
  private _timeout?: any;
  private _onTimer = () => {
    this._timeout = null;
    this._timerTriggered = true;
    this._data._queueFunction();
  };
  private _inputChanged = false;
  private _timerTriggered = false;
  // REFACTOR(design.md): MUST capture the incoming event for its timer instead of reading a cached input later.
  inputChanged(input: BlockIO, val: unknown): boolean {
    if (input._name === 'input') {
      this._inputChanged = true;
    }
    return true;
  }

  initInputs() {
    if (this._data.getValue('input') !== undefined) {
      this._inputChanged = true;
      const blockMode = this._data.getValue('#mode');
      if (blockMode == null || blockMode === 'onLoad') {
        this._data._queueFunction();
      }
    }
  }
  // REFACTOR(design.md): MUST emit the delayed event once, then release its retained payload.
  run() {
    if (this._timerTriggered) {
      this._timerTriggered = false;
      this._data.output(this._data.getValue('input'));
      return undefined;
    }

    if (this._inputChanged) {
      this._inputChanged = false;
      const mode = this._data.getValue('mode');
      if (mode === 'window' && this._timeout) {
        return WAIT;
      }
      if (this._timeout) {
        clearTimeout(this._timeout);
      }
      let delay = Number(this._data.getValue('delay'));
      if (!Number.isFinite(delay) || delay < MIN_DELAY) {
        delay = DEFAULT_DELAY;
      }
      this._timeout = setTimeout(this._onTimer, delay * 1000);
      return WAIT;
    }
    return NO_EMIT;
  }

  // REFACTOR(design.md): MUST cancel the timer and release the pending delivery payload.
  cancel(reason: EventType, mode: BlockMode): boolean {
    if (this._timeout) {
      clearTimeout(this._timeout);
      this._timeout = null;
      return true;
    }
    this._timerTriggered = false;
    return false;
  }

  cleanup() {
    if (this._timeout) {
      clearTimeout(this._timeout);
    }
    this._data.output(undefined);
    super.cleanup();
  }

  destroy() {
    if (this._timeout) {
      clearTimeout(this._timeout);
    }
    super.destroy();
  }
}

globalFunctions.addFactory(
  DelayFunction,
  {
    name: 'delay',
    icon: 'svg:hourglass-half',
    priority: 2,
    properties: [
      {name: 'input', type: 'any', pinned: true},
      {name: '#output', type: 'any', pinned: true, readonly: true},
      {name: 'delay', type: 'number', min: MIN_DELAY, default: DEFAULT_DELAY, unit: 's'},
      {name: 'mode', type: 'select', options: ['wait', 'window'], default: 'wait'},
    ],
  },
  'time'
);
