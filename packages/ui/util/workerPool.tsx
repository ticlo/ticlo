import React, {useEffect, useRef, useState} from 'react';
import {Block} from '@ticlo/core';
import {ComponentContext, TicloComp, useBlockValue, type ComponentContextValue} from '@ticlo/react';
import {renderUiNode} from './UiValues.ts';

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function isWorkerSourceSet(value: unknown): boolean {
  return (typeof value === 'string' && value !== '') || isPlainObject(value);
}

export const nonDesignComponentContext: ComponentContextValue<Block | string> = {
  designMode: false,
  select: () => false,
  addSelection: () => false,
};

interface PoolEntry {
  field: string;
  count: number;
  lastPayload?: Record<string, unknown>;
}

function shallowEqualPayload(a: Record<string, unknown> | undefined, b: Record<string, unknown>): boolean {
  if (!a) return false;
  if (a === b) return true;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysB) {
    if (!Object.hasOwn(a, key) || !Object.is(a[key], b[key])) return false;
  }
  return true;
}

/**
 * Manages a hidden `multi-worker` instance for a repeating UI component (table column, expanded row,
 * list item, or group header), instantiating `RepeaterWorker` children only for currently mounted items.
 */
export class UiWorkerPool {
  readonly runtimeField: string;
  readonly hostBlock: Block;
  readonly inputBlock: Block;
  readonly workerBlock: Block;
  private currentSource: unknown;
  private entries = new Map<string, PoolEntry>();
  private nextField = 0;
  private destroyed = false;

  constructor(hostBlock: Block, workerSource: unknown, prefix = '#uiWorkers_') {
    this.hostBlock = hostBlock;
    this.currentSource = workerSource;
    this.runtimeField = `${prefix}${Block.nextUid()}`;
    const host = hostBlock.createOutputBlock(this.runtimeField);
    this.inputBlock = host.createOutputBlock('input');
    this.workerBlock = host.createOutputBlock('worker');
    this.workerBlock.updateValue('#sync', true);
    this.workerBlock.updateValue('#is', 'multi-worker');
    this.workerBlock.updateValue('use', workerSource);
    this.workerBlock.updateValue('input', this.inputBlock);
  }

  acquire(itemKey: string, payload: Record<string, unknown>): string | undefined {
    if (this.destroyed || this.hostBlock._destroyed) return undefined;
    let entry = this.entries.get(itemKey);
    if (!entry) {
      entry = {field: `c${this.nextField++}`, count: 0};
      this.entries.set(itemKey, entry);
    }
    entry.count += 1;
    this.writePayload(entry, payload);
    return entry.field;
  }

  update(itemKey: string, payload: Record<string, unknown>): void {
    if (this.destroyed || this.hostBlock._destroyed) return;
    const entry = this.entries.get(itemKey);
    if (entry) {
      this.writePayload(entry, payload);
    }
  }

  release(itemKey: string): void {
    if (this.destroyed || this.hostBlock._destroyed) return;
    const entry = this.entries.get(itemKey);
    if (!entry) return;
    entry.count -= 1;
    if (entry.count <= 0) {
      this.entries.delete(itemKey);
      this.inputBlock.deleteValue(entry.field);
    }
  }

  setSource(workerSource: unknown): void {
    if (this.destroyed || this.hostBlock._destroyed) return;
    if (!Object.is(workerSource, this.currentSource)) {
      this.currentSource = workerSource;
      this.workerBlock.updateValue('use', workerSource);
    }
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.entries.clear();
    if (!this.hostBlock._destroyed) {
      this.hostBlock.deleteValue(this.runtimeField);
    }
  }

  private writePayload(entry: PoolEntry, payload: Record<string, unknown>): void {
    if (!shallowEqualPayload(entry.lastPayload, payload)) {
      entry.lastPayload = {...payload};
      this.inputBlock.updateValue(entry.field, entry.lastPayload);
    }
  }
}

export interface UiWorkerItemProps {
  pool: UiWorkerPool | undefined;
  itemKey: string;
  payload: Record<string, unknown>;
}

/**
 * Subscribes only to one item's `RepeaterWorker` output rather than the pool's `#output` map,
 * keeping item updates isolated per key.
 */
export const UiWorkerItem = React.memo(function UiWorkerItem({pool, itemKey, payload}: UiWorkerItemProps) {
  const [field, setField] = useState<string | undefined>(undefined);
  const latestPayloadRef = useRef(payload);
  latestPayloadRef.current = payload;

  useEffect(() => {
    if (!pool) {
      setField(undefined);
      return;
    }
    const acquiredField = pool.acquire(itemKey, latestPayloadRef.current);
    setField(acquiredField);
    return () => {
      pool.release(itemKey);
    };
  }, [pool, itemKey]);

  useEffect(() => {
    if (pool && field) {
      pool.update(itemKey, payload);
    }
  }, [pool, field, itemKey, payload]);

  const workersBlock = useBlockValue<Block>(pool?.workerBlock, '#workers');
  const repeater = useBlockValue<Block>(field ? workersBlock : undefined, field ?? '');
  const outputs = useBlockValue<Block>(repeater, '#outputs');
  const returnVal = useBlockValue(outputs, '#return');
  const outputVal = useBlockValue(outputs, '#output');

  const result = returnVal !== undefined ? returnVal : outputVal;

  if (result === undefined || result === null) return null;

  return (
    <ComponentContext.Provider value={nonDesignComponentContext}>
      {result instanceof Block ? <TicloComp block={result} key={result._blockId} /> : (renderUiNode(result) ?? null)}
    </ComponentContext.Provider>
  );
});
