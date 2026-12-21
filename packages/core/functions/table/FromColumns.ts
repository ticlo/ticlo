import {PureFunction} from '../../block/BlockFunction.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {getInputsArray} from '../../block/FunctonData.ts';
import {type MatrixColumnDesc, buildTableFromMatrix, isUnsafeKey} from '../../util/Table.ts';

const FROM_COLUMNS_FORMATS = ['matrix', 'object'] as const;
const FROM_COLUMNS_FIELDS = ['name', 'values'] as const;

/** Pure function that builds a matrix (default) or object table from column arrays. */
export class TableFromColumnsFunction extends PureFunction {
  run(): void {
    const rawEntries = getInputsArray(this._data, '', 2, FROM_COLUMNS_FIELDS);
    const colNames: string[] = [];
    const colValues: unknown[][] = [];
    const colPos = new Map<string, number>();
    let rowCount = 0;

    for (let i = 0; i < rawEntries.length; ++i) {
      const entry = rawEntries[i];
      if (!entry || typeof entry !== 'object') continue;
      const name = entry.name;
      const values = entry.values;
      if (typeof name !== 'string' || name === '' || isUnsafeKey(name) || !Array.isArray(values)) {
        continue;
      }
      if (values.length > rowCount) {
        rowCount = values.length;
      }
      const existing = colPos.get(name);
      if (existing !== undefined) {
        colValues[existing] = values;
      } else {
        colPos.set(name, colNames.length);
        colNames.push(name);
        colValues.push(values);
      }
    }

    if (colNames.length === 0) {
      this._data.output(undefined);
      return;
    }

    const rawFormat = this._data.getValue('format');
    const targetFormat = rawFormat === 'object' ? 'object' : 'matrix';
    const outCols: MatrixColumnDesc[] = colNames.map((name) => ({name, type: 'any'}));
    const colLen = colNames.length;
    const outRows = new Array<unknown[]>(rowCount);

    for (let i = 0; i < rowCount; ++i) {
      const row = new Array<unknown>(colLen);
      for (let j = 0; j < colLen; ++j) {
        const arr = colValues[j];
        row[j] = i < arr.length ? arr[i] : undefined;
      }
      outRows[i] = row;
    }

    this._data.output(buildTableFromMatrix(outCols, outRows, targetFormat));
  }
}

globalFunctions.addFactory(TableFromColumnsFunction, {
  id: 'table:from-columns',
  name: 'from-columns',
  category: 'table',
  icon: 'svg:table-frame  12+2:||',
  priority: 1,
  properties: [
    {name: 'format', type: 'select', options: FROM_COLUMNS_FORMATS, default: 'matrix', pinned: true},
    {
      name: '',
      type: 'group',
      defaultLen: 2,
      properties: [
        {name: 'name', type: 'string', pinned: true},
        {name: 'values', type: 'array', pinned: true},
      ],
    },
    {name: '#output', type: 'table', readonly: true, pinned: true},
  ],
});
