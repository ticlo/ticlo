import './registerArrowCode.ts';
import {BaseFunction, Block, BlockIO, ErrorEvent, Event, EventType, globalFunctions} from '@ticlo/core';

export class QuerySelectorFunction extends BaseFunction<Block> {
  private _observer?: MutationObserver;
  private _observedTarget?: Node;

  private _clearObserver() {
    this._observer?.disconnect();
    this._observer = undefined;
    this._observedTarget = undefined;
  }

  private _syncObserver(observe: boolean, parent: Document | Element | null) {
    const target: Node | null =
      observe && parent ? (parent instanceof Document ? (parent.body ?? parent.documentElement) : parent) : null;
    if (!target) {
      this._clearObserver();
      return;
    }
    if (this._observedTarget === target && this._observer) {
      return;
    }
    this._clearObserver();
    if (typeof MutationObserver === 'undefined') {
      return;
    }
    this._observedTarget = target;
    this._observer = new MutationObserver(() => {
      if (this._data && !this._data._disabled && this._data._flow._enabled) {
        this._data._queueFunction();
      }
    });
    this._observer.observe(target, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
    });
  }

  onCall(val: unknown): boolean {
    if (Event.check(val) === EventType.TRIGGER) {
      return true;
    }
    return super.onCall(val);
  }

  inputChanged(input: BlockIO, _val: unknown): boolean {
    return input._name === 'parent' || input._name === 'query' || input._name === 'text' || input._name === 'observe';
  }

  run() {
    let parent = this._data.getValue('parent');
    const query = this._data.getValue('query');
    const text = this._data.getValue('text');
    const observe = Boolean(this._data.getValue('observe'));

    let root: Document | Element | null = null;
    if (parent === 'document') {
      root = document;
    } else if (parent instanceof Element) {
      root = parent;
    }

    this._syncObserver(observe, root);

    if (typeof query === 'string' && query && root) {
      try {
        if (typeof text === 'string' && text.length > 0) {
          const candidates = root.querySelectorAll(query);
          let matched: Element | undefined;
          for (const candidate of candidates) {
            if ((candidate.textContent ?? '').trim().includes(text)) {
              matched = candidate;
              break;
            }
          }
          this._data.output(matched);
        } else {
          this._data.output(root.querySelector(query) ?? undefined);
        }
        return;
      } catch (e) {
        this._data.output(undefined);
        return new ErrorEvent('error', e);
      }
    }
    this._data.output(undefined);
  }

  cleanup(): void {
    this._clearObserver();
    this._data.output(undefined);
  }

  destroy(): void {
    this._clearObserver();
    super.destroy();
  }
}

globalFunctions.addFactory(
  QuerySelectorFunction,
  {
    name: 'query-selector',
    icon: 'svg:html5',
    properties: [
      {name: 'parent', type: 'none', init: 'document'},
      {name: 'query', type: 'string', pinned: true},
      {name: 'text', type: 'string'},
      {name: 'observe', type: 'toggle', default: false},
      {name: '#output', pinned: true, type: 'none', readonly: true},
    ],
  },
  'html'
);
