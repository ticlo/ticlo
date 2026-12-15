import {BaseFunction, Block, BlockIO, BlockMode, Event, EventType, globalFunctions, NO_EMIT, WAIT} from '@ticlo/core';
import {updateObjectValue} from '@ticlo/core/property-api/ObjectValue.ts';
import {subscribeFlowElementMap} from '@ticlo/react';
import {FlowTestCase, formatTestValue} from '../FlowTestCase.ts';
import {getRelativeBlockPath, registerTestFunctionId, TestFailure, TestState} from '../Interface.ts';
import {
  DEFAULT_BROWSER_TIMEOUT_S,
  describeTarget,
  findEditableInput,
  getTestElementMap,
  getTestViewerRoot,
  getTimeoutSeconds,
  isElementDisabled,
  isElementVisible,
  resolveTargetElements,
} from './target.ts';

interface DomCheckOutcome {
  ok: boolean;
  message?: string;
  expected?: unknown;
  actual?: unknown;
}

function readElementText(el: Element): string {
  return (el.textContent ?? '').trim();
}

function readInputValue(el: Element): string | undefined {
  const input = findEditableInput(el);
  return input ? input.value : undefined;
}

function readChecked(el: Element): boolean | undefined {
  if (el instanceof HTMLInputElement) return el.checked;
  const nested = el.querySelector('input[type="checkbox"], input[type="radio"]');
  if (nested instanceof HTMLInputElement) return nested.checked;
  const ariaChecked = el.getAttribute('aria-checked');
  if (ariaChecked === 'true') return true;
  if (ariaChecked === 'false') return false;
  return undefined;
}

const ASSERT_PROPS = [
  'exists',
  'visible',
  'text',
  'textContains',
  'value',
  'checked',
  'disabled',
  'hasClass',
  'count',
  'attributes',
  'style',
] as const;

