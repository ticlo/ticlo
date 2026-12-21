import {globalFunctions} from '../../block/FunctionModule.ts';
import {BaseFunction, StatefulFunction} from '../../block/BlockFunction.ts';
import {BlockIO} from '../../block/BlockProperty.ts';
import {ErrorEvent, NO_EMIT} from '../../block/Event.ts';
import {Block} from '../../block/Block.ts';
import {BlockDeepProxy} from '../../block/BlockProxy.ts';
import {FunctionDesc} from '../../block/Descriptor.ts';
import {Logger} from '../../util/Logger.ts';

export const SCRIPT_ERROR = 'ScriptError';

export class JsFunction extends BaseFunction<Block> {
  _compiledFunction: Function;
  _runFunction: Function;
  // whether compiled function is run for the first time
  _preProcessed: boolean;

  constructor(block: Block) {
    super(block);
  }

  // REFACTOR(design.md): MUST expose event-scoped inputs and explicit state to scripts separately.
  getDataProxy() {
    return new Proxy(this._data, BlockDeepProxy);
  }

  inputChanged(input: BlockIO, val: any): boolean {
    // ignore parent implementation of inputChanged
    if (input._name === 'script') {
      this._compiledFunction = null;
      this._runFunction = null;
      this._preProcessed = false;
      return val !== undefined;
    }
    return Boolean(this._runFunction);
  }

  parseFunction(script: string): Function {
    return new Function(script);
  }
  // REFACTOR(design.md): MUST prevent script reads from accessing consumed event values.
  applyFunction(): any {
    if (this._runFunction) {
      return this._runFunction.call(this.getDataProxy());
    }
    return undefined;
  }
  // first time script is compiled
  preProcessCompileResult() {
    let result: unknown;
    try {
      result = this._compiledFunction.call(this.getDataProxy());
    } catch (err) {
      this._compiledFunction = null;
      return new ErrorEvent(SCRIPT_ERROR, err);
    }
    if (typeof result === 'function') {
      // let the function run again
      this._runFunction = result;
    } else {
      this._runFunction = this._compiledFunction;
      return result;
    }
  }

  // REFACTOR(design.md): MUST read event inputs for this delivery; MUST retain prior values only as declared state.
  run(): any {
    let result: unknown;
    if (!this._preProcessed) {
      this._preProcessed = true;
      if (this._compiledFunction == null) {
        const script = this._data.getValue('script');
        if (typeof script === 'string') {
          try {
            this._compiledFunction = this.parseFunction(script);
          } catch (err) {
            return new ErrorEvent(SCRIPT_ERROR, err);
          }
        } else if (script === undefined) {
          this._preProcessed = false;
          return NO_EMIT;
        } else {
          return new ErrorEvent(SCRIPT_ERROR, 'script is not string');
        }
      }
      result = this.preProcessCompileResult();
      if (this._runFunction === this._compiledFunction) {
        return result;
      }
    }
    try {
      result = this.applyFunction();
    } catch (err) {
      return new ErrorEvent(SCRIPT_ERROR, err);
    }

    this._data.output(result);
  }

  cleanup() {
    this._data.output(undefined);
  }

  static registerType(script: string, desc: FunctionDesc, library?: string): boolean {
    try {
      const compiledFunction = new Function(script);

      class CustomScriptFunction extends JsFunction {
        constructor(block: Block) {
          super(block);
          this._compiledFunction = compiledFunction;
        }
      }

      if (!desc.priority) {
        desc.priority = 1;
      }
      if (!desc.mode) {
        desc.mode = 'onLoad';
      }
      desc.src = 'js';

      globalFunctions.addFactory(CustomScriptFunction, desc, library);
      return true;
    } catch (err) {
      Logger.error(
        () =>
          `Failed to compile ${desc.id ?? (library ? `${library}:${desc.name}` : desc.name)} (${err instanceof Error ? err.name : 'invalid script'})`
      );
    }
    return false;
  }
}

globalFunctions.addFactory(JsFunction, {
  name: 'js',
  icon: '-2:js',
  priority: 1,
  properties: [
    {
      name: 'script',
      type: 'string',
      mime: 'text/javascript',
      pinned: true,
    },
    {
      name: '#output',
      type: 'any',
      pinned: true,
      readonly: true,
    },
  ],
  category: 'script',
});
