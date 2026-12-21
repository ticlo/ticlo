import type {FlowFolder} from '@ticlo/core';
import {FlowState} from '@ticlo/core/block/Flow.ts';
import {FlowTestCase, TestRunner, type TestFailure, type TestResult} from '@ticlo/test';
import {waitForReactFlush} from '@ticlo/test/browser';

export interface BrowserTestFailureItem {
  flowPath: string;
  displayPath: string;
  failures: TestFailure[];
}

export interface BrowserTestSnapshot {
  activeCase: FlowTestCase | null;
  activePath: string | null;
  runKey: number;
  running: boolean;
  status: 'idle' | 'running' | 'passed' | 'failed';
  progress: {passed: number; failed: number; total: number};
  failures: BrowserTestFailureItem[];
}

export function formatDisplayPath(flowPath: string): string {
  if (flowPath.startsWith('+unit-tests.')) {
    return flowPath.slice('+unit-tests.'.length);
  }
  if (flowPath.startsWith('tests.')) {
    return flowPath.slice('tests.'.length);
  }
  return flowPath;
}

export class BrowserTestController {
  private readonly listeners = new Set<() => void>();
  private _activeCase: FlowTestCase | null = null;
  private _activePath: string | null = null;
  private _runKey = 0;
  private _running = false;
  private _status: BrowserTestSnapshot['status'] = 'idle';
  private _progress = {passed: 0, failed: 0, total: 0};
  private _failures: BrowserTestFailureItem[] = [];
  private _runner: TestRunner | null = null;
  private _switching = false;
  private _runSeq = 0;
  private _snapshot: BrowserTestSnapshot = {
    activeCase: null,
    activePath: null,
    runKey: 0,
    running: false,
    status: 'idle',
    progress: {passed: 0, failed: 0, total: 0},
    failures: [],
  };

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): BrowserTestSnapshot => {
    return this._snapshot;
  };

  private _emit() {
    this._snapshot = {
      activeCase: this._activeCase,
      activePath: this._activePath,
      runKey: this._runKey,
      running: this._running,
      status: this._status,
      progress: {...this._progress},
      failures: [...this._failures],
    };
    for (const listener of this.listeners) {
      listener();
    }
  }

  private _disableCase(testCase: FlowTestCase | null) {
    if (testCase && !testCase.isDestroyed()) {
      testCase.stop();
    }
  }

  private _stopRunner() {
    if (this._runner) {
      const runner = this._runner;
      this._runner = null;
      runner.stop();
    }
  }

  onFlowStateChange(flow: FlowTestCase, state: FlowState): void {
    if (this._switching) {
      return;
    }
    if (this._runner && flow === this._activeCase) {
      return;
    }
    if (state === FlowState.enabled) {
      this._switching = true;
      try {
        this._runSeq++;
        this._stopRunner();
        if (this._activeCase && this._activeCase !== flow) {
          this._disableCase(this._activeCase);
        }
        this._activeCase = flow;
        this._activePath = flow.getFullPath();
        this._runKey++;
        this._running = false;
        this._status = 'idle';
      } finally {
        this._switching = false;
      }
      this._emit();
    } else if (state === FlowState.disabled && flow === this._activeCase) {
      this._activeCase = null;
      this._activePath = null;
      this._emit();
    }
  }

  async runCase(testCase: FlowTestCase): Promise<TestResult | null> {
    const seq = ++this._runSeq;
    const wasEnabled = !testCase._disabled;
    this._switching = true;
    try {
      this._stopRunner();
      if (this._activeCase && this._activeCase !== testCase) {
        this._disableCase(this._activeCase);
      }
      testCase.stop();
      testCase.resetRuntimeState();
      if (wasEnabled) {
        this._activeCase = null;
        this._activePath = null;
      } else {
        this._activeCase = testCase;
        this._activePath = testCase.getFullPath();
        this._runKey++;
      }
      this._running = true;
      this._status = 'running';
      this._progress = {passed: 0, failed: 0, total: 1};
      this._failures = [];
      this._emit();
    } finally {
      this._switching = false;
    }

    await waitForReactFlush();
    if (seq !== this._runSeq || testCase.isDestroyed()) {
      return null;
    }

    if (wasEnabled) {
      this._switching = true;
      try {
        testCase.resetRuntimeState();
        this._activeCase = testCase;
        this._activePath = testCase.getFullPath();
        this._runKey++;
        this._emit();
      } finally {
        this._switching = false;
      }

      await waitForReactFlush();
      if (seq !== this._runSeq || this._activeCase !== testCase || testCase.isDestroyed()) {
        return null;
      }
    } else if (this._activeCase !== testCase) {
      return null;
    }

    this._switching = true;
    let runPromise: Promise<TestResult>;
    try {
      runPromise = testCase.runCase();
    } finally {
      this._switching = false;
    }

    const result = await runPromise;
    if (seq !== this._runSeq || result.stopped) {
      return result;
    }

    const flowPath = testCase.getFullPath();
    this._running = false;
    this._status = result.passed ? 'passed' : 'failed';
    this._progress = {
      passed: result.passed ? 1 : 0,
      failed: result.passed ? 0 : 1,
      total: 1,
    };
    this._failures = result.passed
      ? []
      : [{flowPath, displayPath: formatDisplayPath(flowPath), failures: result.failures}];
    this._emit();
    return result;
  }

  runGroup(folder: FlowFolder, onDone?: () => void): void {
    const seq = ++this._runSeq;
    this._switching = true;
    try {
      this._stopRunner();
      this._disableCase(this._activeCase);
      this._activeCase = null;
      this._activePath = null;
      this._running = true;
      this._status = 'running';
      this._progress = {passed: 0, failed: 0, total: 0};
      this._failures = [];
      this._emit();
    } finally {
      this._switching = false;
    }

    const runner = new TestRunner(
      folder,
      () => {
        if (this._runner === runner) {
          this._runner = null;
        }
        if (seq === this._runSeq) {
          this._switching = true;
          try {
            this._disableCase(this._activeCase);
            this._activeCase = null;
            this._activePath = null;
            this._running = false;
            this._status = this._failures.length > 0 ? 'failed' : 'passed';
          } finally {
            this._switching = false;
          }
          this._emit();
        }
        onDone?.();
      },
      false,
      undefined,
      {
        onTestStart: async (tc) => {
          if (seq !== this._runSeq || this._runner !== runner) return;
          this._switching = true;
          try {
            if (this._activeCase && this._activeCase !== tc) {
              this._disableCase(this._activeCase);
            }
            tc.resetRuntimeState();
            this._activeCase = tc;
            this._activePath = tc.getFullPath();
            this._runKey++;
            this._emit();
          } finally {
            this._switching = false;
          }
          await waitForReactFlush();
        },
        onTestDone: (tc, result) => {
          if (seq !== this._runSeq || this._runner !== runner) return;
          if (!result.passed) {
            const flowPath = tc.getFullPath();
            this._failures = [
              ...this._failures,
              {flowPath, displayPath: formatDisplayPath(flowPath), failures: result.failures},
            ];
            this._emit();
          }
        },
        onProgress: (stats) => {
          if (seq !== this._runSeq || this._runner !== runner) return;
          this._progress = stats;
          this._emit();
        },
      }
    );
    this._runner = runner;
    runner.run();
  }

  stop(): void {
    this._runSeq++;
    this._switching = true;
    try {
      this._stopRunner();
      this._disableCase(this._activeCase);
      this._activeCase = null;
      this._activePath = null;
      this._running = false;
      if (this._status === 'running') {
        this._status = 'idle';
      }
    } finally {
      this._switching = false;
    }
    this._emit();
  }
}
