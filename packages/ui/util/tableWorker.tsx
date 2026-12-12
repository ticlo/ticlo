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
import {ComponentContext, TicloComp, useBlockValue} from '@ticlo/react';
import {renderUiNode} from './UiValues.ts';
import {nonDesignComponentContext, UiWorkerPool} from './workerPool.tsx';

/**
 * Manages a hidden `multi-worker` instance for a single table column (or expanded row template),
 * instantiating `RepeaterWorker` children only for currently mounted rows/cells.
 */
export class TableWorkerPool extends UiWorkerPool {
  constructor(hostBlock: Block, workerSource: unknown) {
    super(hostBlock, workerSource, '#tableWorkers_');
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
