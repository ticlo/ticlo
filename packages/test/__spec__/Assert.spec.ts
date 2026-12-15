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
});
