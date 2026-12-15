import {
  Block,
  BlockIO,
  BlockProperty,
  DataMap,
  DateTime,
  deepEqual,
  encodeDisplay,
  ErrorEvent,
  Flow,
  getInputsArray,
} from '@ticlo/core';
import {ConstTypeConfig} from '@ticlo/core/block/BlockConfigs.ts';
import {FlowConfigGenerators} from '@ticlo/core/block/FlowConfigs.ts';
import {BlockConfig} from '@ticlo/core/block/BlockProperty.ts';
import {updateObjectValue} from '@ticlo/core/property-api/ObjectValue.ts';
import {FlowState} from '@ticlo/core/block/Flow.ts';
import {
  BrowserTestHost,
  getRelativeBlockPath,
  TEST_FUNCTION_IDS,
  TestFailure,
  TestResult,
  TestsRunner,
  TestState,
} from './Interface.ts';

const MAX_FORMAT_LEN = 300;

function truncateFormatted(str: string): string {
  return str.length > MAX_FORMAT_LEN ? `${str.slice(0, MAX_FORMAT_LEN - 3)}...` : str;
}

export function formatTestValue(val: unknown, depth = 0): string {
  if (val === undefined) {
    return 'undefined';
  }
  if (DateTime.isDateTime(val)) {
    if (val.isValid) {
      return `DateTime(${val.toISO()} [${val.zoneName}])`;
    }
    return `DateTime.invalid(${JSON.stringify(val.invalidReason)})`;
  }
  if (val instanceof ErrorEvent) {
    const detail = val.detail !== undefined ? `: ${formatTestValue(val.detail, depth + 1)}` : '';
    return `ErrorEvent(${val.type}${detail})`;
  }
  if (val instanceof Error) {
    return truncateFormatted(`${val.name}: ${val.message}`);
  }
  if (typeof val === 'string') {
    return truncateFormatted(JSON.stringify(val));
  }
  if (Array.isArray(val) && depth < 3) {
    return truncateFormatted(`[${val.map((v) => formatTestValue(v, depth + 1)).join(', ')}]`);
  }
  try {
    return truncateFormatted(encodeDisplay(val));
  } catch {
    return truncateFormatted(String(val));
  }
}

export const FlowTestConfigGenerators: {[key: string]: typeof BlockProperty} = {
  ...FlowConfigGenerators,
  '#is': ConstTypeConfig('flow:test-case'),
};

export class FlowTestCase extends Flow implements TestsRunner {
  constructor(
    parent: Block,
    property: BlockProperty,
    public timeoutMs: number,
    public testParent?: TestsRunner
  ) {
    super(parent, null, property);
  }

  static fromBlock(block: Block | null | undefined): FlowTestCase | null {
    let flow = block?._flow;
    while (flow) {
      if (flow instanceof FlowTestCase) {
        return flow;
      }
      flow = flow._parent?._flow;
    }
    return null;
  }

  browserHost?: BrowserTestHost;
  onStartRequested?: (testcase: FlowTestCase) => void;
  onPassed: (testcase: FlowTestCase) => void;
  onFailed: (testcase: FlowTestCase) => void;

  results = new Map<Block, TestState>();
  failures = new Map<Block, TestFailure>();
  externalFailures: TestFailure[] = [];

  _timeout: any;
  _timeouted = false;
  _pending: any = null;
  _startedAt = 0;
  private _runResolver?: (result: TestResult) => void;
  private _stopped = false;

  private _collectTestBlocks(container: Block) {
    container.forEach((_field: string, value: unknown, prop: BlockIO) => {
      if (value instanceof Block && value._prop === prop && !(value instanceof Flow)) {
        const funcId = value.getValue('#is');
        if (typeof funcId === 'string' && TEST_FUNCTION_IDS.has(funcId)) {
          if (!this.results.has(value)) {
            this.results.set(value, TestState.NEW);
          }
        }
        this._collectTestBlocks(value);
      }
    });
  }

  private _findWaitingBlock(container: Block): Block | undefined {
    let found: Block | undefined;
    container.forEach((_field: string, value: unknown, prop: BlockIO) => {
      if (found) return;
      if (value instanceof Block && value._prop === prop && !(value instanceof Flow)) {
        if (value._waiting) {
          found = value;
          return;
        }
        found = this._findWaitingBlock(value);
      }
    });
    return found;
  }

  private _collectWaitingBlockNames(container: Block, out: string[]) {
    container.forEach((_field: string, value: unknown, prop: BlockIO) => {
      if (value instanceof Block && value._prop === prop && !(value instanceof Flow)) {
        if (value._waiting) {
          out.push(getRelativeBlockPath(this, value));
        }
        this._collectWaitingBlockNames(value, out);
      }
    });
  }

