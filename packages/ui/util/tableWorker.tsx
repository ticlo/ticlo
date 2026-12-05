import React, {useEffect, useRef, useState} from 'react';
import {
  Block,
  BlockProperty,
  Event,
  EventType,
  isPlainRecord,
  isTableEditAction,
  type TableEditAction,
} from '@ticlo/core';
import {ComponentContext, TicloComp, useBlockValue, type ComponentContextValue} from '@ticlo/react';
import {renderUiNode} from './UiValues.ts';

const nonDesignComponentContext: ComponentContextValue<Block | string> = {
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
 * Manages a hidden `multi-worker` instance for a single table column (or expanded row template),
 * instantiating `RepeaterWorker` children only for currently mounted rows/cells.
 */
export class TableWorkerPool {
  readonly runtimeField: string;
  readonly hostBlock: Block;
  readonly inputBlock: Block;
  readonly workerBlock: Block;
  private currentSource: unknown;
  private entries = new Map<string, PoolEntry>();
  private nextField = 0;
  private destroyed = false;

  constructor(hostBlock: Block, workerSource: unknown) {
    this.hostBlock = hostBlock;
    this.currentSource = workerSource;
    this.runtimeField = `#tableWorkers_${Block.nextUid()}`;
    const host = hostBlock.createOutputBlock(this.runtimeField);
    this.inputBlock = host.createOutputBlock('input');
    this.workerBlock = host.createOutputBlock('worker');
    this.workerBlock.updateValue('#sync', true);
    this.workerBlock.updateValue('#is', 'multi-worker');
    this.workerBlock.updateValue('use', workerSource);
    this.workerBlock.updateValue('input', this.inputBlock);
  }

  acquire(cellKey: string, payload: Record<string, unknown>): string | undefined {
    if (this.destroyed || this.hostBlock._destroyed) return undefined;
    let entry = this.entries.get(cellKey);
    if (!entry) {
      entry = {field: `c${this.nextField++}`, count: 0};
      this.entries.set(cellKey, entry);
    }
    entry.count += 1;
    this.writePayload(entry, payload);
    return entry.field;
  }

  update(cellKey: string, payload: Record<string, unknown>): void {
    if (this.destroyed || this.hostBlock._destroyed) return;
    const entry = this.entries.get(cellKey);
    if (entry) {
      this.writePayload(entry, payload);
    }
  }

  release(cellKey: string): void {
    if (this.destroyed || this.hostBlock._destroyed) return;
    const entry = this.entries.get(cellKey);
    if (!entry) return;
    entry.count -= 1;
    if (entry.count <= 0) {
      this.entries.delete(cellKey);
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

export interface TableWorkerCellProps {
  pool: TableWorkerPool | undefined;
  cellKey: string;
  payload: Record<string, unknown>;
  realRowKey?: string | number;
  onEditAction?: (action: TableEditAction) => void;
}

/**
 * Subscribes only to one cell's `RepeaterWorker` output rather than the pool's `#output` map,
 * keeping cell updates isolated per rowKey + columnKey, and forwards worker edit events
 * (`onCommit`, `onDelete`, `onEdit`) back to the host table.
 */
export const TableWorkerCell = React.memo(function TableWorkerCell({
  pool,
  cellKey,
  payload,
  realRowKey,
  onEditAction,
}: TableWorkerCellProps) {
  const [field, setField] = useState<string | undefined>(undefined);
  const latestPayloadRef = useRef(payload);
  latestPayloadRef.current = payload;
  const realRowKeyRef = useRef(realRowKey);
  realRowKeyRef.current = realRowKey;
  const onEditActionRef = useRef(onEditAction);
  onEditActionRef.current = onEditAction;

  useEffect(() => {
    if (!pool) {
      setField(undefined);
      return;
    }
    const acquiredField = pool.acquire(cellKey, latestPayloadRef.current);
    setField(acquiredField);
    return () => {
      pool.release(cellKey);
    };
  }, [pool, cellKey]);

  useEffect(() => {
    if (pool && field) {
      pool.update(cellKey, payload);
    }
  }, [pool, field, cellKey, payload]);

  const workersBlock = useBlockValue<Block>(pool?.workerBlock, '#workers');
  const repeater = useBlockValue<Block>(field ? workersBlock : undefined, field ?? '');
  const outputs = useBlockValue<Block>(repeater, '#outputs');
  const returnVal = useBlockValue(outputs, '#return');
  const outputVal = useBlockValue(outputs, '#output');

  useEffect(() => {
    if (!(outputs instanceof Block)) return;
    const watcher = {
      onChildChange(prop: BlockProperty) {
        const name = prop._name;
        if (name !== 'onCommit' && name !== 'onDelete' && name !== 'onEdit') return;
        const handler = onEditActionRef.current;
        if (!handler) return;
        const val = prop.getValue();
        if (Event.check(val) !== EventType.TRIGGER) return;

        const ctx = latestPayloadRef.current;
        const row = ctx.row;
        const rowIndex = typeof ctx.rowIndex === 'number' ? ctx.rowIndex : undefined;
        const rowKey = realRowKeyRef.current;
        const column = typeof ctx.column === 'string' && ctx.column !== '' ? ctx.column : undefined;
        const prevValue = ctx.value;

        if (name === 'onCommit') {
          const valuesProp = outputs.getProperty('values', false);
          const rawValues = valuesProp ? valuesProp.getValue() : undefined;
          if (isPlainRecord(rawValues)) {
            handler({
              action: 'updateRow',
              ...(rowKey !== undefined ? {rowKey} : undefined),
              ...(rowIndex !== undefined ? {rowIndex} : undefined),
              values: {...rawValues},
              ...(row !== undefined ? {row} : undefined),
            });
          } else if (column) {
            handler({
              action: 'updateCell',
              ...(rowKey !== undefined ? {rowKey} : undefined),
              ...(rowIndex !== undefined ? {rowIndex} : undefined),
              column,
              value: outputs.getValue('value'),
              prevValue,
              ...(row !== undefined ? {row} : undefined),
            });
          }
          return;
        }

        if (name === 'onDelete') {
          handler({
            action: 'deleteRow',
            ...(rowKey !== undefined ? {rowKey} : undefined),
            ...(rowIndex !== undefined ? {rowIndex} : undefined),
            ...(row !== undefined ? {row} : undefined),
          });
          return;
        }

        const raw = val instanceof Event ? val.data : val;
        if (!isPlainRecord(raw)) return;
        const merged: Record<string, unknown> = {...raw};
        if (merged.action !== 'addRow' && merged.action !== 'replaceAll') {
          if (merged.rowKey === undefined && rowKey !== undefined) merged.rowKey = rowKey;
          if (merged.rowIndex === undefined && rowIndex !== undefined) merged.rowIndex = rowIndex;
          if (merged.row === undefined && row !== undefined) merged.row = row;
        }
        if (merged.action === 'updateCell') {
          if ((typeof merged.column !== 'string' || merged.column === '') && column) {
            merged.column = column;
          }
          if (!Object.hasOwn(merged, 'prevValue') && prevValue !== undefined) {
            merged.prevValue = prevValue;
          }
        }
        if (isTableEditAction(merged)) {
          handler(merged);
        }
      },
    };
    outputs.watch(watcher);
    return () => {
      outputs.unwatch(watcher);
    };
  }, [outputs]);

  const result = returnVal !== undefined ? returnVal : outputVal;

  if (result === undefined || result === null) return null;

  return (
    <ComponentContext.Provider value={nonDesignComponentContext}>
      {result instanceof Block ? <TicloComp block={result} key={result._blockId} /> : (renderUiNode(result) ?? null)}
    </ComponentContext.Provider>
  );
});
