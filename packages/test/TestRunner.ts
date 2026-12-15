import {Block, FlowFolder} from '@ticlo/core';
import {Resolver} from '@ticlo/core/block/Resolver.ts';
import {FlowTestCase} from './FlowTestCase.ts';
import {FlowTestGroup} from './FlowTestGroup.ts';
import type {TestResult} from './Interface.ts';

interface TestTask {
  target: FlowTestCase | FlowFolder;
  processed?: boolean;
}

export interface TestRunnerCallbacks {
  onTestStart?: (testCase: FlowTestCase) => void | Promise<void>;
  onTestDone?: (testCase: FlowTestCase, result: TestResult) => void | Promise<void>;
  onProgress?: (stats: {passed: number; failed: number; total: number}) => void;
}

export function normalizeTestFilter(raw: string): string {
  let s = raw.trim().replaceAll('\\', '/');
  if (!s) return '';
  if (s.startsWith('./')) {
    s = s.slice(2);
  }
  if (s.includes('/') || s.endsWith('.ticlo')) {
    if (s.endsWith('.ticlo')) {
      s = s.slice(0, -6);
    }
    s = s.replace(/(^|\/)tests\//, '$1');
    if (s.startsWith('packages/')) {
      s = s.slice('packages/'.length);
    }
    s = s.replaceAll('/', '.');
  }
  if (s.startsWith('tests.')) {
    s = s.slice('tests.'.length);
  } else if (s.startsWith('+unit-tests.')) {
    s = s.slice('+unit-tests.'.length);
  }
  return s;
}

export function matchTestFilter(displayPath: string, rawFilter: string): boolean {
  const f = normalizeTestFilter(rawFilter);
  if (!f) return false;
  if (f.includes('*')) {
    const escaped = f.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*');
    const regex = new RegExp(`^${escaped}$`);
    if (regex.test(displayPath)) {
      return true;
    }
    if (!f.includes('.')) {
      const lastDot = displayPath.lastIndexOf('.');
      const leaf = lastDot >= 0 ? displayPath.slice(lastDot + 1) : displayPath;
      return regex.test(leaf);
    }
    return false;
  }
  return displayPath === f || displayPath.startsWith(`${f}.`) || displayPath.endsWith(`.${f}`);
}

export class TestRunner {
  stack: TestTask[];
  passed = 0;
  failed = 0;
  failedTests: string[] = [];
  readonly filters: string[];
  private stopped = false;
  private rootPrefix: string;

  constructor(
    public readonly rootGroup: FlowFolder,
    public onDone?: () => void,
    public allowEditing: boolean = false,
    filters?: string[],
    public callbacks?: TestRunnerCallbacks
  ) {
    this.stack = [{target: rootGroup, processed: false}];
    this.filters = filters?.filter(Boolean) ?? [];
    const rootFull = rootGroup.getFullPath();
    this.rootPrefix = rootFull ? `${rootFull}.` : '';
  }

  getLastTask() {
    if (this.stack.length) {
      return this.stack.at(-1);
    }
    return null;
  }

  printSummary() {
    if (this.filters.length > 0 && this.passed + this.failed === 0) {
      console.error(`no tests matched filter: ${this.filters.join(', ')}`);
      return;
    }
    if (this.failed) {
      console.log(`done ${this.passed} / ${this.passed + this.failed}, ${this.failed} failed`);
      console.error('failed tests:');
      for (const name of this.failedTests) {
        console.error(`  ${name}`);
      }
    } else {
      console.log(`done ${this.passed} / ${this.passed}`);
    }
  }

  getDisplayPath(block: Block) {
    const full = block.getFullPath();
    if (this.rootPrefix && full.startsWith(this.rootPrefix)) {
      return full.slice(this.rootPrefix.length);
    }
    if (full.startsWith('tests.')) {
      return full.slice('tests.'.length);
    }
    if (full.startsWith('+unit-tests.')) {
      return full.slice('+unit-tests.'.length);
    }
    return full;
  }

  stop() {
    this.stopped = true;
    const lastTask = this.getLastTask();
    if (lastTask?.target instanceof FlowTestCase) {
      lastTask.target.stop();
    }
    this.stack.length = 0;
  }

  onPassed = (testCase: FlowTestCase) => {
    const lastTask = this.getLastTask();
    if (lastTask?.target === testCase && !this.stopped) {
      const displayPath = this.getDisplayPath(testCase);
      ++this.passed;
      this.stack.pop();
      console.log(`test passed: ${displayPath}`);
      const doneRet = this.callbacks?.onTestDone?.(testCase, {
        flowPath: testCase.getFullPath(),
        passed: true,
        timedOut: false,
        durationMs: testCase._startedAt ? Date.now() - testCase._startedAt : 0,
        failures: [],
        details: [],
      });
      const finish = (asyncMode: boolean) => {
        if (this.stopped) return;
        this.callbacks?.onProgress?.({passed: this.passed, failed: this.failed, total: this.passed + this.failed});
        lastTask.target.updateValue('#disabled', true);
        if (asyncMode) {
          setTimeout(this.run, 0);
        } else {
          Resolver.callLater(this.run);
        }
      };
      if (doneRet && typeof (doneRet as Promise<void>).then === 'function') {
        void (doneRet as Promise<void>).finally(() => finish(true));
      } else {
        finish(false);
      }
    } else if (!this.allowEditing && !this.stopped) {
      console.error(`unexpected test passed event: ${this.getDisplayPath(testCase)}`);
    }
  };

  onFailed = (testCase: FlowTestCase) => {
    const lastTask = this.getLastTask();
    if (lastTask?.target === testCase && !this.stopped) {
      const displayPath = this.getDisplayPath(testCase);
      const failures = testCase.getFailures();
      const details = failures.map((f) => f.message);
      ++this.failed;
      this.failedTests.push(displayPath);
      this.stack.pop();
      console.error(`test failed: ${displayPath}`);
      for (const detail of details) {
        console.error(`  ${detail}`);
      }
      const doneRet = this.callbacks?.onTestDone?.(testCase, {
        flowPath: testCase.getFullPath(),
        passed: false,
        timedOut: testCase._timeouted,
        durationMs: testCase._startedAt ? Date.now() - testCase._startedAt : 0,
        failures,
        details,
      });
      const finish = (asyncMode: boolean) => {
        if (this.stopped) return;
        this.callbacks?.onProgress?.({passed: this.passed, failed: this.failed, total: this.passed + this.failed});
        lastTask.target.updateValue('#disabled', true);
        if (asyncMode) {
          setTimeout(this.run, 0);
        } else {
          Resolver.callLater(this.run);
        }
      };
      if (doneRet && typeof (doneRet as Promise<void>).then === 'function') {
        void (doneRet as Promise<void>).finally(() => finish(true));
      } else {
        finish(false);
      }
    } else if (!this.allowEditing && !this.stopped) {
      console.error(`unexpected test failed event: ${this.getDisplayPath(testCase)}`);
    }
  };

  run = () => {
    if (this.stopped) {
      this.onDone?.();
      return;
    }
    let lastTask: TestTask;
    while ((lastTask = this.getLastTask())) {
      const {target, processed} = lastTask;
      if (target instanceof FlowTestCase) {
        const startRet = this.callbacks?.onTestStart?.(target);
        if (startRet && typeof (startRet as Promise<void>).then === 'function') {
          void (startRet as Promise<void>).then(() => {
            if (!this.stopped && this.getLastTask()?.target === target) {
              target.start(this.onPassed, this.onFailed);
            }
          });
        } else {
          target.start(this.onPassed, this.onFailed);
        }
        return;
      } else if (target instanceof FlowFolder) {
        if (processed) {
          this.stack.pop();
        } else {
          const groups: FlowFolder[] = [];
          const testcases: FlowTestCase[] = [];
          target.forEach((_field: string, value: unknown) => {
            if (value instanceof FlowTestCase) {
              if (
                this.filters.length === 0 ||
                this.filters.some((f) => matchTestFilter(this.getDisplayPath(value), f))
              ) {
                testcases.push(value);
              }
            } else if (value instanceof FlowTestGroup || value instanceof FlowFolder) {
              groups.push(value);
            }
          });
          for (const group of groups.sort((a, b) => a.getName().localeCompare(b.getName())).reverse()) {
            this.stack.push({target: group, processed: false});
          }
          for (const testcase of testcases.sort((a, b) => a.getName().localeCompare(b.getName())).reverse()) {
            this.stack.push({target: testcase, processed: false});
          }
          lastTask.processed = true;
        }
      }
    }
    this.printSummary();
    this.onDone?.();
  };
}
