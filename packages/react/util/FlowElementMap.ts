import type {Flow} from '@ticlo/core';
import type {ElementMap} from './ElementMap.ts';

const flowElementMaps = new WeakMap<Flow, ElementMap[]>();
const flowListeners = new WeakMap<Flow, Set<() => void>>();

function notifyFlow(flow: Flow) {
  const listeners = flowListeners.get(flow);
  if (!listeners) return;
  for (const listener of [...listeners]) {
    listener();
  }
}

export function registerFlowElementMap(flow: Flow, map: ElementMap): () => void {
  let list = flowElementMaps.get(flow);
  if (!list) {
    list = [];
    flowElementMaps.set(flow, list);
  }
  if (!list.includes(map)) {
    list.push(map);
    notifyFlow(flow);
  }
  return () => {
    const current = flowElementMaps.get(flow);
    if (!current) return;
    const index = current.indexOf(map);
    if (index >= 0) {
      current.splice(index, 1);
      if (current.length === 0) {
        flowElementMaps.delete(flow);
      }
      notifyFlow(flow);
    }
  };
}

export function getFlowElementMap(flow: Flow | null | undefined): ElementMap | undefined {
  if (!flow) return undefined;
  return flowElementMaps.get(flow)?.at(-1);
}

export function subscribeFlowElementMap(flow: Flow, listener: () => void): () => void {
  let listeners = flowListeners.get(flow);
  if (!listeners) {
    listeners = new Set();
    flowListeners.set(flow, listeners);
  }
  listeners.add(listener);
  return () => {
    const current = flowListeners.get(flow);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) {
      flowListeners.delete(flow);
    }
  };
}
