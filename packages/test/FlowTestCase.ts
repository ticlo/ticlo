import {
  Block,
  BlockIO,
  BlockProperty,
  BlockTestState,
  BlockTestStatus,
  DataMap,
  DateTime,
  deepEqual,
  encodeDisplay,
  ErrorEvent,
  Flow,
  getInputsArray,
} from '@ticlo/core';
import {BlockConstConfig, ConstTypeConfig} from '@ticlo/core/block/BlockConfigs.ts';
import {FlowConfigGenerators} from '@ticlo/core/block/FlowConfigs.ts';
import {BlockConfig} from '@ticlo/core/block/BlockProperty.ts';
import {FlowState} from '@ticlo/core/block/Flow.ts';
import {
  BrowserTestHost,
  getRelativeBlockPath,
  setBlockTestStatus,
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
      const next = flow._parent?._flow;
      if (!next || next === flow) {
        break;
      }
      flow = next;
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
  private _styledBlocks = new Set<Block>();
  private _dirty = false;
  private _savedSnapshot = new Map<BlockProperty, unknown>();
  private _mutatedSaved = new Map<BlockProperty, {before: unknown; after: unknown}>();

  private _captureSavedSnapshot(container: Block) {
    for (const [name, prop] of container._props) {
      if (container === this && (name === '#disabled' || name === '#functions')) {
        continue;
      }
      if (name === '#secret' || name === '@b-test') {
        continue;
      }
      if (prop instanceof BlockConstConfig) {
        continue;
      }
      const val = prop._value;
      if (val instanceof Block && val._prop === prop) {
        if (prop._saved === val && !(val instanceof Flow)) {
          this._captureSavedSnapshot(val);
        }
        continue;
      }
      if (!prop.isBound()) {
        this._savedSnapshot.set(prop, prop._saved);
      }
    }
  }

  private _finalizeSavedSnapshot() {
    if (this._savedSnapshot.size === 0) {
      return;
    }
    for (const [prop, before] of this._savedSnapshot) {
      if (!prop.isDestroyed() && !Object.is(prop._saved, before)) {
        this._mutatedSaved.set(prop, {before, after: prop._saved});
      }
    }
    this._savedSnapshot.clear();
  }

  private _resetBlockRuntimeState(container: Block) {
    for (const [name, prop] of container._props) {
      if (container === this && (name === '#disabled' || name === '#functions')) {
        continue;
      }
      if (name === '#secret' || name === '@b-test') {
        continue;
      }
      if (prop instanceof BlockConstConfig) {
        continue;
      }
      const val = prop._value;
      if (val instanceof Block && val._prop === prop && prop._saved === val) {
        if (!(val instanceof Flow)) {
          this._resetBlockRuntimeState(val);
        }
        continue;
      }
      prop.revertUpdate();
    }
  }

  resetRuntimeState() {
    this._finalizeSavedSnapshot();
    this.updateValue('#disabled', true);
    if (this._mutatedSaved.size > 0) {
      for (const [prop, {before, after}] of this._mutatedSaved) {
        if (!prop.isDestroyed() && Object.is(prop._saved, after)) {
          prop.setValue(before);
        }
      }
      this._mutatedSaved.clear();
    }
    this._resetBlockRuntimeState(this);
    this._dirty = false;
  }

  private _clearTestStatus() {
    for (const block of this._styledBlocks) {
      if (!block._destroyed) {
        block.deleteValue('@b-test');
      }
    }
    this._styledBlocks.clear();
    if (!this._destroyed) {
      this.deleteValue('@b-test');
    }
  }

  private _syncTestStatus(finished: boolean) {
    if (this._destroyed) return;
    const nextStyled = new Set<Block>();
    const ancestors = new Map<Block, {passed: number; failed: number; waiting: number}>();
    let totalPassed = 0;
    let totalFailed = 0;
    let totalWaiting = 0;

    for (const [block, state] of this.results) {
      if (block._destroyed) {
        this.results.delete(block);
        this.failures.delete(block);
        continue;
      }
      let leafStatus: BlockTestStatus | null = null;
      let isPassed = false;
      let isFailed = false;
      let isWaiting = false;

      switch (state) {
        case TestState.PASSED:
          isPassed = true;
          ++totalPassed;
          leafStatus = {state: 'passed'};
          break;
        case TestState.FAILED:
          isFailed = true;
          ++totalFailed;
          leafStatus = {state: 'failed'};
          break;
        case TestState.RUNNING:
          isWaiting = true;
          ++totalWaiting;
          leafStatus = {state: this._timeouted ? 'failed' : 'running'};
          break;
        case TestState.NEW:
          isWaiting = true;
          ++totalWaiting;
          if (this._timeouted) {
            leafStatus = {state: 'failed'};
          }
          break;
        default:
          continue;
      }

      if (leafStatus) {
        setBlockTestStatus(block, leafStatus);
        nextStyled.add(block);
      }

      let anc: Block | null | undefined = block._parent;
      while (anc && anc !== this) {
        if (!anc._destroyed) {
          let counts = ancestors.get(anc);
          if (!counts) {
            counts = {passed: 0, failed: 0, waiting: 0};
            ancestors.set(anc, counts);
          }
          if (isPassed) ++counts.passed;
          else if (isFailed) ++counts.failed;
          else if (isWaiting) ++counts.waiting;
        }
        anc = anc._parent;
      }
    }

    for (const [anc, counts] of ancestors) {
      const total = counts.passed + counts.failed + counts.waiting;
      const state: BlockTestState =
        counts.failed > 0 || (this._timeouted && counts.waiting > 0)
          ? 'failed'
          : counts.waiting > 0
            ? 'running'
            : 'passed';
      setBlockTestStatus(anc, {state, passed: counts.passed, total});
      nextStyled.add(anc);
    }

    for (const prev of this._styledBlocks) {
      if (!nextStyled.has(prev) && !prev._destroyed) {
        prev.deleteValue('@b-test');
      }
    }
    this._styledBlocks = nextStyled;

    const total = totalPassed + totalFailed + totalWaiting;
    const hasFailure = totalFailed > 0 || this.externalFailures.length > 0;
    const selfState: BlockTestState = finished
      ? hasFailure || this._timeouted
        ? 'failed'
        : 'passed'
      : hasFailure
        ? 'failed'
        : 'running';
    setBlockTestStatus(this, total > 0 ? {state: selfState, passed: totalPassed, total} : {state: selfState});
  }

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
    if (this._dirty || this._mutatedSaved.size > 0 || this._savedSnapshot.size > 0) {
      this.resetRuntimeState();
    }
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
    this._clearTestStatus();
    this._collectTestBlocks(this);
    this._startedAt = Date.now();
    if (this.timeoutMs > 0) {
      this._timeout = setTimeout(this.onTimeout, this.timeoutMs);
    }
    this._syncTestStatus(false);
    this._savedSnapshot.clear();
    this._captureSavedSnapshot(this);
    this._dirty = true;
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
    this._finalizeSavedSnapshot();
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
    this._dirty = false;
    this._savedSnapshot.clear();
    this._mutatedSaved.clear();
    this.results.clear();
    this.failures.clear();
    this.externalFailures = [];
    this._clearTestStatus();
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
      if (!this._stopped && !this._destroyed) {
        if (!testBlock._destroyed) {
          testBlock.deleteValue('@b-test');
        }
        this._styledBlocks.delete(testBlock);
        if (!this._pending) {
          this._pending = setTimeout(this.queueFunction, 0);
        }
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
    if (this._stopped || this._disabled || this._destroyed) {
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
      if (this._findWaitingBlock(this) || waiting > 0) {
        this._syncTestStatus(false);
        return;
      }
    }
    this.clearTimeout();
    this._finalizeSavedSnapshot();
    this._syncTestStatus(true);

    if (hasFailure || this._timeouted) {
      this.testParent?.updateTestState(this, TestState.FAILED);
      this.onFailed?.(this);
    } else {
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
    this._savedSnapshot.clear();
    this._mutatedSaved.clear();
    if (this._runResolver) {
      const resolver = this._runResolver;
      this._runResolver = undefined;
      resolver(this._buildResult(false, true));
    }
    this.testParent?.updateTestState(this, TestState.REMOVED);
    super.destroy();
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
            if (!deepEqual(actual, expect)) {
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
            if (compares[i].actual === undefined && compares[i].expect !== undefined) {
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
