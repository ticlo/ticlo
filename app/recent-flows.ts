import {Flow, FlowFolder, flowRefFromPath, type FlowRef, type Root} from '@ticlo/core';
import {validFlowEntry} from '@ticlo/core/util/FlowStoragePath.ts';
import {validateLibrary} from '@ticlo/core/util/LibraryMetadata.ts';

export const RECENT_FLOWS_STORAGE_PREFIX = 'ticlo-recent-flows:';
export const MAX_STORED_RECENT_FLOWS = 50;
export const MAX_VISIBLE_RECENT_FLOWS = 20;

const fallbackStorage = new Map<string, string[]>();
const listeners = new Map<string, Set<() => void>>();

export function recentHostKey(host?: string | null, baseHref = globalThis.location?.href): string {
  const raw = host?.trim();
  if (!raw) {
    if (baseHref) {
      try {
        return new URL('./storage', baseHref).href.replace(/\/+$/, '');
      } catch {}
    }
    return 'static';
  }
  try {
    return (baseHref ? new URL(raw, baseHref) : new URL(raw)).href.replace(/\/+$/, '');
  } catch {}
  return raw.replace(/\/+$/, '');
}

export function recentStorageKey(hostKey: string): string {
  return `${RECENT_FLOWS_STORAGE_PREFIX}${hostKey}`;
}

export function parseRecentFlowRef(path: string): FlowRef | null {
  if (!path) return null;
  try {
    const ref = flowRefFromPath(path);
    validateLibrary(ref.library);
    if (ref.kind === 'module') {
      return validFlowEntry(ref.name) ? ref : null;
    }
    if (ref.name === '#global') return null;
    if (ref.library !== '#root' && ref.name === '#context') return ref;
    return ref.name.split('.').every(validFlowEntry) ? ref : null;
  } catch {
    return null;
  }
}

export function recentFlowRef(root: Root, path: string): FlowRef | null {
  const ref = parseRecentFlowRef(path);
  if (!ref) return null;
  const flow = root.queryValue(path);
  if (!(flow instanceof Flow) || flow instanceof FlowFolder) return null;
  if (flow === root._globalRoot || flow === root._tempRoot) return null;
  if (!(flow._parent instanceof FlowFolder)) return null;
  return ref;
}

export function getOpenLibraries(root: Root): Set<string> {
  const graph = root.getLibraryGraph();
  return new Set([...graph.roots, ...Object.keys(graph.dependencies)]);
}

function sanitizeEntries(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string' || seen.has(entry) || !parseRecentFlowRef(entry)) continue;
    seen.add(entry);
    result.push(entry);
    if (result.length >= MAX_STORED_RECENT_FLOWS) break;
  }
  return result;
}

export function readRecentFlows(hostKey: string): string[] {
  try {
    const raw = globalThis.localStorage.getItem(recentStorageKey(hostKey));
    if (raw === null) return [];
    try {
      return sanitizeEntries(JSON.parse(raw));
    } catch {
      return [];
    }
  } catch {
    return [...(fallbackStorage.get(hostKey) ?? [])];
  }
}

function writeRecentFlows(hostKey: string, entries: string[]) {
  try {
    globalThis.localStorage.setItem(recentStorageKey(hostKey), JSON.stringify(entries));
  } catch {
    fallbackStorage.set(hostKey, entries);
  }
  const set = listeners.get(hostKey);
  if (set) {
    for (const listener of set) listener();
  }
}

export function recordRecentFlow(hostKey: string, root: Root, path: string): boolean {
  if (!recentFlowRef(root, path)) return false;
  const current = readRecentFlows(hostKey);
  if (current[0] === path) return true;
  const next = [path, ...current.filter((item) => item !== path)].slice(0, MAX_STORED_RECENT_FLOWS);
  writeRecentFlows(hostKey, next);
  return true;
}

export function listVisibleRecentFlows(
  hostKey: string,
  root: Root,
  limit = MAX_VISIBLE_RECENT_FLOWS
): {path: string; ref: FlowRef}[] {
  const openLibraries = getOpenLibraries(root);
  const result: {path: string; ref: FlowRef}[] = [];
  for (const path of readRecentFlows(hostKey)) {
    const ref = parseRecentFlowRef(path);
    if (!ref || !openLibraries.has(ref.library)) continue;
    result.push({path, ref});
    if (result.length >= limit) break;
  }
  return result;
}

export function subscribeRecentFlows(hostKey: string, listener: () => void): () => void {
  let set = listeners.get(hostKey);
  if (!set) {
    set = new Set();
    listeners.set(hostKey, set);
  }
  set.add(listener);

  const storageKey = recentStorageKey(hostKey);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === storageKey) listener();
  };
  const hasWindowStorage = typeof window !== 'undefined' && typeof window.addEventListener === 'function';
  if (hasWindowStorage) {
    window.addEventListener('storage', onStorage);
  }

  return () => {
    const current = listeners.get(hostKey);
    if (current) {
      current.delete(listener);
      if (!current.size) listeners.delete(hostKey);
    }
    if (hasWindowStorage) {
      window.removeEventListener('storage', onStorage);
    }
  };
}
