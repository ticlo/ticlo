import {afterEach, describe, expect, it, vi} from 'vitest';
import {AssertFunction} from '../Assert.ts';
import {FlowTestCase} from '../FlowTestCase.ts';
import {TestState} from '../Interface.ts';
import {Root} from '@ticlo/core';
import '../index.ts';

describe('AssertFunction', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('distinguishes match-once from always-match', () => {
    const fn = new AssertFunction({_sync: false} as any);

    fn.inputChanged({_name: 'matchMode', _value: 'match-once'} as any, 'match-once');
    expect(fn._alwaysMatch).toBe(false);

    fn.inputChanged({_name: 'matchMode', _value: 'always-match'} as any, 'always-match');
    expect(fn._alwaysMatch).toBe(true);
  });

  it('skips copying actual values in readonly property commands', () => {
    const root = new Root();
    try {
      const block = root.createBlock('assert');
      block._load({'#is': 'test:assert', 'expect0': 1, 'actual0': 2});
      block.executeCommand('copyFromActual', {property: 'expect0'}, true);
      expect(block.getValue('expect0')).toBe(1);
      block.executeCommand('copyFromActual', {property: 'expect0'});
      expect(block.getValue('expect0')).toBe(2);
    } finally {
      root.destroy();
    }
  });

  it('starts wait-match timeout only when #call triggers in onCall mode', async () => {
    vi.useFakeTimers();
    const root = new Root();
    try {
      const testCase = new FlowTestCase(root, root.getProperty('case'), 10000);
      testCase.load({
        '#is': '',
        'assert0': {
          '#is': 'test:assert',
          '#mode': 'onCall',
          'matchMode': 'wait-match',
          'timeout': 0.2,
          'actual0': 0,
          'expect0': 1,
        },
      });
      const assertBlock = testCase.getValue('assert0') as any;

      // Idle time before #call must NOT consume wait-match's local 200ms timeout
      await vi.advanceTimersByTimeAsync(500);
      expect(testCase.results.get(assertBlock)).toBe(TestState.NEW);

      // Now trigger #call
      assertBlock.updateValue('#call', true);
      root.runAll();
      expect(testCase.results.get(assertBlock)).toBe(TestState.RUNNING);

      // Advance 150ms (still within 200ms from #call) and update actual0 -> 1
      await vi.advanceTimersByTimeAsync(150);
      expect(testCase.results.get(assertBlock)).toBe(TestState.RUNNING);

      assertBlock.updateValue('actual0', 1);
      root.runAll();
      expect(testCase.results.get(assertBlock)).toBe(TestState.PASSED);

      // Verify timeout failure path on another wait-match block
      const assertFail = testCase.createBlock('assertFail');
      assertFail._load({
        '#is': 'test:assert',
        '#mode': 'onCall',
        'matchMode': 'wait-match',
        'timeout': 0.1,
        'actual0': 'pending',
        'expect0': 'done',
      });
      assertFail.updateValue('#call', true);
      root.runAll();
      expect(testCase.results.get(assertFail)).toBe(TestState.RUNNING);

      await vi.advanceTimersByTimeAsync(110);
      root.runAll();
      expect(testCase.results.get(assertFail)).toBe(TestState.FAILED);
      expect(testCase.getFailureDetails().some((d) => d.includes('assertFail[0]'))).toBe(true);

      testCase.destroy();
    } finally {
      root.destroy();
    }
  });

  it('keeps wait-match active when re-called while waiting', async () => {
    vi.useFakeTimers();
    const root = new Root();
    try {
      const testCase = new FlowTestCase(root, root.getProperty('case'), 10000);
      testCase.load({
        '#is': '',
        'assert0': {
          '#is': 'test:assert',
          '#mode': 'onCall',
          'matchMode': 'wait-match',
          'timeout': 0.2,
          'actual0': 'initial',
          'expect0': 'target',
        },
        'assertTimeout': {
          '#is': 'test:assert',
          '#mode': 'onCall',
          'matchMode': 'wait-match',
          'timeout': 0.1,
          'actual0': 'initial',
          'expect0': 'never',
        },
      });
      const assertBlock = testCase.getValue('assert0') as any;
      const assertTimeout = testCase.getValue('assertTimeout') as any;

      // First #call puts both blocks into waiting state
      assertBlock.updateValue('#call', true);
      assertTimeout.updateValue('#call', true);
      root.runAll();
      expect(testCase.results.get(assertBlock)).toBe(TestState.RUNNING);
      expect(testCase.results.get(assertTimeout)).toBe(TestState.RUNNING);

      // Re-call while waiting (triggers Block._cancelFunction(EventType.VOID))
      await vi.advanceTimersByTimeAsync(50);
      assertBlock.updateValue('#call', {});
      assertTimeout.updateValue('#call', {});
      root.runAll();
      expect(testCase.results.get(assertBlock)).toBe(TestState.RUNNING);
      expect(testCase.results.get(assertTimeout)).toBe(TestState.RUNNING);

      // Timeout block should still time out cleanly after re-call
      await vi.advanceTimersByTimeAsync(110);
      root.runAll();
      expect(testCase.results.get(assertTimeout)).toBe(TestState.FAILED);
      expect(testCase.getFailureDetails().some((d) => d.includes('assertTimeout[0]'))).toBe(true);

      // Matching block should pass once actual0 matches (50ms + 110ms = 160ms < 200ms since re-call)
      assertBlock.updateValue('actual0', 'target');
      root.runAll();
      expect(testCase.results.get(assertBlock)).toBe(TestState.PASSED);

      testCase.destroy();
    } finally {
      root.destroy();
    }
  });

  it('compares undefined values directly for pass and fail outcomes', async () => {
    const root = new Root();
    try {
      const passCase = new FlowTestCase(root, root.getProperty('passCase'), 1000);
      passCase.load({
        '#is': '',
        'assertUndef': {
          '#is': 'test:assert',
          '#mode': 'onLoad',
          '[]': 1,
        },
      });
      const passPromise = passCase.runCase();
      root.runAll();
      const passResult = await passPromise;
      expect(passResult.passed).toBe(true);

      const failActualDefined = new FlowTestCase(root, root.getProperty('failActualDefined'), 1000);
      failActualDefined.load({
        '#is': '',
        'assert0': {
          '#is': 'test:assert',
          '#mode': 'onLoad',
          'actual0': 'unexpected',
        },
      });
      const failDefPromise = failActualDefined.runCase();
      root.runAll();
      const failDefResult = await failDefPromise;
      expect(failDefResult.passed).toBe(false);
      expect(failDefResult.details).toEqual(['assert0[0]: expected undefined, actual "unexpected"']);

      const failActualUndef = new FlowTestCase(root, root.getProperty('failActualUndef'), 1000);
      failActualUndef.load({
        '#is': '',
        'assert0': {
          '#is': 'test:assert',
          '#mode': 'onLoad',
          'expect0': 'value',
        },
      });
      const failUndefPromise = failActualUndef.runCase();
      root.runAll();
      const failUndefResult = await failUndefPromise;
      expect(failUndefResult.passed).toBe(false);
      expect(failUndefResult.details).toEqual(['assert0[0]: expected "value", actual undefined']);

      passCase.destroy();
      failActualDefined.destroy();
      failActualUndef.destroy();
    } finally {
      root.destroy();
    }
  });
});
