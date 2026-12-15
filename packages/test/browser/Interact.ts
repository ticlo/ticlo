import {BaseFunction, Block, BlockMode, Event as TicloEvent, EventType, globalFunctions, NO_EMIT} from '@ticlo/core';
import {updateObjectValue} from '@ticlo/core/property-api/ObjectValue.ts';
import {FlowTestCase} from '../FlowTestCase.ts';
import {getRelativeBlockPath, registerTestFunctionId, TestFailure, TestState} from '../Interface.ts';
import {
  DEFAULT_BROWSER_TIMEOUT_S,
  findEditableInput,
  getTimeoutSeconds,
  isElementDisabled,
  waitForReactFlush,
  waitForTarget,
} from './target.ts';

function setNativeInputValue(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) {
    setter.call(input, value);
  } else {
    input.value = value;
  }
  input.dispatchEvent(new Event('input', {bubbles: true, cancelable: true}));
  input.dispatchEvent(new Event('change', {bubbles: true, cancelable: true}));
}

function dispatchKeyboardEvent(
  target: EventTarget,
  type: 'keydown' | 'keyup' | 'keypress',
  key: string,
  modifiers?: {ctrl?: boolean; shift?: boolean; alt?: boolean; meta?: boolean}
) {
  const event = new KeyboardEvent(type, {
    key,
    code: key.length === 1 ? `Key${key.toUpperCase()}` : key,
    bubbles: true,
    cancelable: true,
    ctrlKey: Boolean(modifiers?.ctrl),
    shiftKey: Boolean(modifiers?.shift),
    altKey: Boolean(modifiers?.alt),
    metaKey: Boolean(modifiers?.meta),
  });
  target.dispatchEvent(event);
}

abstract class BrowserActionFunction extends BaseFunction<Block> {
  private _state: TestState = TestState.NEW;
  private _abortController?: AbortController;

  protected _changeState(state: TestState, failure?: TestFailure | null) {
    if (state !== this._state || failure) {
      this._state = state;
      FlowTestCase.fromBlock(this._data)?.updateTestState(this._data, state, failure);
    }
  }

  protected _abortPending() {
    this._abortController?.abort();
    this._abortController = undefined;
  }

  onCall(val: unknown): boolean {
    if (TicloEvent.check(val) === EventType.TRIGGER) {
      this._abortPending();
      this._changeState(TestState.RUNNING);
      this._data.deleteValue('@b-style');
      return super.onCall(val);
    }
    return super.onCall(val);
  }

  protected abstract perform(el: Element, signal: AbortSignal): Promise<void> | void;

  run(): unknown {
    this._abortPending();
    const controller = new AbortController();
    this._abortController = controller;
    const signal = controller.signal;
    const timeoutSec = getTimeoutSeconds(this._data, DEFAULT_BROWSER_TIMEOUT_S);
    this._changeState(TestState.RUNNING);

    return (async () => {
      try {
        const elements = await waitForTarget(this._data, timeoutSec, signal);
        if (signal.aborted || !this._data || this._data._disabled) return NO_EMIT;
        await this.perform(elements[0], signal);
        await waitForReactFlush();
        if (signal.aborted || !this._data || this._data._disabled) return NO_EMIT;
        this._changeState(TestState.PASSED);
        updateObjectValue(this._data, '@b-style', {color: '4b2'});
        this._data.output(true);
        return undefined;
      } catch (err) {
        if (
          (err instanceof Error && err.name === 'AbortError') ||
          signal.aborted ||
          !this._data ||
          this._data._disabled
        ) {
          return NO_EMIT;
        }
        const testCase = FlowTestCase.fromBlock(this._data);
        const relPath = testCase ? getRelativeBlockPath(testCase, this._data) : this._data._prop._name;
        const message = err instanceof Error ? err.message : String(err);
        const failure: TestFailure = {
          blockPath: relPath,
          message: `${relPath}: ${message}`,
        };
        this._changeState(TestState.FAILED, failure);
        updateObjectValue(this._data, '@b-style', {color: 'f44'});
        this._data.output(false);
        return NO_EMIT;
      } finally {
        if (this._abortController === controller) {
          this._abortController = undefined;
        }
      }
    })();
  }

