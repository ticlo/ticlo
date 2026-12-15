import type {TestResult} from '../Interface.ts';

export function formatTicloFailure(testName: string, filePath: string, result: TestResult): Error {
  const lines = [`Ticlo test failed: ${testName} (${filePath})`];
  if (result.failures.length > 0) {
    for (const failure of result.failures) {
      lines.push(`  - [${failure.blockPath}] ${failure.message}`);
    }
  } else {
    lines.push(`  - test failed (${result.timedOut ? 'timed out' : 'unknown error'})`);
  }
  const error = new Error(lines.join('\n'));
  error.name = 'TicloTestError';
  return error;
}
