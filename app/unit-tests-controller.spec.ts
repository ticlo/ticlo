import {afterEach, describe, expect, it} from 'vitest';
import {Root, type BlockProperty} from '@ticlo/core';
import {FlowState} from '@ticlo/core/block/Flow.ts';
import '@ticlo/test';
import {FlowTestCase, FlowTestGroup} from '@ticlo/test';
import {BrowserTestController} from './unit-tests-controller.ts';

describe('BrowserTestController exclusivity', () => {
  const roots: Root[] = [];

  function setupTestGroup(controller: BrowserTestController) {
    const root = new Root();
    roots.push(root);
    const groupLoader = {
      createFolder: (_path: string, prop: BlockProperty) =>
        new FlowTestGroup(prop._block, prop, 2000, prop._block instanceof FlowTestGroup ? prop._block : null),
    };
    const group = root.addFlowFolder('tests', groupLoader) as FlowTestGroup;

    const addCase = (name: string, data: Record<string, unknown>) => {
      return root.addFlow(`tests.${name}`, data, {
        createFlow: (_path: string, prop: BlockProperty) => {
          const tc = new FlowTestCase(prop._block, prop, 2000, prop._block as FlowTestGroup);
          tc.updateValue('#disabled', true);
          return tc;
        },
        onStateChange: (flow, state) => {
          if (flow instanceof FlowTestCase) {
            controller.onFlowStateChange(flow, state);
          }
        },
      }) as FlowTestCase;
    };

    return {root, group, addCase};
  }

  afterEach(() => {
    while (roots.length > 0) {
      roots.pop()!.destroy();
    }
  });

  it('disables previous test flow immediately when another flow is enabled', () => {
    const controller = new BrowserTestController();
    const {addCase} = setupTestGroup(controller);

    const caseA = addCase('caseA', {'#is': '', 'a': 1});
    const caseB = addCase('caseB', {'#is': '', 'b': 2});

    caseA.updateValue('#disabled', undefined);
    expect(caseA._disabled).toBe(false);
    expect(controller.getSnapshot().activeCase).toBe(caseA);

    caseB.updateValue('#disabled', undefined);
    expect(caseA._disabled).toBe(true);
    expect(caseB._disabled).toBe(false);
    expect(controller.getSnapshot().activeCase).toBe(caseB);

    caseB.updateValue('#disabled', true);
    expect(controller.getSnapshot().activeCase).toBeNull();
  });

  it('disables previous active test when runCase starts another test and supports stop()', async () => {
    const controller = new BrowserTestController();
    const {addCase} = setupTestGroup(controller);

    const caseA = addCase('caseA', {
      '#is': '',
      'assert1': {'#is': 'test:assert', '#mode': 'onLoad', 'expect0': 1, 'actual0': 1},
    });
    const caseB = addCase('caseB', {
      '#is': '',
      'assert1': {'#is': 'test:assert', '#mode': 'onLoad', 'expect0': 2, 'actual0': 2},
    });

    const resA = await controller.runCase(caseA);
    expect(resA?.passed).toBe(true);
    expect(controller.getSnapshot().activeCase).toBe(caseA);
    expect(caseA._disabled).toBe(false);

    const resB = await controller.runCase(caseB);
    expect(resB?.passed).toBe(true);
    expect(caseA._disabled).toBe(true);
    expect(controller.getSnapshot().activeCase).toBe(caseB);

    controller.stop();
    expect(caseB._disabled).toBe(true);
    expect(controller.getSnapshot().activeCase).toBeNull();
  });

  it('runs group tests strictly sequentially with at most one active test at a time', async () => {
    const controller = new BrowserTestController();
    const {group, addCase} = setupTestGroup(controller);

    const caseA = addCase('caseA', {
      '#is': '',
      'assert1': {'#is': 'test:assert', '#mode': 'onLoad', 'expect0': 1, 'actual0': 1},
    });
    const caseB = addCase('caseB', {
      '#is': '',
      'assert1': {'#is': 'test:assert', '#mode': 'onLoad', 'expect0': 2, 'actual0': 3},
    });

    const seenActiveCounts: number[] = [];
    const unsub = controller.subscribe(() => {
      const enabledCount = [caseA, caseB].filter((c) => !c._disabled).length;
      seenActiveCounts.push(enabledCount);
    });

    await new Promise<void>((resolve) => {
      controller.runGroup(group, resolve);
    });
    unsub();

    expect(Math.max(...seenActiveCounts)).toBeLessThanOrEqual(1);
    const snap = controller.getSnapshot();
    expect(snap.running).toBe(false);
    expect(snap.activeCase).toBeNull();
    expect(snap.status).toBe('failed');
    expect(snap.progress).toEqual({passed: 1, failed: 1, total: 2});
    expect(snap.failures).toHaveLength(1);
    expect(snap.failures[0].displayPath).toBe('caseB');
    expect(snap.failures[0].failures[0].blockPath).toBe('assert1[0]');
  });
});
