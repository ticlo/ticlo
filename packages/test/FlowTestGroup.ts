import {Block, BlockProperty, DataMap, FlowFolder} from '@ticlo/core';
import {ConstTypeConfig} from '@ticlo/core/block/BlockConfigs.ts';
import {FlowConfigGenerators} from '@ticlo/core/block/FlowConfigs.ts';
import {BlockConfig} from '@ticlo/core/block/BlockProperty.ts';
import {TestsRunner, TestState} from './Interface.ts';
import {updateObjectValue} from '@ticlo/core/property-api/ObjectValue.ts';
import {FlowTestConfigGenerators} from './FlowTestCase.ts';

export const FlowTestGroupConfigGenerators: {[key: string]: typeof BlockProperty} = {
  ...FlowConfigGenerators,
  '#is': ConstTypeConfig('flow:test-group'),
};

export class FlowTestGroup extends FlowFolder implements TestsRunner {
  constructor(
    parent: Block,
    property: BlockProperty,
    public timeoutMs: number,
    public testParent?: TestsRunner
  ) {
    super(parent, null, property);
  }

  onStartRequested?: (group: FlowTestGroup) => void;

  _createConfig(field: string): BlockProperty {
    if (field in FlowTestGroupConfigGenerators) {
      return new FlowTestGroupConfigGenerators[field](this, field);
    } else {
      return new BlockConfig(this, field);
    }
  }

  results = new Map<Block, TestState>();

  updateTestState(testBlock: Block, result: TestState) {
    if (result === TestState.REMOVED) {
      this.results.delete(testBlock);
    } else {
      this.results.set(testBlock, result);
    }

    this._queueFunction();
  }

  getPriority(): number {
    if (this._controlPriority >= 0) {
      return this._controlPriority;
    }
    return 3;
  }
  passed = 0;
  failed = 0;
  waiting = 0;

  run() {
    this._queueToRun = false;
    let passed = 0;
    let failed = 0;
    let waiting = 0;
    for (const [block, state] of this.results) {
      if (block instanceof FlowTestGroup) {
        passed += block.passed;
        failed += block.failed;
        waiting += block.waiting;
      } else {
        switch (state) {
          case TestState.PASSED: {
            ++passed;
            break;
          }
          case TestState.FAILED: {
            ++failed;
            break;
          }
          case TestState.NEW:
          case TestState.RUNNING: {
            ++waiting;
            break;
          }
          default: {
            // void
          }
        }
      }
    }
    if (passed !== this.passed || failed !== this.failed || waiting !== this.waiting) {
      this.passed = passed;
      this.failed = failed;
      this.waiting = waiting;
      const detail = ` ${passed} / ${passed + failed + waiting}`;
      if (failed > 0) {
        updateObjectValue(this, '@b-style', {color: 'f44', detail});
        this.updateLabel('failed');
        this.testParent?.updateTestState(this, TestState.FAILED);
      } else if (waiting > 0) {
        updateObjectValue(this, '@b-style', {color: 'f44', detail});
        this.updateLabel('running');
        this.testParent?.updateTestState(this, TestState.RUNNING);
      } else {
        updateObjectValue(this, '@b-style', {color: '4b2', detail});
        this.updateLabel('passed');
        this.testParent?.updateTestState(this, TestState.PASSED);
      }
    }
  }

  destroy() {
    this.testParent?.updateTestState(this, TestState.REMOVED);
    super.destroy();
  }

  updateLabel(stat: string) {
    this.updateValue('#label', `${this._prop._name}-${stat}-#`);
  }

  executeCommand(command: string, _params: DataMap, readonly = false): DataMap {
    if (readonly) return null;
    if (command === 'start') {
      this.onStartRequested?.(this);
    }
    return null;
  }
}