  start(onPassed?: (testcase: FlowTestCase) => void, onFailed?: (testcase: FlowTestCase) => void) {
    // Set #disabled to true first to clear all the cache.
    this.updateValue('#disabled', true);
    this.onPassed = onPassed;
    this.onFailed = onFailed;
    this.clearTimeout();
    if (this._pending) {
      clearTimeout(this._pending);
      this._pending = null;
    }
    this._timeouted = false;
    this._stopped = false;
    this.failures.clear();
    this.externalFailures = [];
    this.results.clear();
    this._collectTestBlocks(this);
    this._startedAt = Date.now();
    if (this.timeoutMs > 0) {
      this._timeout = setTimeout(this.onTimeout, this.timeoutMs);
    }
    this.updateLabel('running');
    this.deleteValue('@b-style');
    // Clear #disabled to restart the test.
    this.updateValue('#disabled', undefined);
    if (this.results.size === 0 && !this._pending) {
      this._pending = setTimeout(this.queueFunction, 0);
    }
  }

  runCase(options?: {timeoutMs?: number}): Promise<TestResult> {
    if (this._runResolver) {
      const resolvePrev = this._runResolver;
      this._runResolver = undefined;
      resolvePrev(this._buildResult(false, true));
    }
    const prevTimeout = this.timeoutMs;
    if (options?.timeoutMs !== undefined) {
      this.timeoutMs = options.timeoutMs;
    }
    return new Promise<TestResult>((resolve) => {
      this._runResolver = (result) => {
        this.timeoutMs = prevTimeout;
        resolve(result);
      };
      this.start(
        () => {
          const resolver = this._runResolver;
          this._runResolver = undefined;
          resolver?.(this._buildResult(true, false));
        },
        () => {
          const resolver = this._runResolver;
          this._runResolver = undefined;
          resolver?.(this._buildResult(false, false));
        }
      );
    });
  }

  stop() {
    this._stopped = true;
    if (this._pending) {
      clearTimeout(this._pending);
      this._pending = null;
    }
    this.clearTimeout();
    this.updateValue('#disabled', true);
    if (this._runResolver) {
      const resolver = this._runResolver;
      this._runResolver = undefined;
      resolver(this._buildResult(false, true));
    }
  }

  failExternal(source: string, error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    this.externalFailures.push({blockPath: source, message});
    if (!this._pending) {
      this._pending = setTimeout(this.queueFunction, 0);
    }
  }

  load(
    src: DataMap,
    funcId?: string,
    applyChange?: (flow: Flow) => DataMap,
    onStateChange?: (flow: Flow, state: FlowState) => void
  ): boolean {
    this.results.clear();
    this.failures.clear();
    this.externalFailures = [];
    const loaded = super.load(src, funcId, applyChange, onStateChange);
    this._collectTestBlocks(this);
    return loaded;
  }

  _createConfig(field: string): BlockProperty {
    if (field in FlowTestConfigGenerators) {
      return new FlowTestConfigGenerators[field](this, field);
    } else {
      return new BlockConfig(this, field);
    }
  }

  updateTestState(testBlock: Block, result: TestState, failure?: TestFailure | null) {
    if (result === TestState.REMOVED) {
      this.results.delete(testBlock);
      this.failures.delete(testBlock);
      if (!this._pending) {
        this._pending = setTimeout(this.queueFunction, 0);
      }
      return;
    }
    const prevState = this.results.get(testBlock);
    this.results.set(testBlock, result);
    if (failure) {
      this.failures.set(testBlock, failure);
    } else if (result === TestState.PASSED || result === TestState.NEW || result === TestState.RUNNING) {
      this.failures.delete(testBlock);
    }
    if (prevState === result && !failure) {
      return;
    }
    if (!this._pending) {
      this._pending = setTimeout(this.queueFunction, 0);
    }
  }

  // bind _queueFunction with arrow function
  queueFunction = () => {
    this._pending = null;
    if (!this._disabled && !this._stopped) {
      this._queueFunction();
    }
  };

  getPriority(): number {
    if (this._controlPriority >= 0) {
      return this._controlPriority;
    }
    return 3;
  }

  run() {
    this._queueToRun = false;
    if (this._stopped || this._disabled) {
      return;
    }
    let passed = 0;
    let failed = 0;
    let waiting = 0;
    for (const [, state] of this.results) {
      switch (state) {
        case TestState.PASSED: {
          ++passed;
          break;
        }
        case TestState.FAILED: {
          ++failed;
          break;
        }
        case TestState.NEW:
        case TestState.RUNNING: {
          ++waiting;
          break;
        }
        default: {
          // void
        }
      }
    }
    const hasFailure = failed > 0 || this.externalFailures.length > 0;
    if (!this._timeouted && this.externalFailures.length === 0) {
      if (this._findWaitingBlock(this)) {
        return;
      }
      if (waiting > 0) {
        return;
      }
    }
    this.clearTimeout();

    if (hasFailure || this._timeouted) {
      updateObjectValue(this, '@b-style', {color: 'f44'});
      this.updateLabel('failed');
      this.testParent?.updateTestState(this, TestState.FAILED);
      this.onFailed?.(this);
    } else {
      updateObjectValue(this, '@b-style', {color: '4b2'});
      this.updateLabel('passed');
      this.testParent?.updateTestState(this, TestState.PASSED);
      this.onPassed?.(this);
    }
  }

