import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {getInputsArray} from '../../block/FunctonData.ts';
import {
  type MatrixColumnDesc,
  type TableKey,
  buildTableFromMatrix,
  isUnsafeKey,
  openValidTable,
  parseColumnNames,
} from '../../util/Table.ts';
import {
  AGGREGATE_METHODS,
  type AggregateMethod,
  aggregateRows,
  groupRowIndices,
  inferredAggregateColumnType,
  isAggregateMethod,
} from './AggregateHelper.ts';

const AGG_FIELDS = ['column', 'method', 'as'] as const;

interface CompiledAggRule {
  key: TableKey | undefined;
  method: AggregateMethod;
  outName: string;
  desc: MatrixColumnDesc;
}

/** Pure function that groups table rows by one or more columns and aggregates specified columns. */
export class TableGroupByFunction extends PureFunction {
  run(): void {
    const adapter = openValidTable(this._data.getValue('input'));
    if (!adapter) {
      this._data.output(undefined);
      return;
    }

    const groupCols = parseColumnNames(this._data.getValue('groupBy'));
    if (groupCols.length === 0) {
      this._data.output(undefined);
      return;
    }

    const rawRules = getInputsArray(this._data, '', 1, AGG_FIELDS);
    const rules: CompiledAggRule[] = [];
    for (let i = 0; i < rawRules.length; ++i) {
      const rule = rawRules[i];
      if (!rule || typeof rule !== 'object') continue;
      const column = rule.column;
      if (typeof column !== 'string' || column === '') continue;

      const rawMethod = rule.method;
      const method = rawMethod === undefined ? 'sum' : rawMethod;
      if (!isAggregateMethod(method)) {
        this._data.output(undefined);
        return;
      }

      const rawAs = rule.as;
      const outName = typeof rawAs === 'string' && rawAs !== '' && !isUnsafeKey(rawAs) ? rawAs : column;
      const srcDesc = adapter.columnByName.get(column)?.desc;
      rules.push({
        key: adapter.colKey(column),
        method,
        outName,
        desc: {name: outName, type: inferredAggregateColumnType(method, srcDesc?.type)},
      });
    }

    const includeEmpty = Boolean(this._data.getValue('includeEmpty'));
    const useNestedData = Boolean(this._data.getValue('nestedData'));
    const rawSep = this._data.getValue('separator');
    const separator = typeof rawSep === 'string' ? rawSep : ',';

    const groupKeys = groupCols.map((name) => adapter.colKey(name));
    const groups = groupRowIndices(adapter.rows, adapter, groupKeys, !includeEmpty);

    const outCols: MatrixColumnDesc[] = groupCols.map((name) => {
      const srcDesc = adapter.columnByName.get(name)?.desc;
      return srcDesc ? {...srcDesc} : {name, type: 'any'};
    });
    for (const rule of rules) {
      outCols.push(rule.desc);
    }
    if (useNestedData) {
      outCols.push({name: 'nestedData', type: 'table'});
    }

    const gLen = groupCols.length;
    const rLen = rules.length;
    const outRows = new Array<unknown[]>(groups.length);
    const srcRows = adapter.rows;

    for (let i = 0; i < groups.length; ++i) {
      const group = groups[i];
      const bucketRows = new Array<unknown>(group.indices.length);
      for (let k = 0; k < group.indices.length; ++k) {
        bucketRows[k] = srcRows[group.indices[k]];
      }

      const outRow = new Array<unknown>(outCols.length);
      for (let j = 0; j < gLen; ++j) {
        outRow[j] = group.keyValues[j];
      }
      for (let j = 0; j < rLen; ++j) {
        const rule = rules[j];
        outRow[gLen + j] = aggregateRows(bucketRows, adapter, rule.key, rule.method, separator);
      }
      if (useNestedData) {
        outRow[gLen + rLen] = adapter.wrap(bucketRows);
      }
      outRows[i] = outRow;
    }

    this._data.output(buildTableFromMatrix(outCols, outRows, adapter.format));
  }
}

globalFunctions.addFactory(TableGroupByFunction, {
  id: 'table:group-by',
  name: 'group-by',
  category: 'table',
  icon: 'svg:table-frame  11+2:≡',
  priority: 1,
  recipient: 'input',
  properties: [
    {name: 'input', type: 'table', pinned: true},
    {name: 'groupBy', type: 'any', types: ['array', 'string'], pinned: true},
    {
      name: '',
      type: 'group',
      defaultLen: 1,
      properties: [
        {name: 'column', type: 'string', pinned: true},
        {name: 'method', type: 'select', options: AGGREGATE_METHODS, default: 'sum', pinned: true},
        {name: 'as', type: 'string'},
      ],
    },
    {name: '#output', type: 'table', readonly: true, pinned: true},
  ],
  optional: {
    includeEmpty: {name: 'includeEmpty', type: 'toggle', default: false},
    nestedData: {name: 'nestedData', type: 'toggle', default: false},
    separator: {name: 'separator', type: 'string', default: ','},
  },
});
