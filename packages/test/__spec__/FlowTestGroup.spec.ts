import {describe, expect, it, vi} from 'vitest';
import {Root} from '@ticlo/core';
import {FlowTestGroup} from '../FlowTestGroup.ts';
import {TestState} from '../Interface.ts';

describe('FlowTestGroup', () => {
  it('reports running while a child test is still waiting', () => {
    const root = new Root();
    const parent = {updateTestState: vi.fn()};
    const group = new FlowTestGroup(root, root.getProperty('group'), 0, parent);
    group.results.set(root, TestState.RUNNING);

    group.run();

    expect(group.getValue('@b-test')).toEqual({state: 'running', passed: 0, total: 1});
    expect(parent.updateTestState).toHaveBeenLastCalledWith(group, TestState.RUNNING);
    group.destroy();
    root.destroy();
  });
});
