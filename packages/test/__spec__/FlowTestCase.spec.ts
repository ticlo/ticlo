import {afterEach, describe, expect, it, vi} from 'vitest';
import {DateTime, Root} from '@ticlo/core';
import {FlowTestCase} from '../FlowTestCase.ts';
import {TestState} from '../Interface.ts';
import '../Assert.ts';

describe('FlowTestCase', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('resets a previous timeout when restarted', () => {
    const root = new Root();
    const testCase = new FlowTestCase(root, root.getProperty('case'), 0);
    testCase._timeouted = true;

    testCase.start();

    expect(testCase._timeouted).toBe(false);
    testCase.destroy();
    root.destroy();
  });

  it('does not start test cases from readonly commands', () => {
    const root = new Root();
    const testCase = new FlowTestCase(root, root.getProperty('case'), 0);
    try {
      const start = vi.spyOn(testCase, 'start');
      testCase.executeCommand('start', {}, true);
      expect(start).not.toHaveBeenCalled();
      testCase.executeCommand('start', {});
      expect(start).toHaveBeenCalledOnce();
    } finally {
      testCase.destroy();
      root.destroy();
    }
  });

  it('cancels a pending state update when destroyed', () => {
    vi.useFakeTimers();
    const root = new Root();
    const testCase = new FlowTestCase(root, root.getProperty('case'), 0);
    const queueSpy = vi.spyOn(testCase as any, '_queueFunction');
    testCase.updateTestState(root, TestState.RUNNING);

    testCase.destroy();
    vi.runAllTimers();

    expect(queueSpy).not.toHaveBeenCalled();
    root.destroy();
  });

  it('collects mismatch details for failed asserts', () => {
    const root = new Root();
    try {
      const testCase = new FlowTestCase(root, root.getProperty('case'), 0);
      testCase.load({
        '#is': '',
        'assert0': {
          '#is': 'test:assert',
          '[]': 1,
          'expect0': DateTime.invalid('unsupported zone'),
          'actual0': DateTime.fromISO('2000-01-01T00:00:00', {zone: 'UTC'}),
        },
      });
      const assertBlock = testCase.getValue('assert0') as any;
      testCase.results.set(assertBlock, TestState.FAILED);

      const details = testCase.getFailureDetails();
      expect(details).toEqual([
        expect.stringContaining('assert0[0]: expected DateTime.invalid("unsupported zone"), actual DateTime('),
      ]);
      testCase.destroy();
    } finally {
      root.destroy();
    }
  });

  it('collects timeout, incomplete assert, and waiting block details', () => {
    const root = new Root();
    try {
      const testCase = new FlowTestCase(root, root.getProperty('case'), 5000);
      testCase.load({
        '#is': '',
        'assert0': {
          '#is': 'test:assert',
          '[]': 2,
          'expect0': 1,
          'actual0': 1,
          'expect1': 2,
        },
        'blocker': {
          '#is': 'add',
        },
      });
      const assertBlock = testCase.getValue('assert0') as any;
      const blocker = testCase.getValue('blocker') as any;
      blocker._waiting = true;
      testCase.results.set(assertBlock, TestState.RUNNING);
      testCase._timeouted = true;

      const details = testCase.getFailureDetails();
      expect(details).toEqual([
        'timed out after 5000ms',
        'assert0: incomplete (actual1 undefined)',
        'waiting blocks: blocker',
      ]);
      testCase.destroy();
    } finally {
      root.destroy();
    }
  });

  it('aggregates @b-test status upward across nested ordinary blocks and clears removed entries', async () => {
    const root = new Root();
    try {
      const testCase = new FlowTestCase(root, root.getProperty('case'), 1000);
      testCase.load({
        '#is': '',
        '#main': {
          '#is': '',
          'childA': {
            '#is': '',
            'assertA': {
              '#is': 'test:assert',
              '#mode': 'onLoad',
              '[]': 1,
              'expect0': 1,
              'actual0': 1,
            },
          },
          'childB': {
            '#is': '',
            'assertB': {
              '#is': 'test:assert',
              '#mode': 'onCall',
              '[]': 1,
              'expect0': 2,
              'actual0': 2,
            },
          },
        },
      });

      const resultPromise = testCase.runCase();
      root.runAll();
      await new Promise((resolve) => setTimeout(resolve, 10));
      root.runAll();

      const main = testCase.getValue('#main') as any;
      const childA = main.getValue('childA') as any;
      const childB = main.getValue('childB') as any;
      const assertA = childA.getValue('assertA') as any;
      const assertB = childB.getValue('assertB') as any;

      expect(assertA.getValue('@b-test')).toEqual({state: 'passed'});
      expect(childA.getValue('@b-test')).toEqual({state: 'passed', passed: 1, total: 1});
      expect(childB.getValue('@b-test')).toEqual({state: 'running', passed: 0, total: 1});
      expect(main.getValue('@b-test')).toEqual({state: 'running', passed: 1, total: 2});
      expect(testCase.getValue('@b-test')).toEqual({state: 'running', passed: 1, total: 2});

      // Trigger failure on assertB -> childB, #main, and testCase reflect failed state
      assertB.updateValue('expect0', 99);
      assertB.updateValue('#call', true);
      root.runAll();

      const result = await resultPromise;
      expect(result.passed).toBe(false);
      expect(assertB.getValue('@b-test')).toEqual({state: 'failed'});
      expect(childB.getValue('@b-test')).toEqual({state: 'failed', passed: 0, total: 1});
      expect(main.getValue('@b-test')).toEqual({state: 'failed', passed: 1, total: 2});
      expect(testCase.getValue('@b-test')).toEqual({state: 'failed', passed: 1, total: 2});

      // Removing assertB clears @b-test on childB once case finishes
      const passPromise = testCase.runCase();
      childB.deleteValue('assertB');
      root.runAll();
      const passResult = await passPromise;
      expect(passResult.passed).toBe(true);
      expect(childB.getValue('@b-test')).toBeUndefined();
      expect(main.getValue('@b-test')).toEqual({state: 'passed', passed: 1, total: 1});
      expect(testCase.getValue('@b-test')).toEqual({state: 'passed', passed: 1, total: 1});

      testCase.destroy();
    } finally {
      root.destroy();
    }
  });

  it('resets runtime writes, setOutput overrides, and run-time saved mutations across re-runs while keeping post-run edits', async () => {
    const root = new Root();
    try {
      const testCase = new FlowTestCase(root, root.getProperty('case'), 1000);
      testCase.load({
        '#is': '',
        'target': {
          '#is': '',
          'checked': true,
          'savedText': 'initial',
        },
      });
      const target = testCase.getValue('target') as any;

      const run1 = testCase.runCase();
      root.runAll();
      // Simulate runtime writes during execution:
      // 1) unsaved updateValue, 2) setOutput override on saved prop, 3) runtime setValue mutation
      target.updateValue('runtimeFlag', true);
      target.getProperty('checked').setOutput(false);
      target.getProperty('savedText').setValue('mutated-in-run');
      expect((await run1).passed).toBe(true);

      // Simulate a manual user edit after the run finished on a different property
      target.getProperty('checked').setValue(false);

      testCase.resetRuntimeState();
      expect(target.getValue('runtimeFlag')).toBeUndefined();
      // savedText was mutated during the run, so it reverts to 'initial'
      expect(target.getValue('savedText')).toBe('initial');
      expect(target.getProperty('savedText')._saved).toBe('initial');
      // checked was manually edited after the run finished, so that post-run edit is preserved
      expect(target.getValue('checked')).toBe(false);
      expect(target.getProperty('checked')._saved).toBe(false);

      // Re-run after restoring checked=true and simulating another setOutput(false)
      target.getProperty('checked').setValue(true);
      const run2 = testCase.runCase();
      root.runAll();
      target.getProperty('checked').setOutput(false);
      expect((await run2).passed).toBe(true);

      testCase.resetRuntimeState();
      expect(target.getValue('checked')).toBe(true);

      testCase.destroy();
    } finally {
      root.destroy();
    }
  });
});