  cancel(_reason: EventType, _mode: BlockMode): boolean {
    this._abortPending();
    return true;
  }

  cleanup(): void {
    this._abortPending();
    this._data.deleteValue('@b-style');
    this._changeState(TestState.REMOVED);
  }

  destroy(): void {
    this._abortPending();
    super.destroy();
  }
}

export class ClickFunction extends BrowserActionFunction {
  protected perform(el: Element): void {
    const action = (this._data.getValue('action') as string) || 'click';
    const force = Boolean(this._data.getValue('force'));
    if (!force && isElementDisabled(el)) {
      throw new Error('target element is disabled');
    }

    const mouseInit: MouseEventInit = {bubbles: true, cancelable: true, button: action === 'contextmenu' ? 2 : 0};
    switch (action) {
      case 'hover': {
        if (typeof PointerEvent === 'function') {
          el.dispatchEvent(new PointerEvent('pointerover', {bubbles: true}));
          el.dispatchEvent(new PointerEvent('pointerenter', {bubbles: false}));
        }
        el.dispatchEvent(new MouseEvent('mouseover', {bubbles: true}));
        el.dispatchEvent(new MouseEvent('mouseenter', {bubbles: false}));
        break;
      }
      case 'unhover': {
        if (typeof PointerEvent === 'function') {
          el.dispatchEvent(new PointerEvent('pointerout', {bubbles: true}));
          el.dispatchEvent(new PointerEvent('pointerleave', {bubbles: false}));
        }
        el.dispatchEvent(new MouseEvent('mouseout', {bubbles: true}));
        el.dispatchEvent(new MouseEvent('mouseleave', {bubbles: false}));
        break;
      }
      case 'mousedown': {
        if (typeof PointerEvent === 'function') {
          el.dispatchEvent(new PointerEvent('pointerdown', mouseInit));
        }
        el.dispatchEvent(new MouseEvent('mousedown', mouseInit));
        break;
      }
      case 'mouseup': {
        if (typeof PointerEvent === 'function') {
          el.dispatchEvent(new PointerEvent('pointerup', mouseInit));
        }
        el.dispatchEvent(new MouseEvent('mouseup', mouseInit));
        break;
      }
      case 'dblclick': {
        if (el instanceof HTMLElement) {
          el.click();
          el.click();
        } else {
          el.dispatchEvent(new MouseEvent('click', mouseInit));
          el.dispatchEvent(new MouseEvent('click', mouseInit));
        }
        el.dispatchEvent(new MouseEvent('dblclick', mouseInit));
        break;
      }
      case 'contextmenu': {
        el.dispatchEvent(new MouseEvent('contextmenu', mouseInit));
        break;
      }
      case 'click':
      default: {
        if (el instanceof HTMLElement) {
          el.click();
        } else {
          el.dispatchEvent(new MouseEvent('click', mouseInit));
        }
        break;
      }
    }
  }
}

export class TypeFunction extends BrowserActionFunction {
  protected perform(el: Element): void {
    const input = findEditableInput(el);
    if (!input) {
      throw new Error('no input or textarea element found inside target');
    }
    if (isElementDisabled(input)) {
      throw new Error('target input element is disabled');
    }
    const mode = (this._data.getValue('mode') as string) || 'fill';
    const rawValue = this._data.getValue('value');
    const text = rawValue == null ? '' : String(rawValue);
    const nextValue = mode === 'clear' ? '' : mode === 'append' ? `${input.value}${text}` : text;

    input.focus();
    setNativeInputValue(input, nextValue);

    if (this._data.getValue('pressEnter')) {
      dispatchKeyboardEvent(input, 'keydown', 'Enter');
      dispatchKeyboardEvent(input, 'keypress', 'Enter');
      dispatchKeyboardEvent(input, 'keyup', 'Enter');
    }
    if (this._data.getValue('blur')) {
      input.blur();
    }
  }
}

