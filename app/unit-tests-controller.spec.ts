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

  it('passes consecutive runGroup and runCase executions when flows use scheduler, select-worker, and set-state', async () => {
    const controller = new BrowserTestController();
    const {group, addCase} = setupTestGroup(controller);

    const schedCase = addCase('schedCase', {
      '#is': '',
      'sched': {'#is': 'scheduler', 'default': 'hello'},
      'assert': {'#is': 'test:assert', '~actual0': '##.sched.#output', 'expect0': 'hello'},
    });
    const workerCase = addCase('workerCase', {
      '#is': '',
      'sel': {'#is': 'select-worker', 'name': 'w2'},
      'w1': {'#is': 'worker', '~#call': '##.sel.#emit'},
      'w2': {'#is': 'worker', '~#call': '##.w1.#emit'},
      'assert': {
        '#is': 'test:assert',
        '[]': 2,
        '~actual0': '##.w1.#state',
        'expect0': 'disable',
        '~actual1': '##.w2.#state',
        'expect1': 'on',
      },
    });
    const stateCase = addCase('stateCase', {
      '#is': '',
      'host': {'#is': '', 'flag': 'init'},
      'assertInit': {'#is': 'test:assert', '#mode': 'onLoad', '~actual0': '##.host.flag', 'expect0': 'init'},
      'mutate': {
        '#is': 'set-state',
        '#mode': 'onCall',
        '[]': 2,
        '~#call': '##.assertInit.#emit',
        '~input0': '##.host.flag',
        'target0': 'dirty',
        '~input1': '##.host.extra',
        'target1': 'dirty-extra',
      },
      'assertDirty': {
        '#is': 'test:assert',
        '#mode': 'onCall',
        '[]': 2,
        '~#call': '##.mutate.#emit',
        '~actual0': '##.host.flag',
        'expect0': 'dirty',
        '~actual1': '##.host.extra',
        'expect1': 'dirty-extra',
      },
    });
    void schedCase;
    void workerCase;

    // Run 1
    await new Promise<void>((resolve) => controller.runGroup(group, resolve));
    expect(controller.getSnapshot().status).toBe('passed');
    expect(controller.getSnapshot().progress).toEqual({passed: 3, failed: 0, total: 3});

    // Run 2 on the same FlowTestCase instances
    await new Promise<void>((resolve) => controller.runGroup(group, resolve));
    expect(controller.getSnapshot().status).toBe('passed');
    expect(controller.getSnapshot().progress).toEqual({passed: 3, failed: 0, total: 3});

    // Consecutive runCase on the same case
    const r1 = await controller.runCase(stateCase);
    const r2 = await controller.runCase(stateCase);
    expect(r1?.passed).toBe(true);
    expect(r2?.passed).toBe(true);
    stateCase.resetRuntimeState();
    expect(stateCase.queryValue('host.flag')).toBe('init');
    expect(stateCase.queryValue('host.extra')).toBeUndefined();
  });

  it('disables an already-enabled flow and resets dirty runtime state before mounting and running in runCase', async () => {
    const controller = new BrowserTestController();
    const {addCase} = setupTestGroup(controller);

    const tc = addCase('enabledCase', {
      '#is': '',
      'host': {'#is': '', 'flag': 'init'},
      'assertInit': {'#is': 'test:assert', '#mode': 'onLoad', '~actual0': '##.host.flag', 'expect0': 'init'},
      'mutate': {
        '#is': 'set-state',
        '#mode': 'onCall',
        '~#call': '##.assertInit.#emit',
        '~input0': '##.host.flag',
        'target0': 'dirty',
      },
      'assertDirty': {
        '#is': 'test:assert',
        '#mode': 'onCall',
        '~#call': '##.mutate.#emit',
        '~actual0': '##.host.flag',
        'expect0': 'dirty',
      },
    });

    // Enable the flow first (simulating manual enable or active previous run) and dirty runtime state
    tc.updateValue('#disabled', undefined);
    expect(tc._disabled).toBe(false);
    tc.queryProperty('host.flag')!.updateValue('dirty');

    const observed: Array<{activeCase: FlowTestCase | null; disabled: boolean; flag: unknown}> = [];
    const unsub = controller.subscribe(() => {
      observed.push({
        activeCase: controller.getSnapshot().activeCase,
        disabled: tc._disabled,
        flag: tc.queryValue('host.flag'),
      });
    });

    const result = await controller.runCase(tc);
    unsub();

    expect(result?.passed).toBe(true);
    // First emission unmounted (activeCase = null) while tc was disabled and reset
    expect(observed[0]).toEqual({activeCase: null, disabled: true, flag: 'init'});
    // Second emission re-mounted tc with clean initial state before running
    expect(observed[1]).toEqual({activeCase: tc, disabled: true, flag: 'init'});
  });
});
