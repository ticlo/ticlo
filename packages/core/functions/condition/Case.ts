import {PureFunction} from '../../block/BlockFunction.ts';
import {ErrorEvent} from '../../block/Event.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {getInputsLength} from '../../block/FunctonData.ts';
import {DataMap} from '../../util/DataTypes.ts';
import {INVALID_MATCH_MODE, MATCH_MODES, createCaseMatcher} from '../base/Match.ts';

/** Pure function that matches an input against an ordered group of cases and outputs the first match's then value. */
export class CaseFunction extends PureFunction {
  run(): any {
    const input = this._data.getValue('input');
    const mode = this._data.getValue('mode');
    const lenOrArray = this._data.getValue('[]');

    if (mode == null || mode === '=') {
      if (Array.isArray(lenOrArray)) {
        for (let i = 0; i < lenOrArray.length; ++i) {
          const entry = lenOrArray[i];
          if (entry && typeof entry === 'object' && input === (entry as DataMap).case) {
            this._data.output((entry as DataMap).then);
            return;
          }
        }
      } else {
        const len = getInputsLength(this._data, '', 2);
        for (let i = 0; i < len; ++i) {
          if (input === this._data.getValue(`case${i}`)) {
            this._data.output(this._data.getValue(`then${i}`));
            return;
          }
        }
      }
      this._data.output(this._data.getValue('else'));
      return;
    }

    const matcher = createCaseMatcher(mode, input);
    if (matcher === INVALID_MATCH_MODE) {
      this._data.output(undefined);
      return;
    }
    if (matcher === null) {
      this._data.output(this._data.getValue('else'));
      return;
    }

    if (Array.isArray(lenOrArray)) {
      for (let i = 0; i < lenOrArray.length; ++i) {
        const entry = lenOrArray[i];
        if (entry && typeof entry === 'object') {
          const matched = matcher((entry as DataMap).case);
          if (matched instanceof ErrorEvent) {
            this._data.output(undefined);
            return matched;
          }
          if (matched) {
            this._data.output((entry as DataMap).then);
            return;
          }
        }
      }
    } else {
      const len = getInputsLength(this._data, '', 2);
      for (let i = 0; i < len; ++i) {
        const matched = matcher(this._data.getValue(`case${i}`));
        if (matched instanceof ErrorEvent) {
          this._data.output(undefined);
          return matched;
        }
        if (matched) {
          this._data.output(this._data.getValue(`then${i}`));
          return;
        }
      }
    }
    this._data.output(this._data.getValue('else'));
  }
}

globalFunctions.addFactory(CaseFunction, {
  name: 'case',
  icon: 'svg:list-check-3',
  properties: [
    {name: 'input', pinned: true, type: 'any'},
    {name: 'mode', type: 'select', options: MATCH_MODES, default: '='},
    {
      name: '',
      type: 'group',
      defaultLen: 2,
      properties: [
        {name: 'case', type: 'any', pinned: true},
        {name: 'then', type: 'any', pinned: true},
      ],
    },
    {name: 'else', pinned: true, type: 'any'},
    {name: '#output', pinned: true, type: 'any', readonly: true},
  ],
  recipient: 'input',
  category: 'condition',
});