export class KeyFunction extends BrowserActionFunction {
  protected perform(el: Element): void {
    const key = this._data.getValue('key');
    if (typeof key !== 'string' || !key) {
      throw new Error('key is required');
    }
    const action = (this._data.getValue('action') as string) || 'press';
    const modifiers = {
      ctrl: Boolean(this._data.getValue('ctrl')),
      shift: Boolean(this._data.getValue('shift')),
      alt: Boolean(this._data.getValue('alt')),
      meta: Boolean(this._data.getValue('meta')),
    };
    const target = el instanceof HTMLElement ? el : document;
    if (action === 'down') {
      dispatchKeyboardEvent(target, 'keydown', key, modifiers);
    } else if (action === 'up') {
      dispatchKeyboardEvent(target, 'keyup', key, modifiers);
    } else {
      dispatchKeyboardEvent(target, 'keydown', key, modifiers);
      if (key.length === 1 || key === 'Enter') {
        dispatchKeyboardEvent(target, 'keypress', key, modifiers);
      }
      dispatchKeyboardEvent(target, 'keyup', key, modifiers);
    }
  }
}

export class FocusFunction extends BrowserActionFunction {
  protected perform(el: Element): void {
    const action = (this._data.getValue('action') as string) || 'focus';
    switch (action) {
      case 'blur': {
        if (el instanceof HTMLElement) el.blur();
        break;
      }
      case 'scrollIntoView': {
        el.scrollIntoView({block: 'nearest', inline: 'nearest'});
        break;
      }
      case 'select': {
        const input = findEditableInput(el);
        if (!input) throw new Error('no input or textarea element found inside target');
        input.focus();
        input.select();
        break;
      }
      case 'focus':
      default: {
        const input = findEditableInput(el);
        if (input) {
          input.focus();
        } else if (el instanceof HTMLElement) {
          el.focus();
        }
        break;
      }
    }
  }
}

export class DispatchEventFunction extends BrowserActionFunction {
  protected perform(el: Element): void {
    const eventType = this._data.getValue('eventType');
    if (typeof eventType !== 'string' || !eventType) {
      throw new Error('eventType is required');
    }
    const rawInit = this._data.getValue('init');
    const initObj =
      rawInit && typeof rawInit === 'object' && !Array.isArray(rawInit) ? (rawInit as Record<string, unknown>) : {};
    const baseInit: EventInit & Record<string, unknown> = {
      bubbles: true,
      cancelable: true,
      ...initObj,
    };

    let event: Event;
    if (eventType.startsWith('pointer') && typeof PointerEvent === 'function') {
      event = new PointerEvent(eventType, baseInit as PointerEventInit);
    } else if (
      eventType === 'click' ||
      eventType === 'dblclick' ||
      eventType === 'contextmenu' ||
      eventType.startsWith('mouse')
    ) {
      event = new MouseEvent(eventType, baseInit as MouseEventInit);
    } else if (eventType.startsWith('key')) {
      event = new KeyboardEvent(eventType, baseInit as KeyboardEventInit);
    } else if (eventType === 'wheel' && typeof WheelEvent === 'function') {
      event = new WheelEvent(eventType, baseInit as WheelEventInit);
    } else {
      event = new Event(eventType, baseInit);
    }
    el.dispatchEvent(event);
  }
}

registerTestFunctionId('test:click');
registerTestFunctionId('test:type');
registerTestFunctionId('test:key');
registerTestFunctionId('test:focus');
registerTestFunctionId('test:event');

