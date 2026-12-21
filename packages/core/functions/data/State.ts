import {BaseFunction} from '../../block/BlockFunction.ts';
import type {BlockIO} from '../../block/BlockProperty.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {type Block} from '../../block/Block.ts';
import {isDataMap, isPrimitiveType} from '../../util/DataTypes.ts';
import {Resolver} from '../../block/Resolver.ts';
import {getInputsArray, getInputsLength} from '../../block/FunctonData.ts';

const stateInput = /^input\d+$/;

export class StateFunction extends BaseFunction<Block> {
  inputChanged(input: BlockIO): boolean {
    // inputN bindings locate the properties that writeState updates.
    return !input.isBound() || !stateInput.test(input._name);
  }

  // REFACTOR(design.md): MUST declare writes as explicit state transitions, separate from transient events.
  writeState() {
    if (!this._data) {
      // _data is null when function is destroyed
      return;
    }
    const savable = this._data.getValue('savable');
    const states = getInputsArray(this._data, '', 1, ['input', 'target']);
    const len = states.length;
    for (let i = 0; i < len; ++i) {
      const state = states[i];
      if (isDataMap(state)) {
        const {input, target} = state;
        if (!Object.is(input, target)) {
          const inputProp = this._data.getProperty(`input${i}`);
          const sourceProp = inputProp?._bindingSource?.getProperty();
          if (sourceProp) {
            if (savable) {
              sourceProp.setValue(target);
            } else {
              sourceProp.updateValue(target);
            }
          }
        }
      }
    }
  }

  // REFACTOR(design.md): MUST transfer input into declared state and release async references on completion.
  run() {
    const isAsync = this._data.getValue('async');
    if (isAsync) {
      return new Promise((resolve) => {
        Resolver.callLater(() => {
          this.writeState();
          resolve(undefined);
        });
      });
    } else {
      this.writeState();
    }
  }

  cleanup() {
    const savable = this._data.getValue('savable');
    if (!savable) {
      const len = getInputsLength(this._data, '', 1);
      for (let i = 0; i < len; ++i) {
        const inputProp = this._data.getProperty(`input${i}`);
        const sourceProp = inputProp?._bindingSource?.getProperty();
        if (sourceProp) {
          sourceProp.revertUpdate();
        }
      }
    }
  }
}

const API = {
  commands: {
    saveSnapshot: (block: Block, params: {[key: string]: any}, readonly: boolean) => {
      if (readonly) return;
      const property = params?.property;
      const states = getInputsArray(block, '', 1, ['input', 'target']);
      const len = states.length;
      for (let i = 0; i < len; ++i) {
        const state = states[i];
        if (isDataMap(state)) {
          const {input, target} = state;
          if (input !== target && isPrimitiveType(input)) {
            block.setValue(`target${i}`, input);
          }
        }
      }
    },
  },
};

globalFunctions.addFactory(
  StateFunction,
  {
    name: 'set-state',
    icon: 'svg:code-branch',
    mode: 'onCall',
    priority: 1,
    properties: [
      {
        name: '',
        type: 'group',
        defaultLen: 1,
        properties: [
          {name: 'input', type: 'any', pinned: true},
          {name: 'target', type: 'any', pinned: true},
        ],
      },
      {name: 'savable', type: 'toggle'},
      {name: 'async', type: 'toggle'},
    ],
    commands: {
      saveSnapshot: {parameters: []},
    },
    category: 'data',
    color: '1bb',
  },
  undefined,
  API
);
