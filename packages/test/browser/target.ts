import {Block} from '@ticlo/core';
import {getFlowElementMap, subscribeFlowElementMap} from '@ticlo/react';
import {FlowTestCase} from '../FlowTestCase.ts';
import type {ElementMapLike} from '../Interface.ts';

export const DEFAULT_BROWSER_TIMEOUT_S = 2;

export function getTestElementMap(data: Block, targetBlock?: Block): ElementMapLike | undefined {
  const testCase = FlowTestCase.fromBlock(data);
  if (testCase?.browserHost?.elementMap) {
    return testCase.browserHost.elementMap;
  }
  const flow = targetBlock?._flow ?? data._flow;
  return getFlowElementMap(flow);
}

export function getTestViewerRoot(data: Block): Element | null {
  const testCase = FlowTestCase.fromBlock(data);
  if (testCase?.browserHost?.container) {
    return testCase.browserHost.container;
  }
  return typeof document !== 'undefined' ? (document.body ?? document.documentElement) : null;
}

function queryMatches(base: Element, selector?: string): Element[] {
  if (!selector) {
    return [base];
  }
  const results: Element[] = [];
  if (base.matches(selector)) {
    results.push(base);
  }
  for (const child of base.querySelectorAll(selector)) {
    if (!results.includes(child)) {
      results.push(child);
    }
  }
  return results;
}

export function resolveTargetElements(data: Block): Element[] {
  const target = data.getValue('target');
  const selectorRaw = data.getValue('selector');
  const matchTextRaw = data.getValue('matchText');
  const selector = typeof selectorRaw === 'string' && selectorRaw.trim() ? selectorRaw.trim() : undefined;
  const matchText = typeof matchTextRaw === 'string' && matchTextRaw.length > 0 ? matchTextRaw : undefined;

  let elements: Element[] = [];

  if (target instanceof Element) {
    elements = queryMatches(target, selector);
  } else if (target instanceof Block) {
    const map = getTestElementMap(data, target);
    const baseElements = map?.getElements(target);
    if (baseElements?.length) {
      for (const el of baseElements) {
        for (const matched of queryMatches(el, selector)) {
          if (!elements.includes(matched)) {
            elements.push(matched);
          }
        }
      }
    }
  } else {
    let root: Element | null = null;
    if (target === 'document') {
      root = typeof document !== 'undefined' ? (document.body ?? document.documentElement) : null;
    } else if (target == null || target === '' || target === 'viewer') {
      root = getTestViewerRoot(data);
    }
    if (root) {
      elements = selector ? Array.from(root.querySelectorAll(selector)) : [root];
    }
  }

  if (matchText !== undefined) {
    elements = elements.filter((el) => (el.textContent ?? '').trim().includes(matchText));
  }
  return elements;
}

export function describeTarget(data: Block): string {
  const target = data.getValue('target');
  const selector = data.getValue('selector');
  const matchText = data.getValue('matchText');
  const parts: string[] = [];
  if (target instanceof Block) {
    parts.push(`block(${target._prop?._name ?? target._blockId})`);
  } else if (target instanceof Element) {
    parts.push(`element(${target.tagName.toLowerCase()})`);
  } else {
    parts.push(`target=${String(target ?? 'viewer')}`);
  }
  if (typeof selector === 'string' && selector) parts.push(`selector=${JSON.stringify(selector)}`);
  if (typeof matchText === 'string' && matchText) parts.push(`matchText=${JSON.stringify(matchText)}`);
  return parts.join(', ');
}

export function getTimeoutSeconds(data: Block, fallback = DEFAULT_BROWSER_TIMEOUT_S): number {
  const raw = Number(data.getValue('timeout'));
  return Number.isFinite(raw) && raw > 0 ? raw : fallback;
}

export function isElementDisabled(el: Element): boolean {
  if ('disabled' in el && Boolean((el as HTMLButtonElement).disabled)) {
    return true;
  }
  if (el.getAttribute('aria-disabled') === 'true') {
    return true;
  }
  return el.classList.contains('ant-btn-disabled') || el.classList.contains('ant-input-disabled');
}

export function isElementVisible(el: Element): boolean {
  if (!el.isConnected) return false;
  const style = getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 || rect.height > 0 || el.getClientRects().length > 0;
}

export function findEditableInput(el: Element): HTMLInputElement | HTMLTextAreaElement | null {
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    return el;
  }
  return el.querySelector('input, textarea');
}

export async function waitForReactFlush(): Promise<void> {
  await new Promise<void>((resolve) => queueMicrotask(resolve));
  await new Promise<void>((resolve) => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => resolve());
    } else {
      setTimeout(resolve, 0);
    }
  });
  await new Promise<void>((resolve) => queueMicrotask(resolve));
}

export function waitForTarget(data: Block, timeoutSec: number, signal?: AbortSignal): Promise<Element[]> {
  const immediate = resolveTargetElements(data);
  if (immediate.length > 0) {
    return Promise.resolve(immediate);
  }
  if (signal?.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'));
  }

  return new Promise<Element[]>((resolve, reject) => {
    let settled = false;
    let timer: any = null;
    let pollTimer: any = null;
    let observer: MutationObserver | null = null;
    let unsubMap: (() => void) | undefined;
    let unsubFlowMap: (() => void) | undefined;

    const cleanup = () => {
      if (timer != null) clearTimeout(timer);
      if (pollTimer != null) clearInterval(pollTimer);
      observer?.disconnect();
      unsubMap?.();
      unsubFlowMap?.();
      signal?.removeEventListener('abort', onAbort);
    };

    const finish = (els: Element[]) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(els);
    };

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const onAbort = () => {
      fail(new DOMException('Aborted', 'AbortError'));
    };

    const check = () => {
      if (settled) return;
      const target = data.getValue('target');
      if (target instanceof Block) {
        const map = getTestElementMap(data, target);
        if (map && !unsubMap) {
          unsubMap = map.subscribe(() => check());
        }
      }
      const els = resolveTargetElements(data);
      if (els.length > 0) {
        finish(els);
      }
    };

    signal?.addEventListener('abort', onAbort, {once: true});

    const targetVal = data.getValue('target');
    if (targetVal instanceof Block) {
      const flow = targetVal._flow ?? data._flow;
      if (flow) {
        unsubFlowMap = subscribeFlowElementMap(flow, check);
      }
      const map = getTestElementMap(data, targetVal);
      if (map) {
        unsubMap = map.subscribe(check);
      }
    }

    const observeRoot =
      targetVal === 'document'
        ? (document.body ?? document.documentElement)
        : (getTestViewerRoot(data) ?? document.body ?? document.documentElement);

    if (typeof MutationObserver !== 'undefined' && observeRoot) {
      observer = new MutationObserver(check);
      observer.observe(observeRoot, {childList: true, subtree: true, attributes: true, characterData: true});
    }

    pollTimer = setInterval(check, 25);
    timer = setTimeout(() => {
      fail(new Error(`target not found (${describeTarget(data)}) within ${timeoutSec}s`));
    }, timeoutSec * 1000);
  });
}