globalFunctions.addFactory(
  ClickFunction,
  {
    name: 'click',
    priority: 2,
    mode: 'onCall',
    properties: [
      {name: 'target', type: 'any', init: 'viewer', pinned: true},
      {name: 'selector', type: 'string', pinned: true},
      {name: 'matchText', type: 'string'},
      {
        name: 'action',
        type: 'select',
        options: ['click', 'dblclick', 'contextmenu', 'hover', 'unhover', 'mousedown', 'mouseup'],
        default: 'click',
      },
      {name: 'force', type: 'toggle', default: false},
      {name: 'timeout', type: 'number', default: DEFAULT_BROWSER_TIMEOUT_S, min: 0.01, unit: 's'},
      {name: '#output', type: 'toggle', readonly: true, pinned: false},
    ],
    dynamicStyle: true,
  },
  'test'
);

globalFunctions.addFactory(
  TypeFunction,
  {
    name: 'type',
    priority: 2,
    mode: 'onCall',
    properties: [
      {name: 'target', type: 'any', init: 'viewer', pinned: true},
      {name: 'selector', type: 'string'},
      {name: 'matchText', type: 'string'},
      {name: 'value', type: 'string', pinned: true},
      {name: 'mode', type: 'select', options: ['fill', 'append', 'clear'], default: 'fill'},
      {name: 'pressEnter', type: 'toggle', default: false},
      {name: 'blur', type: 'toggle', default: false},
      {name: 'timeout', type: 'number', default: DEFAULT_BROWSER_TIMEOUT_S, min: 0.01, unit: 's'},
      {name: '#output', type: 'toggle', readonly: true, pinned: false},
    ],
    dynamicStyle: true,
  },
  'test'
);

globalFunctions.addFactory(
  KeyFunction,
  {
    name: 'key',
    priority: 2,
    mode: 'onCall',
    properties: [
      {name: 'target', type: 'any', init: 'viewer', pinned: true},
      {name: 'selector', type: 'string'},
      {name: 'matchText', type: 'string'},
      {name: 'key', type: 'string', pinned: true},
      {name: 'action', type: 'select', options: ['press', 'down', 'up'], default: 'press'},
      {name: 'ctrl', type: 'toggle', default: false},
      {name: 'shift', type: 'toggle', default: false},
      {name: 'alt', type: 'toggle', default: false},
      {name: 'meta', type: 'toggle', default: false},
      {name: 'timeout', type: 'number', default: DEFAULT_BROWSER_TIMEOUT_S, min: 0.01, unit: 's'},
      {name: '#output', type: 'toggle', readonly: true, pinned: false},
    ],
    dynamicStyle: true,
  },
  'test'
);

globalFunctions.addFactory(
  FocusFunction,
  {
    name: 'focus',
    priority: 2,
    mode: 'onCall',
    properties: [
      {name: 'target', type: 'any', init: 'viewer', pinned: true},
      {name: 'selector', type: 'string'},
      {name: 'matchText', type: 'string'},
      {name: 'action', type: 'select', options: ['focus', 'blur', 'scrollIntoView', 'select'], default: 'focus'},
      {name: 'timeout', type: 'number', default: DEFAULT_BROWSER_TIMEOUT_S, min: 0.01, unit: 's'},
      {name: '#output', type: 'toggle', readonly: true, pinned: false},
    ],
    dynamicStyle: true,
  },
  'test'
);

globalFunctions.addFactory(
  DispatchEventFunction,
  {
    name: 'event',
    priority: 2,
    mode: 'onCall',
    properties: [
      {name: 'target', type: 'any', init: 'viewer', pinned: true},
      {name: 'selector', type: 'string'},
      {name: 'matchText', type: 'string'},
      {name: 'eventType', type: 'string', pinned: true},
      {name: 'init', type: 'object'},
      {name: 'timeout', type: 'number', default: DEFAULT_BROWSER_TIMEOUT_S, min: 0.01, unit: 's'},
      {name: '#output', type: 'toggle', readonly: true, pinned: false},
    ],
    dynamicStyle: true,
  },
  'test'
);
