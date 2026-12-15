import {
  Block,
  BlockIO,
  BlockMode,
  decode,
  encode,
  Event,
  EventType,
  NO_EMIT,
  WAIT,
  BaseFunction,
  globalFunctions,
} from '@ticlo/core';
import {deepEqual} from '@ticlo/core/util/Compare.ts';
import {isPrimitiveType} from '@ticlo/core/util/DataTypes.ts';
import {updateObjectValue} from '@ticlo/core/property-api/ObjectValue.ts';
import {getInputsArray} from '@ticlo/core/block/FunctonData.ts';
import {FlowTestCase, formatTestValue} from './FlowTestCase.ts';
import {getRelativeBlockPath, TestFailure, TestState} from './Interface.ts';

const EXPECT = 'expect';
const ACTUAL = 'actual';
const FAULT = 'fault';
const DEFAULT_WAIT_TIMEOUT_S = 2;

function convertActual(actual: any) {
  if (isPrimitiveType(actual) || Array.isArray(actual) || actual.constructor === Object) {
    return actual;
  }
  return decode(encode(actual));
}

export class AssertFunction extends BaseFunction<Block> {
  _state: TestState;
  _calledSync = false;
  _alwaysMatch = false;
  _waitMatch = false;
  private _waitActive = false;
  private _waitTimedOut = false;
  private _waitTimer: any = null;
  private _lastMismatch?: {index: number; expect: unknown; actual: unknown; incomplete?: boolean};

  private _clearWaitTimer() {
    if (this._waitTimer != null) {
      clearTimeout(this._waitTimer);
      this._waitTimer = null;
    }
  }

  initInputs() {
    const matchMode = this._data.getValue('matchMode');
    this._alwaysMatch = matchMode === 'always-match';
    this._waitMatch = matchMode === 'wait-match';
  }

  private _startWaitTimer() {
    if (this._waitTimer != null) return;
    let timeoutSec = Number(this._data.getValue('timeout'));
    if (!Number.isFinite(timeoutSec) || timeoutSec <= 0) {
      timeoutSec = DEFAULT_WAIT_TIMEOUT_S;
    }
    this._waitTimer = setTimeout(() => {
      this._waitTimer = null;
      this._waitTimedOut = true;
      this._waitActive = false;
      this._data?._queueFunction();
    }, timeoutSec * 1000);
  }

  onCall(val: any): boolean {
    if (Event.check(val) === EventType.TRIGGER) {
      this._clearWaitTimer();
      this._waitTimedOut = false;
      this._lastMismatch = undefined;
      if (this._waitMatch) {
        this._waitActive = true;
      }
      this.changeTestState(TestState.RUNNING);
      this._data.deleteValue('@b-style');

      if (this._data._sync) {
        if (this._calledSync && !this._alwaysMatch && !this._waitMatch) {
          // in sync mode, match once must match the first test, and after that any trigger would be ignored
          return false;
        }
        this._calledSync = true;
        // called as sync block, but still put into queue instead of running at once
        this._data._queueFunction();
        return false;
      }
    }

    return super.onCall(val);
  }

  inputChanged(input: BlockIO, val: any): boolean {
    if (input._name === 'matchMode') {
      this._alwaysMatch = val === 'always-match';
      this._waitMatch = val === 'wait-match';
      if (!this._waitMatch) {
        this._clearWaitTimer();
        this._waitActive = false;
        this._waitTimedOut = false;
      }
    }
    if (this._waitMatch && this._waitActive && !this._waitTimedOut && this._state === TestState.RUNNING) {
      this._data?._queueFunction();
      return false;
    }
    if (this._data?._sync && !this._calledSync) {
      return false;
    }
    if (this._state === TestState.PASSED && !this._alwaysMatch) {
      return false;
    }
    return true;
  }

  changeTestState(state: TestState, failure?: TestFailure | null) {
    if (state !== this._state || failure) {
      this._state = state;
      this.notifyParent(failure);
    }
  }

  notifyParent(failure?: TestFailure | null) {
    const testCase = FlowTestCase.fromBlock(this._data);
    if (testCase) {
      testCase.updateTestState(this._data, this._state, failure);
    }
  }

  private _buildWaitFailure(testCase: FlowTestCase | null): TestFailure {
    const relPath = testCase ? getRelativeBlockPath(testCase, this._data) : this._data._prop._name;
    let timeoutSec = Number(this._data.getValue('timeout'));
    if (!Number.isFinite(timeoutSec) || timeoutSec <= 0) {
      timeoutSec = DEFAULT_WAIT_TIMEOUT_S;
    }
    if (this._lastMismatch) {
      const {index, expect, actual, incomplete} = this._lastMismatch;
      if (incomplete) {
        return {
          blockPath: `${relPath}[${index}]`,
          message: `${relPath}[${index}]: expected ${formatTestValue(expect)}, actual undefined (timed out after ${timeoutSec}s)`,
          expected: expect,
          actual: undefined,
        };
      }
      return {
        blockPath: `${relPath}[${index}]`,
        message: `${relPath}[${index}]: expected ${formatTestValue(expect)}, actual ${formatTestValue(actual)} (timed out after ${timeoutSec}s)`,
        expected: expect,
        actual,
      };
    }
    return {
      blockPath: relPath,
      message: `${relPath}: timed out after ${timeoutSec}s`,
    };
  }

