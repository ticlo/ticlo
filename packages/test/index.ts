import './Assert.ts';
import './Wait.ts';
import './LogTime.ts';
import {globalFunctions} from '@ticlo/core';

export {FlowTestGroup} from './FlowTestGroup.ts';
export {FlowTestCase, formatTestValue} from './FlowTestCase.ts';
export {TestRunner, matchTestFilter, normalizeTestFilter, type TestRunnerCallbacks} from './TestRunner.ts';
export {
  TestState,
  TEST_FUNCTION_IDS,
  registerTestFunctionId,
  getRelativeBlockPath,
  type TestFailure,
  type TestResult,
  type BrowserTestHost,
  type ElementMapLike,
  type TestsRunner,
} from './Interface.ts';

globalFunctions.addCategory({
  id: 'test:',
  name: 'test',
  icon: 'svg:vial',
  color: 'fa1',
  libraryId: 'test',
});

// green 4b2
// red f44
