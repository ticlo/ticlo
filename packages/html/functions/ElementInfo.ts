import {BaseFunction, Block, BlockIO, Event, EventType, globalFunctions} from '@ticlo/core';

function isElementVisible(el: Element): boolean {
  if (!el.isConnected) return false;
  const style = getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 || rect.height > 0 || el.getClientRects().length > 0;
}

function readElementValue(el: Element): string | undefined {
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
    return el.value;
  }
  return undefined;
}

const optionalOutputNames = [
  'checked',
  'disabled',
  'focused',
  'visible',
  'rect',
  'attributeValue',
  'styleValue',
] as const;

export class ElementInfoFunction extends BaseFunction<Block> {
  private _observer?: MutationObserver;
  private _observedElement?: Element;

  private _clearObserver() {
    this._observer?.disconnect();
    this._observer = undefined;
    this._observedElement = undefined;
  }

  private _syncObserver(observe: boolean, element: Element | null) {
    if (!observe || !element) {
      this._clearObserver();
      return;
    }
    if (this._observedElement === element && this._observer) {
      return;
    }
    this._clearObserver();
    if (typeof MutationObserver === 'undefined') {
      return;
    }
    this._observedElement = element;
    this._observer = new MutationObserver(() => {
      if (this._data && !this._data._disabled && this._data._flow._enabled) {
        this._data._queueFunction();
      }
    });
    this._observer.observe(element, {
      attributes: true,
      childList: true,
      subtree: true,
      characterData: true,
    });
  }

  private _clearOutputs() {
    this._data.output(false, 'exists');
    this._data.output(undefined, 'tag');
    this._data.output(undefined, 'text');
    this._data.output(undefined, 'value');
    this._data.output(undefined, 'className');
    for (const name of optionalOutputNames) {
      this._data.output(undefined, name);
    }
  }

  onCall(val: unknown): boolean {
    if (Event.check(val) === EventType.TRIGGER) {
      return true;
    }
    return super.onCall(val);
  }

  inputChanged(input: BlockIO, _val: unknown): boolean {
    return (
      input._name === 'element' ||
      input._name === 'observe' ||
      input._name === 'attribute' ||
      input._name === 'styleProp' ||
      input._name === '#optional'
    );
  }

  run() {
    const raw = this._data.getValue('element');
    const observe = Boolean(this._data.getValue('observe'));
    const el = raw instanceof Element ? raw : null;
    this._syncObserver(observe, el);

    if (!el) {
      this._clearOutputs();
      return;
    }

    this._data.output(true, 'exists');
    this._data.output(el.tagName.toLowerCase(), 'tag');
    this._data.output((el.textContent ?? '').trim(), 'text');
    this._data.output(readElementValue(el), 'value');
    this._data.output(typeof el.className === 'string' ? el.className : (el.getAttribute('class') ?? ''), 'className');

    const optional = new Set(this._data.getOptionalProps());
    if (optional.has('checked')) {
      this._data.output(el instanceof HTMLInputElement ? el.checked : undefined, 'checked');
    } else {
      this._data.output(undefined, 'checked');
    }

    if (optional.has('disabled')) {
      const hasDisabledProp = 'disabled' in el ? Boolean((el as HTMLButtonElement).disabled) : false;
      const ariaDisabled = el.getAttribute('aria-disabled') === 'true';
      this._data.output(hasDisabledProp || ariaDisabled, 'disabled');
    } else {
      this._data.output(undefined, 'disabled');
    }

    if (optional.has('focused')) {
      this._data.output(document.activeElement === el, 'focused');
    } else {
      this._data.output(undefined, 'focused');
    }

    if (optional.has('visible')) {
      this._data.output(isElementVisible(el), 'visible');
    } else {
      this._data.output(undefined, 'visible');
    }

    if (optional.has('rect')) {
      const rect = el.getBoundingClientRect();
      this._data.output(
        {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          top: rect.top,
          left: rect.left,
          right: rect.right,
          bottom: rect.bottom,
        },
        'rect'
      );
    } else {
      this._data.output(undefined, 'rect');
    }

    if (optional.has('attributeValue') || optional.has('attribute')) {
      const attrName = this._data.getValue('attribute');
      this._data.output(
        typeof attrName === 'string' && attrName ? (el.getAttribute(attrName) ?? undefined) : undefined,
        'attributeValue'
      );
    } else {
      this._data.output(undefined, 'attributeValue');
    }

    if (optional.has('styleValue') || optional.has('styleProp')) {
      const styleProp = this._data.getValue('styleProp');
      this._data.output(
        typeof styleProp === 'string' && styleProp ? getComputedStyle(el).getPropertyValue(styleProp) : undefined,
        'styleValue'
      );
    } else {
      this._data.output(undefined, 'styleValue');
    }
  }

  cleanup(): void {
    this._clearObserver();
    this._clearOutputs();
  }

  destroy(): void {
    this._clearObserver();
    super.destroy();
  }
}

globalFunctions.addFactory(
  ElementInfoFunction,
  {
    name: 'element-info',
    icon: 'svg:html5',
    properties: [
      {name: 'element', type: 'none', pinned: true},
      {name: 'observe', type: 'toggle', default: false},
      {name: 'exists', type: 'toggle', readonly: true, pinned: true},
      {name: 'tag', type: 'string', readonly: true},
      {name: 'text', type: 'string', readonly: true, pinned: true},
      {name: 'value', type: 'string', readonly: true},
      {name: 'className', type: 'string', readonly: true},
    ],
    optional: {
      checked: {name: 'checked', type: 'toggle', readonly: true},
      disabled: {name: 'disabled', type: 'toggle', readonly: true},
      focused: {name: 'focused', type: 'toggle', readonly: true},
      visible: {name: 'visible', type: 'toggle', readonly: true},
      rect: {name: 'rect', type: 'object', readonly: true},
      attribute: {name: 'attribute', type: 'string'},
      attributeValue: {name: 'attributeValue', type: 'string', readonly: true},
      styleProp: {name: 'styleProp', type: 'string'},
      styleValue: {name: 'styleValue', type: 'string', readonly: true},
    },
    optionalSuggestions: ['visible', 'disabled', 'focused', 'checked', 'rect', 'attribute', 'styleProp'],
  },
  'html'
);
