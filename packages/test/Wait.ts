import {BaseFunction, Block, BlockIO, BlockMode, Event, EventType, globalFunctions, NO_EMIT, WAIT} from '@ticlo/core';
import {updateObjectValue} from '@ticlo/core/property-api/ObjectValue.ts';
import {FlowTestCase} from './FlowTestCase.ts';
import {getRelativeBlockPath, TestFailure, TestState} from './Interface.ts';

const DEFAULT_TIMEOUT_S = 2;
const DEFAULT_DELAY_S = 0.1;

export class WaitFunction extends BaseFunction<Block> {
  private _state: TestState = TestState.NEW;
  private _active = false;
  private _completed = false;
  private _timedOut = false;
  private _timeoutTimer: any = null;
  private _delayTimer: any = null;
  private _rafId: number | null = null;

  private _clearTimers() {
    if (this._timeoutTimer != null) {
      clearTimeout(this._timeoutTimer);
      this._timeoutTimer = null;
    }
    if (this._delayTimer != null) {
      clearTimeout(this._delayTimer);
      this._delayTimer = null;
    }
    if (this._rafId != null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  private _changeState(state: TestState, failure?: TestFailure | null) {
    if (state !== this._state || failure) {
      this._state = state;
      const testCase = FlowTestCase.fromBlock(this._data);
      testCase?.updateTestState(this._data, state, failure);
    }
  }

  private _startTimeoutTimer() {
    if (this._timeoutTimer != null) return;
    let timeoutSec = Number(this._data.getValue('timeout'));
    if (!Number.isFinite(timeoutSec) || timeoutSec <= 0) {
      timeoutSec = DEFAULT_TIMEOUT_S;
    }
    this._timeoutTimer = setTimeout(() => {
      this._timeoutTimer = null;
      this._timedOut = true;
      this._active = false;
      this._data?._queueFunction();
    }, timeoutSec * 1000);
  }

  private _scheduleFrames(remaining: number) {
    const step = () => {
      if (!this._data || this._data._disabled || !this._data._flow._enabled) return;
      if (remaining <= 1) {
        this._rafId = null;
        this._completed = true;
        this._data._queueFunction();
      } else {
        this._scheduleFrames(remaining - 1);
      }
    };
    if (typeof requestAnimationFrame === 'function') {
      this._rafId = requestAnimationFrame(step);
    } else {
      this._delayTimer = setTimeout(step, 0);
    }
  }

  onCall(val: unknown): boolean {
    if (Event.check(val) === EventType.TRIGGER) {
      this._clearTimers();
      this._active = true;
      this._completed = false;
      this._timedOut = false;
      this._changeState(TestState.RUNNING);
      this._data.deleteValue('@b-style');
      this._data._queueFunction();
      return false;
    }
    return super.onCall(val);
  }

  inputChanged(input: BlockIO, _val: unknown): boolean {
    if (this._active && !this._completed && !this._timedOut && input._name === 'condition') {
      this._data?._queueFunction();
      return false;
    }
    return true;
  }

  run(): unknown {
    if (!this._active) {
      if (this._data._runOnChange) {
        this._active = true;
      } else {
        return NO_EMIT;
      }
    }

    const waitType = (this._data.getValue('waitType') as string) || 'condition';

    if (this._completed) {
      this._clearTimers();
      this._active = false;
      this._changeState(TestState.PASSED);
      updateObjectValue(this._data, '@b-style', {color: '4b2'});
      this._data.output(true);
      return undefined;
    }

    if (this._timedOut) {
      this._clearTimers();
      this._active = false;
      const testCase = FlowTestCase.fromBlock(this._data);
      const relPath = testCase ? getRelativeBlockPath(testCase, this._data) : this._data._prop._name;
      let timeoutSec = Number(this._data.getValue('timeout'));
      if (!Number.isFinite(timeoutSec) || timeoutSec <= 0) timeoutSec = DEFAULT_TIMEOUT_S;
      const failure: TestFailure = {
        blockPath: relPath,
        message: `${relPath}: condition not satisfied (timed out after ${timeoutSec}s)`,
      };
      this._changeState(TestState.FAILED, failure);
      updateObjectValue(this._data, '@b-style', {color: 'f44'});
      this._data.output(false);
      return NO_EMIT;
    }

    if (waitType === 'delay') {
      if (this._delayTimer == null) {
        let delaySec = Number(this._data.getValue('delay'));
        if (!Number.isFinite(delaySec) || delaySec <= 0) delaySec = DEFAULT_DELAY_S;
        this._delayTimer = setTimeout(() => {
          this._delayTimer = null;
          this._completed = true;
          this._data?._queueFunction();
        }, delaySec * 1000);
      }
      this._changeState(TestState.RUNNING);
      return WAIT;
    }

    if (waitType === 'frame') {
      if (this._rafId == null && this._delayTimer == null) {
        let frames = Math.floor(Number(this._data.getValue('frames')));
        if (!Number.isFinite(frames) || frames < 1) frames = 1;
        this._scheduleFrames(frames);
      }
      this._changeState(TestState.RUNNING);
      return WAIT;
    }

    // condition mode
    if (this._data.getValue('condition')) {
      this._clearTimers();
      this._active = false;
      this._changeState(TestState.PASSED);
      updateObjectValue(this._data, '@b-style', {color: '4b2'});
      this._data.output(true);
      return undefined;
    }

    this._startTimeoutTimer();
    this._changeState(TestState.RUNNING);
    return WAIT;
  }

  cancel(reason: EventType, _mode: BlockMode): boolean {
    this._clearTimers();
    if (reason !== EventType.VOID) {
      this._active = false;
    }
    this._completed = false;
    this._timedOut = false;
    return true;
  }

  cleanup(): void {
    this._clearTimers();
    this._active = false;
    this._completed = false;
    this._timedOut = false;
    this._data.deleteValue('@b-style');
    this._changeState(TestState.REMOVED);
  }

  destroy(): void {
    this._clearTimers();
    super.destroy();
  }
}

globalFunctions.addFactory(
  WaitFunction,
  {
    name: 'wait',
    priority: 2,
    mode: 'onCall',
    properties: [
      {name: 'waitType', type: 'select', options: ['condition', 'delay', 'frame'], default: 'condition', pinned: true},
      {name: 'condition', type: 'any', pinned: true},
      {name: 'delay', type: 'number', default: DEFAULT_DELAY_S, min: 0.001, unit: 's'},
      {name: 'frames', type: 'number', default: 1, min: 1, step: 1},
      {name: 'timeout', type: 'number', default: DEFAULT_TIMEOUT_S, min: 0.01, unit: 's'},
      {name: '#output', type: 'toggle', readonly: true, pinned: false},
    ],
    dynamicStyle: true,
  },
  'test'
);
