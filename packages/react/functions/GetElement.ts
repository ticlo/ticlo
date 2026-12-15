import {BaseFunction, Block, BlockIO, ErrorEvent, Event, EventType, Flow, globalFunctions} from '@ticlo/core';
import type {ElementMap} from '../util/ElementMap.ts';
import {getFlowElementMap, subscribeFlowElementMap} from '../util/FlowElementMap.ts';

function resolveFromElement(el: Element, selector?: unknown): Element | undefined {
  if (typeof selector !== 'string' || !selector) {
    return el;
  }
  if (el.matches(selector)) {
    return el;
  }
  return el.querySelector(selector) ?? undefined;
}

export class GetElementFunction extends BaseFunction<Block> {
  private _watchedFlow?: Flow;
  private _unsubFlow?: () => void;
  private _watchedMap?: ElementMap;
  private _unsubMap?: () => void;
  private _targetBlock?: Block;

  private _clearWatchers() {
    this._unsubMap?.();
    this._unsubMap = undefined;
    this._watchedMap = undefined;
    this._unsubFlow?.();
    this._unsubFlow = undefined;
    this._watchedFlow = undefined;
    this._targetBlock = undefined;
  }

  private _ensureWatchers(flow: Flow | undefined, elementMap: ElementMap | undefined, targetBlock: Block | undefined) {
    this._targetBlock = targetBlock;
    if (flow !== this._watchedFlow) {
      this._unsubFlow?.();
      this._unsubFlow = undefined;
      this._watchedFlow = flow;
      if (flow) {
        this._unsubFlow = subscribeFlowElementMap(flow, () => {
          this._data?._queueFunction();
        });
      }
    }
    if (elementMap !== this._watchedMap) {
      this._unsubMap?.();
      this._unsubMap = undefined;
      this._watchedMap = elementMap;
      if (elementMap) {
        this._unsubMap = elementMap.subscribe((changedBlock) => {
          if (changedBlock === this._targetBlock) {
            this._data?._queueFunction();
          }
        });
      }
    }
  }

  onCall(val: unknown): boolean {
    if (Event.check(val) === EventType.TRIGGER) {
      return true;
    }
    return super.onCall(val);
  }

  inputChanged(input: BlockIO, _val: unknown): boolean {
    return input._name === 'block' || input._name === 'selector';
  }

  run(): unknown {
    const rawBlock = this._data.getValue('block');
    const selector = this._data.getValue('selector');
    if (!(rawBlock instanceof Block)) {
      this._clearWatchers();
      this._data.output(undefined);
      return;
    }
    const flow = rawBlock._flow ?? this._data._flow;
    const elementMap = getFlowElementMap(flow);
    this._ensureWatchers(flow, elementMap, rawBlock);
    const elements = elementMap?.getElements(rawBlock);
    if (!elements?.length) {
      this._data.output(undefined);
      return;
    }
    try {
      for (const el of elements) {
        const matched = resolveFromElement(el, selector);
        if (matched) {
          this._data.output(matched);
          return;
        }
      }
      this._data.output(undefined);
    } catch (err) {
      this._data.output(undefined);
      return new ErrorEvent('error', err);
    }
  }

  cleanup(): void {
    this._clearWatchers();
    this._data.output(undefined);
  }

  destroy(): void {
    this._clearWatchers();
    super.destroy();
  }
}

globalFunctions.addFactory(
  GetElementFunction,
  {
    name: 'get-element',
    icon: '20:⚛',
    priority: 1,
    properties: [
      {name: 'block', type: 'block', pinned: true},
      {name: 'selector', type: 'string'},
      {name: '#output', type: 'none', readonly: true, pinned: true},
    ],
  },
  'react'
);