function evaluateDomAssertions(data: Block): DomCheckOutcome {
  const elements = resolveTargetElements(data);
  const el = elements[0];

  const expectedCount = data.getValue('count');
  if (typeof expectedCount === 'number' && Number.isFinite(expectedCount)) {
    if (elements.length !== expectedCount) {
      return {
        ok: false,
        message: `expected count ${expectedCount}, actual ${elements.length} (${describeTarget(data)})`,
        expected: expectedCount,
        actual: elements.length,
      };
    }
  }

  const expectedExists = data.getValue('exists');
  if (typeof expectedExists === 'boolean') {
    const actualExists = elements.length > 0;
    if (actualExists !== expectedExists) {
      return {
        ok: false,
        message: `expected exists ${expectedExists}, actual ${actualExists} (${describeTarget(data)})`,
        expected: expectedExists,
        actual: actualExists,
      };
    }
  }

  const expectedVisible = data.getValue('visible');
  if (typeof expectedVisible === 'boolean') {
    const actualVisible = el ? isElementVisible(el) : false;
    if (actualVisible !== expectedVisible) {
      return {
        ok: false,
        message: `expected visible ${expectedVisible}, actual ${actualVisible} (${describeTarget(data)})`,
        expected: expectedVisible,
        actual: actualVisible,
      };
    }
  }

  const needsElement =
    data.getValue('text') !== undefined ||
    data.getValue('textContains') !== undefined ||
    data.getValue('value') !== undefined ||
    data.getValue('checked') !== undefined ||
    data.getValue('disabled') !== undefined ||
    data.getValue('hasClass') !== undefined ||
    data.getValue('attributes') !== undefined ||
    data.getValue('style') !== undefined;

  if (needsElement && !el) {
    return {
      ok: false,
      message: `target not found (${describeTarget(data)})`,
    };
  }

  if (!el) {
    return {ok: true};
  }

  const expectedText = data.getValue('text');
  if (typeof expectedText === 'string') {
    const actualText = readElementText(el);
    if (actualText !== expectedText) {
      return {
        ok: false,
        message: `expected text ${formatTestValue(expectedText)}, actual ${formatTestValue(actualText)}`,
        expected: expectedText,
        actual: actualText,
      };
    }
  }

  const expectedTextContains = data.getValue('textContains');
  if (typeof expectedTextContains === 'string') {
    const actualText = readElementText(el);
    if (!actualText.includes(expectedTextContains)) {
      return {
        ok: false,
        message: `expected text to contain ${formatTestValue(expectedTextContains)}, actual ${formatTestValue(actualText)}`,
        expected: expectedTextContains,
        actual: actualText,
      };
    }
  }

  const expectedValue = data.getValue('value');
  if (typeof expectedValue === 'string') {
    const actualValue = readInputValue(el);
    if (actualValue !== expectedValue) {
      return {
        ok: false,
        message: `expected value ${formatTestValue(expectedValue)}, actual ${formatTestValue(actualValue)}`,
        expected: expectedValue,
        actual: actualValue,
      };
    }
  }

  const expectedChecked = data.getValue('checked');
  if (typeof expectedChecked === 'boolean') {
    const actualChecked = readChecked(el);
    if (actualChecked !== expectedChecked) {
      return {
        ok: false,
        message: `expected checked ${expectedChecked}, actual ${formatTestValue(actualChecked)}`,
        expected: expectedChecked,
        actual: actualChecked,
      };
    }
  }

  const expectedDisabled = data.getValue('disabled');
  if (typeof expectedDisabled === 'boolean') {
    const actualDisabled = isElementDisabled(el);
    if (actualDisabled !== expectedDisabled) {
      return {
        ok: false,
        message: `expected disabled ${expectedDisabled}, actual ${actualDisabled}`,
        expected: expectedDisabled,
        actual: actualDisabled,
      };
    }
  }

  const expectedClass = data.getValue('hasClass');
  if (typeof expectedClass === 'string' && expectedClass) {
    const classes = expectedClass.split(/\s+/).filter(Boolean);
    for (const cls of classes) {
      if (!el.classList.contains(cls)) {
        return {
          ok: false,
          message: `expected class ${formatTestValue(cls)}, actual className ${formatTestValue(el.className)}`,
          expected: cls,
          actual: el.className,
        };
      }
    }
  }

  const expectedAttrs = data.getValue('attributes');
  if (expectedAttrs && typeof expectedAttrs === 'object' && !Array.isArray(expectedAttrs)) {
    for (const [attr, expectedVal] of Object.entries(expectedAttrs as Record<string, unknown>)) {
      const actualVal = el.getAttribute(attr);
      if (expectedVal === null || expectedVal === false) {
        if (actualVal !== null) {
          return {
            ok: false,
            message: `expected attribute ${attr} absent, actual ${formatTestValue(actualVal)}`,
            expected: null,
            actual: actualVal,
          };
        }
      } else if (expectedVal === true) {
        if (!el.hasAttribute(attr)) {
          return {
            ok: false,
            message: `expected attribute ${attr} present`,
            expected: true,
            actual: null,
          };
        }
      } else if (actualVal !== String(expectedVal)) {
        return {
          ok: false,
          message: `expected attribute ${attr}=${formatTestValue(expectedVal)}, actual ${formatTestValue(actualVal)}`,
          expected: String(expectedVal),
          actual: actualVal,
        };
      }
    }
  }

  const expectedStyle = data.getValue('style');
  if (expectedStyle && typeof expectedStyle === 'object' && !Array.isArray(expectedStyle)) {
    const computed = getComputedStyle(el);
    for (const [prop, expectedVal] of Object.entries(expectedStyle as Record<string, unknown>)) {
      const actualVal = (computed as unknown as Record<string, unknown>)[prop] ?? computed.getPropertyValue(prop);
      if (String(actualVal) !== String(expectedVal)) {
        return {
          ok: false,
          message: `expected style ${prop}=${formatTestValue(expectedVal)}, actual ${formatTestValue(actualVal)}`,
          expected: expectedVal,
          actual: actualVal,
        };
      }
    }
  }

  const hasAnyAssertion = ASSERT_PROPS.some((name) => data.getValue(name) !== undefined);
  if (!hasAnyAssertion && !el) {
    return {
      ok: false,
      message: `target not found (${describeTarget(data)})`,
    };
  }

  return {ok: true};
}

export class AssertDomFunction extends BaseFunction<Block> {
  private _state: TestState = TestState.NEW;
  private _active = false;
  private _timedOut = false;
  private _timer: any = null;
  private _pollTimer: any = null;
  private _observer?: MutationObserver;
  private _unsubMap?: () => void;
  private _unsubFlow?: () => void;
  private _lastOutcome?: DomCheckOutcome;

  private _clearWatchers() {
    if (this._timer != null) {
      clearTimeout(this._timer);
      this._timer = null;
    }
    if (this._pollTimer != null) {
      clearInterval(this._pollTimer);
      this._pollTimer = null;
    }
    this._observer?.disconnect();
    this._observer = undefined;
    this._unsubMap?.();
    this._unsubMap = undefined;
    this._unsubFlow?.();
    this._unsubFlow = undefined;
  }

  private _changeState(state: TestState, failure?: TestFailure | null) {
    if (state !== this._state || failure) {
      this._state = state;
      FlowTestCase.fromBlock(this._data)?.updateTestState(this._data, state, failure);
    }
  }

