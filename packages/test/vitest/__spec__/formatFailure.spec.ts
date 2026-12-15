import {describe, expect, it} from 'vitest';
import {formatTicloFailure} from '../formatFailure.ts';

describe('formatTicloFailure', () => {
  it('formats test flow path and failing block relative paths', () => {
    const err = formatTicloFailure('ui.button-basic', 'packages/ui/tests/button-basic.ticlo', {
      flowPath: '__ticlo_vitest_case__',
      passed: false,
      timedOut: false,
      durationMs: 12,
      failures: [
        {blockPath: 'assertUpdatedDom', message: 'assertUpdatedDom: expected text "Count: 1", actual "Count: 0"'},
        {blockPath: 'group.assertState[0]', message: 'group.assertState[0]: expected 1, actual 0'},
      ],
      details: [],
    });

    expect(err.name).toBe('TicloTestError');
    expect(err.message).toContain('ui.button-basic (packages/ui/tests/button-basic.ticlo)');
    expect(err.message).toContain('[assertUpdatedDom] assertUpdatedDom: expected text "Count: 1", actual "Count: 0"');
    expect(err.message).toContain('[group.assertState[0]] group.assertState[0]: expected 1, actual 0');
  });

  it('handles timeout failures without block entries', () => {
    const err = formatTicloFailure('core.math.arithmetic', 'packages/core/functions/math/tests/arithmetic.ticlo', {
      flowPath: '__ticlo_vitest_case__',
      passed: false,
      timedOut: true,
      durationMs: 5000,
      failures: [],
      details: [],
    });
    expect(err.message).toContain('timed out');
  });
});
