import {PureFunction} from '../../block/BlockFunction.ts';
import {ErrorEvent} from '../../block/Event.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {getInputsArray} from '../../block/FunctonData.ts';
import {type TableKey, openValidTable} from '../../util/Table.ts';
import {ELEMENT_MATCH_MODES, INVALID_MATCH_MODE, createArrayMatcher} from '../base/Match.ts';

const TABLE_FILTER_LOGICS = ['and', 'or'] as const;
const RULE_FIELDS = ['column', 'mode', 'value'] as const;

interface CompiledRule {
  key: TableKey | undefined;
  predicate: (value: unknown) => boolean;
}

/** Pure function that filters table rows using declarative column matching rules. */
export class TableFilterFunction extends PureFunction {
  run(): any {
    const input = this._data.getValue('input');
    const adapter = openValidTable(input);
    if (!adapter) {
      this._data.output(undefined);
      return;
    }

    const rawRules = getInputsArray(this._data, '', 1, RULE_FIELDS);
    const negate = Boolean(this._data.getValue('negate'));
    const useOr = this._data.getValue('logic') === 'or';

    const rules: CompiledRule[] = [];
    for (let i = 0; i < rawRules.length; ++i) {
      const rule = rawRules[i];
      if (!rule || typeof rule !== 'object') continue;
      const column = rule.column;
      if (typeof column !== 'string' || column === '') continue;

      const mode = rule.mode;
      const value = rule.value;
      let predicate: (cell: unknown) => boolean;

      if (mode == null || mode === '=') {
        predicate = (cell) => cell === value;
      } else {
        const matcher = createArrayMatcher(mode, value);
        if (matcher === INVALID_MATCH_MODE) {
          this._data.output(undefined);
          return;
        }
        if (matcher instanceof ErrorEvent) {
          this._data.output(undefined);
          return matcher;
        }
        predicate = matcher ?? (() => false);
      }

      rules.push({key: adapter.colKey(column), predicate});
    }

    if (rules.length === 0) {
      this._data.output(negate ? adapter.wrap([]) : input);
      return;
    }

    const rows = adapter.rows;
    const ruleLen = rules.length;
    const nextRows: unknown[] = [];

    for (let i = 0; i < rows.length; ++i) {
      const row = rows[i];
      let matched = !useOr;
      for (let j = 0; j < ruleLen; ++j) {
        const rule = rules[j];
        const ok = rule.predicate(adapter.readCell(row, rule.key));
        if (useOr) {
          if (ok) {
            matched = true;
            break;
          }
        } else if (!ok) {
          matched = false;
          break;
        }
      }
      if (negate ? !matched : matched) {
        nextRows.push(row);
      }
    }

    this._data.output(adapter.wrap(nextRows));
  }
}

globalFunctions.addFactory(TableFilterFunction, {
  id: 'table:filter',
  name: 'filter',
  category: 'table',
  icon: 'svg:table-frame  10+2:▽',
  priority: 1,
  recipient: 'input',
  properties: [
    {name: 'input', type: 'table', pinned: true},
    {name: 'logic', type: 'select', options: TABLE_FILTER_LOGICS, default: 'and'},
    {
      name: '',
      type: 'group',
      defaultLen: 1,
      properties: [
        {name: 'column', type: 'string', pinned: true},
        {name: 'mode', type: 'select', options: ELEMENT_MATCH_MODES, default: '=', pinned: true},
        {name: 'value', type: 'any', pinned: true},
      ],
    },
    {name: '#output', type: 'table', readonly: true, pinned: true},
  ],
  optional: {
    negate: {name: 'negate', type: 'toggle', default: false},
  },
});