  private _ensureWatchers() {
    if (this._timer == null) {
      const timeoutSec = getTimeoutSeconds(this._data, DEFAULT_BROWSER_TIMEOUT_S);
      this._timer = setTimeout(() => {
        this._timer = null;
        this._timedOut = true;
        this._active = false;
        this._data?._queueFunction();
      }, timeoutSec * 1000);
    }

    const requeue = () => {
      if (this._active && !this._timedOut && this._data && !this._data._disabled && this._data._flow._enabled) {
        this._data._queueFunction();
      }
    };

    const targetVal = this._data.getValue('target');
    if (targetVal instanceof Block) {
      if (!this._unsubFlow) {
        const flow = targetVal._flow ?? this._data._flow;
        if (flow) {
          this._unsubFlow = subscribeFlowElementMap(flow, requeue);
        }
      }
      if (!this._unsubMap) {
        const map = getTestElementMap(this._data, targetVal);
        if (map) {
          this._unsubMap = map.subscribe(requeue);
        }
      }
    }

    if (!this._observer && typeof MutationObserver !== 'undefined') {
      const root =
        targetVal === 'document'
          ? (document.body ?? document.documentElement)
          : (getTestViewerRoot(this._data) ?? document.body ?? document.documentElement);
      if (root) {
        this._observer = new MutationObserver(requeue);
        this._observer.observe(root, {childList: true, subtree: true, attributes: true, characterData: true});
      }
    }

    if (this._pollTimer == null) {
      this._pollTimer = setInterval(requeue, 30);
    }
  }

  onCall(val: unknown): boolean {
    if (Event.check(val) === EventType.TRIGGER) {
      this._clearWatchers();
      this._active = true;
      this._timedOut = false;
      this._lastOutcome = undefined;
      this._changeState(TestState.RUNNING);
      this._data.deleteValue('@b-style');
      this._data._queueFunction();
      return false;
    }
    return super.onCall(val);
  }

  inputChanged(_input: BlockIO, _val: unknown): boolean {
    if (this._active && !this._timedOut && this._state === TestState.RUNNING) {
      this._data?._queueFunction();
      return false;
    }
    return true;
  }

  run(): unknown {
    if (!this._active) {
      if (this._data._runOnChange) {
        this._active = true;
      } else {
        return NO_EMIT;
      }
    }

    const outcome = evaluateDomAssertions(this._data);
    this._lastOutcome = outcome;

    if (outcome.ok) {
      this._clearWatchers();
      this._active = false;
      this._changeState(TestState.PASSED);
      updateObjectValue(this._data, '@b-style', {color: '4b2'});
      this._data.output(true);
      return undefined;
    }

    if (this._timedOut) {
      this._clearWatchers();
      this._active = false;
      const testCase = FlowTestCase.fromBlock(this._data);
      const relPath = testCase ? getRelativeBlockPath(testCase, this._data) : this._data._prop._name;
      const timeoutSec = getTimeoutSeconds(this._data, DEFAULT_BROWSER_TIMEOUT_S);
      const detail = this._lastOutcome?.message ?? 'DOM assertion failed';
      const failure: TestFailure = {
        blockPath: relPath,
        message: `${relPath}: ${detail} (timed out after ${timeoutSec}s)`,
        expected: this._lastOutcome?.expected,
        actual: this._lastOutcome?.actual,
      };
      this._changeState(TestState.FAILED, failure);
      updateObjectValue(this._data, '@b-style', {color: 'f44'});
      this._data.output(false);
      return NO_EMIT;
    }

    this._ensureWatchers();
    this._changeState(TestState.RUNNING);
    return WAIT;
  }

  cancel(reason: EventType, _mode: BlockMode): boolean {
    this._clearWatchers();
    if (reason !== EventType.VOID) {
      this._active = false;
    }
    this._timedOut = false;
    return true;
  }

  cleanup(): void {
    this._clearWatchers();
    this._active = false;
    this._timedOut = false;
    this._lastOutcome = undefined;
    this._data.deleteValue('@b-style');
    this._changeState(TestState.REMOVED);
  }

  destroy(): void {
    this._clearWatchers();
    super.destroy();
  }
}

registerTestFunctionId('test:assert-dom');

globalFunctions.addFactory(
  AssertDomFunction,
  {
    name: 'assert-dom',
    priority: 2,
    mode: 'onLoad',
    properties: [
      {name: 'target', type: 'any', init: 'viewer', pinned: true},
      {name: 'selector', type: 'string', pinned: true},
      {name: 'matchText', type: 'string'},
      {name: 'exists', type: 'toggle'},
      {name: 'visible', type: 'toggle'},
      {name: 'text', type: 'string', pinned: true},
      {name: 'textContains', type: 'string'},
      {name: 'value', type: 'string'},
      {name: 'checked', type: 'toggle'},
      {name: 'disabled', type: 'toggle'},
      {name: 'hasClass', type: 'string'},
      {name: 'count', type: 'number'},
      {name: 'attributes', type: 'object'},
      {name: 'style', type: 'object'},
      {name: 'timeout', type: 'number', default: DEFAULT_BROWSER_TIMEOUT_S, min: 0.01, unit: 's'},
      {name: '#output', type: 'toggle', readonly: true, pinned: false},
    ],
    dynamicStyle: true,
  },
  'test'
);
