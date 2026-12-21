import {type BlockTestState, type BlockTestStatus} from '@ticlo/core/editor.ts';

export function isBlockTestStatus(value: unknown): value is BlockTestStatus {
  if (!value || typeof value !== 'object') return false;
  const state = (value as BlockTestStatus).state;
  return state === 'running' || state === 'passed' || state === 'failed';
}

export function getTestStateColor(state: BlockTestState): string {
  switch (state) {
    case 'passed':
      return '4b2';
    case 'failed':
      return 'f44';
    case 'running':
      return 'fa1';
  }
}

export function isTestBlockFunctionId(id?: string): boolean {
  return id === 'flow:test-case' || id === 'flow:test-group' || Boolean(id?.startsWith('test:'));
}
