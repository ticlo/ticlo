import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {getInputsArray} from '../../block/FunctonData.ts';
import {type MatrixColumnDesc, isPlainRecord, isUnsafeKey, openValidTable} from '../../util/Table.ts';

const RENAME_FIELDS = ['from', 'to'] as const;

interface RenameRule {
  from: string;
  to: string;
}

/** Pure function that renames, duplicates, or projects table columns while preserving format. */
export class TableRenameColumnsFunction extends PureFunction {
  run(): void {
    const input = this._data.getValue('input');
    const adapter = openValidTable(input);
    if (!adapter) {
      this._data.output(undefined);
      return;
    }

    const rawRules = getInputsArray(this._data, '', 1, RENAME_FIELDS);
    const rules: RenameRule[] = [];
    for (let i = 0; i < rawRules.length; ++i) {
      const rule = rawRules[i];
      if (!rule || typeof rule !== 'object') continue;
      const from = rule.from;
      const to = rule.to;
      if (
        typeof from === 'string' &&
        from !== '' &&
        !isUnsafeKey(from) &&
        typeof to === 'string' &&
        to !== '' &&
        !isUnsafeKey(to)
      ) {
        rules.push({from, to});
      }
    }

    const retain = this._data.getValue('retainColumns') !== false;
    const rows = adapter.rows;
    const rowLen = rows.length;

    if (rules.length === 0) {
      if (retain) {
        this._data.output(input);
        return;
      }
      if (adapter.format === 'matrix') {
        this._data.output({columns: [], rows: rows.map((): unknown[] => [])});
      } else if (adapter.format === 'array') {
        this._data.output(rows.map((): unknown[] => []));
      } else {
        this._data.output(rows.map((): Record<string, unknown> => ({})));
      }
      return;
    }

    if (adapter.format === 'matrix') {
      const outCols: MatrixColumnDesc[] = [];
      const srcIndices: number[] = [];

      if (retain) {
        const fromToTargets = new Map<string, string[]>();
        const targetSet = new Set<string>();
        const seenTargets = new Set<string>();

        for (const {from, to} of rules) {
          targetSet.add(to);
          let list = fromToTargets.get(from);
          if (!list) {
            list = [];
            fromToTargets.set(from, list);
          }
          if (!seenTargets.has(to)) {
            seenTargets.add(to);
            list.push(to);
          }
        }

        for (const col of adapter.columns) {
          if (col.index === undefined) continue;
          const targets = fromToTargets.get(col.name);
          if (targets) {
            for (const target of targets) {
              outCols.push({...(col.desc ?? {name: col.name, type: 'any'}), name: target});
              srcIndices.push(col.index);
            }
          } else if (!targetSet.has(col.name)) {
            outCols.push(col.desc ? {...col.desc} : {name: col.name, type: 'any'});
            srcIndices.push(col.index);
          }
        }

        const sameOrder = srcIndices.length === adapter.columns.length && srcIndices.every((idx, i) => idx === i);
        if (sameOrder) {
          this._data.output({columns: outCols, rows: rows.slice() as unknown[][]});
          return;
        }
      } else {
        const targetPos = new Map<string, number>();
        for (const {from, to} of rules) {
          const col = adapter.columnByName.get(from);
          if (!col || col.index === undefined) continue;
          const desc: MatrixColumnDesc = {...(col.desc ?? {name: to, type: 'any'}), name: to};
          const existingPos = targetPos.get(to);
          if (existingPos !== undefined) {
            outCols[existingPos] = desc;
            srcIndices[existingPos] = col.index;
          } else {
            targetPos.set(to, outCols.length);
            outCols.push(desc);
            srcIndices.push(col.index);
          }
        }
      }

      const colLen = srcIndices.length;
      const nextRows = new Array<unknown[]>(rowLen);
      for (let i = 0; i < rowLen; ++i) {
        const srcRow = rows[i];
        const nextRow = new Array<unknown>(colLen);
        if (Array.isArray(srcRow)) {
          for (let j = 0; j < colLen; ++j) {
            nextRow[j] = srcRow[srcIndices[j]];
          }
        }
        nextRows[i] = nextRow;
      }
      this._data.output({columns: outCols, rows: nextRows});
      return;
    }

    if (adapter.format === 'array') {
      if (retain) {
        this._data.output(input);
        return;
      }
      const srcIndices: number[] = [];
      const targetPos = new Map<string, number>();
      for (const {from, to} of rules) {
        const col = adapter.columnByName.get(from);
        if (!col || col.index === undefined) continue;
        const existingPos = targetPos.get(to);
        if (existingPos !== undefined) {
          srcIndices[existingPos] = col.index;
        } else {
          targetPos.set(to, srcIndices.length);
          srcIndices.push(col.index);
        }
      }
      const colLen = srcIndices.length;
      const nextRows = new Array<unknown[]>(rowLen);
      for (let i = 0; i < rowLen; ++i) {
        const srcRow = rows[i];
        const nextRow = new Array<unknown>(colLen);
        if (Array.isArray(srcRow)) {
          for (let j = 0; j < colLen; ++j) {
            nextRow[j] = srcRow[srcIndices[j]];
          }
        }
        nextRows[i] = nextRow;
      }
      this._data.output(nextRows);
      return;
    }

    // object format
    const ruleLen = rules.length;
    const nextRows = new Array<Record<string, unknown>>(rowLen);

    if (retain) {
      const fromSet = new Set<string>();
      const targetSet = new Set<string>();
      for (let j = 0; j < ruleLen; ++j) {
        fromSet.add(rules[j].from);
        targetSet.add(rules[j].to);
      }

      for (let i = 0; i < rowLen; ++i) {
        const srcRow = rows[i];
        const nextRow: Record<string, unknown> = {};
        if (isPlainRecord(srcRow)) {
          for (const key of Object.keys(srcRow)) {
            if (!isUnsafeKey(key) && !fromSet.has(key) && !targetSet.has(key)) {
              nextRow[key] = Reflect.get(srcRow, key);
            }
          }
          for (let j = 0; j < ruleLen; ++j) {
            const {from, to} = rules[j];
            if (Object.hasOwn(srcRow, from)) {
              nextRow[to] = Reflect.get(srcRow, from);
            }
          }
        }
        nextRows[i] = nextRow;
      }
    } else {
      for (let i = 0; i < rowLen; ++i) {
        const srcRow = rows[i];
        const nextRow: Record<string, unknown> = {};
        if (isPlainRecord(srcRow)) {
          for (let j = 0; j < ruleLen; ++j) {
            const {from, to} = rules[j];
            if (Object.hasOwn(srcRow, from)) {
              nextRow[to] = Reflect.get(srcRow, from);
            }
          }
        }
        nextRows[i] = nextRow;
      }
    }

    this._data.output(nextRows);
  }
}

globalFunctions.addFactory(TableRenameColumnsFunction, {
  id: 'table:rename-columns',
  name: 'rename-columns',
  category: 'table',
  icon: 'svg:table-frame  8+1.5:a/b',
  priority: 1,
  recipient: 'input',
  properties: [
    {name: 'input', type: 'table', pinned: true},
    {name: 'retainColumns', type: 'toggle', default: true},
    {
      name: '',
      type: 'group',
      defaultLen: 1,
      properties: [
        {name: 'from', type: 'string', pinned: true},
        {name: 'to', type: 'string', pinned: true},
      ],
    },
    {name: '#output', type: 'table', readonly: true, pinned: true},
  ],
});