  private _runWaitMatch(): any {
    const testCase = FlowTestCase.fromBlock(this._data);
    const compares = getInputsArray(this._data, '', 1, [EXPECT, ACTUAL]) as {
      expect: any;
      actual: any;
    }[];

    if (!this._waitTimedOut) {
      if (!this._waitActive) {
        if (this._data._runOnChange) {
          this._waitActive = true;
        } else {
          return NO_EMIT;
        }
      }
      this._startWaitTimer();

      let matched = compares.length > 0;
      let waitingForDefined = false;
      this._lastMismatch = undefined;

      for (let i = 0; i < compares.length; ++i) {
        const {expect, actual} = compares[i];
        if (actual === undefined && expect !== undefined) {
          matched = false;
          waitingForDefined = true;
          this._lastMismatch = {index: i, expect, actual, incomplete: true};
          break;
        }
        if (!deepEqual(actual, expect)) {
          matched = false;
          this._lastMismatch = {index: i, expect, actual};
          this._data.output(actual, `${FAULT}${i}`);
          break;
        }
      }

      if (matched) {
        this._clearWaitTimer();
        this._waitActive = false;
        this._lastMismatch = undefined;
        this.changeTestState(TestState.PASSED);
        this._data.output(true);
        updateObjectValue(this._data, '@b-style', {color: '4b2'});
        return undefined;
      }

      void waitingForDefined;
      this.changeTestState(TestState.RUNNING);
      return WAIT;
    }

    // Wait timed out
    this._clearWaitTimer();
    this._waitActive = false;
    const failure = this._buildWaitFailure(testCase);
    if (this._lastMismatch && !this._lastMismatch.incomplete) {
      this._data.output(this._lastMismatch.actual, `${FAULT}${this._lastMismatch.index}`);
    }
    this.changeTestState(TestState.FAILED, failure);
    this._data.output(false);
    updateObjectValue(this._data, '@b-style', {color: 'f44'});
    return NO_EMIT;
  }

  run(): any {
    if (this._waitMatch) {
      return this._runWaitMatch();
    }
    if (this._state === TestState.PASSED && !this._alwaysMatch) {
      return NO_EMIT;
    }
    const compares = getInputsArray(this._data, '', 1, [EXPECT, ACTUAL]) as {
      expect: any;
      actual: any;
    }[];
    let matched = compares.length > 0;
    let failure: TestFailure | null = null;
    const testCase = FlowTestCase.fromBlock(this._data);
    const relPath = testCase ? getRelativeBlockPath(testCase, this._data) : this._data._prop._name;

    for (let i = 0; i < compares.length; ++i) {
      const {expect, actual} = compares[i];
      if (actual === undefined) {
        // ignore when input is undefined
        return NO_EMIT;
      }
      if (!deepEqual(actual, expect)) {
        matched = false;
        this._data.output(actual, `${FAULT}${i}`);
        failure = {
          blockPath: `${relPath}[${i}]`,
          message: `${relPath}[${i}]: expected ${formatTestValue(expect)}, actual ${formatTestValue(actual)}`,
          expected: expect,
          actual,
        };
        break;
      }
    }
    this.changeTestState(matched ? TestState.PASSED : TestState.FAILED, failure);
    this._data.output(matched);

    if (matched) {
      updateObjectValue(this._data, '@b-style', {color: '4b2'});
    } else {
      updateObjectValue(this._data, '@b-style', {color: 'f44'});
      return NO_EMIT;
    }
  }

  cancel(reason: EventType, _mode: BlockMode): boolean {
    this._clearWaitTimer();
    if (reason !== EventType.VOID) {
      this._waitActive = false;
    }
    this._waitTimedOut = false;
    return true;
  }

  cleanup(): void {
    this._clearWaitTimer();
    this._waitActive = false;
    this._waitTimedOut = false;
    this._lastMismatch = undefined;
    this._data.deleteValue('@b-style');
    this.changeTestState(TestState.REMOVED);
  }

  destroy(): void {
    this._clearWaitTimer();
    super.destroy();
  }
}

const API = {
  commands: {
    copyFromActual: (block: Block, params: {[key: string]: any; property?: string}, readonly: boolean) => {
      if (readonly) return;
      const property = params?.property;
      if (typeof property === 'string' && property.startsWith(EXPECT)) {
        const copyFrom = block.getProperty(`${ACTUAL}${property.substring(EXPECT.length)}`, false);
        if (copyFrom) {
          block.getProperty(property).setValue(convertActual(copyFrom._value));
        }
      }
    },
  },
};

globalFunctions.addFactory(
  AssertFunction,
  {
    name: 'assert',
    priority: 2,
    mode: 'onChange',
    properties: [
      {
        name: '',
        type: 'group',
        defaultLen: 1,
        properties: [
          {name: ACTUAL, type: 'any', pinned: true},
          {
            name: EXPECT,
            type: 'any',
            pinned: true,
            commands: {copyFromActual: {parameters: []}},
          },
          {name: FAULT, type: 'any', readonly: true},
        ],
      },
      {
        name: 'matchMode',
        type: 'radio-button',
        options: ['match-once', 'always-match', 'wait-match'],
        default: 'match-once',
      },
      {name: 'timeout', type: 'number', default: DEFAULT_WAIT_TIMEOUT_S, min: 0.01, unit: 's'},
      {name: '#output', type: 'toggle', readonly: true, pinned: false},
    ],
    dynamicStyle: true,
  },
  'test',
  API
);