  onTimeout = () => {
    this._timeout = null;
    this._timeouted = true;
    this._queueFunction();
  };

  clearTimeout() {
    if (this._timeout) {
      clearTimeout(this._timeout);
      this._timeout = null;
    }
  }

  destroy() {
    this._stopped = true;
    if (this._pending) {
      clearTimeout(this._pending);
      this._pending = null;
    }
    this.clearTimeout();
    if (this._runResolver) {
      const resolver = this._runResolver;
      this._runResolver = undefined;
      resolver(this._buildResult(false, true));
    }
    this.testParent?.updateTestState(this, TestState.REMOVED);
    super.destroy();
  }

  updateLabel(stat: string) {
    this.updateValue('#label', `${this._prop._name}-${stat}-#`);
  }

  getFailures(): TestFailure[] {
    const list: TestFailure[] = [...this.externalFailures];
    if (this._timeouted) {
      list.push({blockPath: '<flow>', message: `timed out after ${this.timeoutMs}ms`});
    }
    for (const [block, state] of this.results) {
      const relPath = getRelativeBlockPath(this, block);
      const recordedFailure = this.failures.get(block);
      if (state === TestState.FAILED) {
        if (recordedFailure) {
          list.push({...recordedFailure, blockPath: recordedFailure.blockPath || relPath});
          continue;
        }
        if (block.getValue('#is') === 'test:assert') {
          const compares = getInputsArray(block, '', 1, ['expect', 'actual']) as {
            expect: unknown;
            actual: unknown;
          }[];
          if (compares.length === 0) {
            list.push({blockPath: relPath, message: `${relPath}: no assertions configured`});
            continue;
          }
          let recorded = 0;
          for (let i = 0; i < compares.length; ++i) {
            const {expect, actual} = compares[i];
            if (actual !== undefined && !deepEqual(actual, expect)) {
              list.push({
                blockPath: `${relPath}[${i}]`,
                message: `${relPath}[${i}]: expected ${formatTestValue(expect)}, actual ${formatTestValue(actual)}`,
                expected: expect,
                actual,
              });
              ++recorded;
            }
          }
          if (recorded === 0) {
            for (let i = 0; i < compares.length; ++i) {
              const faultVal = block.getValue(`fault${i}`);
              if (faultVal !== undefined) {
                list.push({
                  blockPath: `${relPath}[${i}]`,
                  message: `${relPath}[${i}]: expected ${formatTestValue(compares[i].expect)}, actual ${formatTestValue(faultVal)}`,
                  expected: compares[i].expect,
                  actual: faultVal,
                });
                ++recorded;
              }
            }
          }
          if (recorded === 0) {
            list.push({blockPath: relPath, message: `${relPath}: assertion failed`});
          }
        } else {
          list.push({blockPath: relPath, message: `${relPath}: failed`});
        }
      } else if (this._timeouted && (state === TestState.NEW || state === TestState.RUNNING)) {
        if (block.getValue('#is') === 'test:assert') {
          const compares = getInputsArray(block, '', 1, ['expect', 'actual']) as {
            expect: unknown;
            actual: unknown;
          }[];
          const missing: number[] = [];
          for (let i = 0; i < compares.length; ++i) {
            if (compares[i].actual === undefined) {
              missing.push(i);
            }
          }
          if (missing.length > 0) {
            list.push({
              blockPath: relPath,
              message: `${relPath}: incomplete (${missing.map((i) => `actual${i}`).join(', ')} undefined)`,
            });
          } else {
            list.push({
              blockPath: relPath,
              message: `${relPath}: still ${state === TestState.NEW ? 'not run' : 'running'}`,
            });
          }
        } else {
          list.push({
            blockPath: relPath,
            message: `${relPath}: still ${state === TestState.NEW ? 'not run' : 'running'}`,
          });
        }
      }
    }
    if (this._timeouted) {
      const waitingNames: string[] = [];
      this._collectWaitingBlockNames(this, waitingNames);
      if (waitingNames.length > 0) {
        list.push({blockPath: '<waiting>', message: `waiting blocks: ${waitingNames.join(', ')}`});
      }
    }
    return list;
  }

  getFailureDetails(): string[] {
    return this.getFailures().map((f) => f.message);
  }

  private _buildResult(passed: boolean, stopped: boolean): TestResult {
    const failures = passed || stopped ? [] : this.getFailures();
    return {
      flowPath: this.getFullPath(),
      passed,
      timedOut: this._timeouted,
      stopped: stopped || undefined,
      durationMs: this._startedAt ? Date.now() - this._startedAt : 0,
      failures,
      details: failures.map((f) => f.message),
    };
  }

  executeCommand(command: string, params: DataMap, readonly = false): DataMap {
    if (readonly) return null;
    switch (command) {
      case 'start': {
        if (this.onStartRequested) {
          this.onStartRequested(this);
        } else {
          this.start();
        }
        break;
      }
    }
    return null;
  }
}
