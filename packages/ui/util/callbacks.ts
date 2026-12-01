type CallbackFn = (...args: any[]) => any;

const callbacks = new Map<string, CallbackFn>();

const unsafeKeys = new Set(['__proto__', 'constructor', 'prototype']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** Register a synchronous callback function under a stable ID for UI `callbackRefs`. */
export function registerUiCallback(id: string, callback: CallbackFn): void {
  if (id && typeof callback === 'function') {
    callbacks.set(id, callback);
  }
}

/** Unregister a previously registered UI callback. */
export function unregisterUiCallback(id: string): void {
  callbacks.delete(id);
}

/** Look up a registered UI callback by ID. */
export function getUiCallback(id: string): CallbackFn | undefined {
  return callbacks.get(id);
}

function parseJsonPointer(path: string): string[] | null {
  if (!path.startsWith('/') || path.length === 1) return null;
  const parts = path
    .slice(1)
    .split('/')
    .map((part) => part.replaceAll('~1', '/').replaceAll('~0', '~'));
  if (parts.some((part) => !part || unsafeKeys.has(part))) return null;
  return parts;
}

/**
 * Apply JSON Pointer -> registered callback ID mappings onto `target`,
 * shallow-cloning any nested plain objects/arrays along the path so shared
 * `nativeProps` inputs are never mutated, and silently skipping invalid
 * pointers or unregistered IDs.
 */
export function applyUiCallbackRefs(target: Record<string, unknown>, refs: unknown): void {
  if (!isPlainObject(refs)) return;

  for (const [path, id] of Object.entries(refs)) {
    if (typeof id !== 'string' || !id) continue;
    const callback = callbacks.get(id);
    if (!callback) continue;
    const parts = parseJsonPointer(path);
    if (!parts) continue;

    let current: Record<string, unknown> | unknown[] = target;
    let valid = true;

    for (let i = 0; i < parts.length - 1; ++i) {
      const part = parts[i];
      if (Array.isArray(current)) {
        const idx = Number(part);
        if (!Number.isInteger(idx) || idx < 0 || idx >= current.length) {
          valid = false;
          break;
        }
        const existing: unknown = current[idx];
        let nextContainer: Record<string, unknown> | unknown[];
        if (Array.isArray(existing)) {
          nextContainer = existing.slice();
        } else if (isPlainObject(existing)) {
          nextContainer = {...existing};
        } else if (existing === undefined) {
          nextContainer = {};
        } else {
          valid = false;
          break;
        }
        current[idx] = nextContainer;
        current = nextContainer;
      } else {
        const existing = Object.hasOwn(current, part) ? current[part] : undefined;
        let nextContainer: Record<string, unknown> | unknown[];
        if (Array.isArray(existing)) {
          nextContainer = existing.slice();
        } else if (isPlainObject(existing)) {
          nextContainer = {...existing};
        } else if (existing === undefined) {
          nextContainer = {};
        } else {
          valid = false;
          break;
        }
        current[part] = nextContainer;
        current = nextContainer;
      }
    }

    if (!valid) continue;
    const leaf = parts[parts.length - 1];
    if (Array.isArray(current)) {
      const idx = Number(leaf);
      if (Number.isInteger(idx) && idx >= 0) {
        current[idx] = callback;
      }
    } else {
      current[leaf] = callback;
    }
  }
}
