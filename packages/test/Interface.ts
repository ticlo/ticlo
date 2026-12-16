import {deepEqual, type Block, type BlockTestStatus, type Flow} from '@ticlo/core';

export enum TestState {
  REMOVED = -2,
  DISABLED = -1,
  NEW,
  RUNNING,
  FAILED,
  PASSED,
}

export interface TestFailure {
  blockPath: string;
  message: string;
  expected?: unknown;
  actual?: unknown;
}

export interface TestResult {
  flowPath: string;
  passed: boolean;
  timedOut: boolean;
  stopped?: boolean;
  durationMs: number;
  failures: TestFailure[];
  details: string[];
}

export interface ElementMapLike {
  getElements(block: Block): readonly Element[] | undefined;
  subscribe(listener: (block: Block) => void): () => void;
}

export interface BrowserTestHost {
  readonly container: HTMLElement | null;
  readonly elementMap: ElementMapLike;
  reportError(source: string, error: unknown): void;
}

export interface TestsRunner {
  updateTestState(block: Block, state: TestState, failure?: TestFailure | null): void;
}

export const TEST_FUNCTION_IDS = new Set<string>([
  'test:assert',
  'test:wait',
  'test:assert-dom',
  'test:click',
  'test:type',
  'test:key',
  'test:focus',
  'test:event',
]);

export function registerTestFunctionId(id: string) {
  TEST_FUNCTION_IDS.add(id);
}

export function setBlockTestStatus(block: Block, status: BlockTestStatus | null) {
  if (!block || block._destroyed) return;
  if (status == null) {
    block.deleteValue('@b-test');
    return;
  }
  const prop = block.getProperty('@b-test');
  if (!deepEqual(prop._value, status)) {
    prop.updateValue(status);
  }
}

export function getRelativeBlockPath(flow: Flow, block: Block): string {
  const parts: string[] = [];
  let current: Block | null | undefined = block;
  while (current && current !== flow) {
    if (current._prop?._name) {
      parts.push(current._prop._name);
    }
    current = current._parent;
  }
  if (current === flow && parts.length > 0) {
    return parts.reverse().join('.');
  }
  const flowPath = flow.getFullPath();
  const blockPath = block.getFullPath();
  if (flowPath && blockPath.startsWith(`${flowPath}.`)) {
    return blockPath.slice(flowPath.length + 1);
  }
  return block._prop?._name || blockPath;
}
