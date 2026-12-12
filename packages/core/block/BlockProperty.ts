import {PropDispatcher, PropListener, Destroyable} from './Dispatcher.ts';
import {Block} from './Block.ts';
import {DataMap, isSavedBlock} from '../util/DataTypes.ts';

export interface BlockBindingSource extends PropDispatcher<any>, Destroyable {
  getProperty(): BlockProperty;
  getSourceProperty?(): BlockProperty;
}

export interface BlockPropertyEvent {
  error?: string;
  bind?: string | null;
  listener?: PropListener<any> | null;
}

export interface BlockPropertySubscriber {
  onPropertyEvent(change: BlockPropertyEvent): void;
}

// A property owns three related states: `_saved` is what persistence writes,
// `_value` is the current runtime value, and `_bindingSource` can replace both
// with a live subscription. Most editing APIs work by moving between those states.
export class BlockProperty extends PropDispatcher<any> implements PropListener<any>, BlockBindingSource {
  readonly _block: Block;
  readonly _name: string;
  // REFACTOR(design.md): MUST replace path-only bindings with explicit wire IDs and endpoint port IDs.
  _bindingPath: string;
  // REFACTOR(design.md): Wire ownership MUST control subscription and pending-delivery cancellation.
  _bindingSource: BlockBindingSource;
  _bindingBlockSlot: BindingBlockSlot;

  _saved: unknown;

  getName() {
    return this._name;
  }

  constructor(block: Block, name: string) {
    super();
    this._block = block;
    this._name = name;
  }

  getProperty() {
    return this;
  }

  onSourceChange(prop: PropDispatcher<any>) {
    // do nothing
  }

  _valueChanged(saved?: boolean) {
    // to be overridden
  }

  updateValue(val: unknown): boolean {
    return this.onChange(val);
  }

  revertUpdate() {
    let val: unknown;
    if (this._saved !== undefined) {
      val = this._saved;
    } else if (this._bindingSource) {
      const source = this._bindingSource.getProperty();
      val = source ? source.getValue() : this._bindingSource.getValue();
    } else {
      return;
    }
    if (!Object.is(this._value, val)) {
      this.onChange(val);
    }
  }

  // REFACTOR(design.md): MUST separate persistent configuration/state updates from short-lived port deliveries.
  onChange(val: unknown, save?: boolean): boolean {
    if (Object.is(this._value, val)) {
      if (save && !Object.is(this._saved, val)) {
        this._saved = val;
      }
      return false;
    }
    if (this._value instanceof Block) {
      if (this._value._prop === this) {
        this._value.destroy();
      }
      if (this._saved === this._value) {
        this._saved = undefined;
      }
    }
    this._value = val;
    if (save) {
      this._saved = val;
    }
    this._valueChanged(save);
    this._dispatch();
    return true;
  }

  // output the value but doesn't notify the function
  // to be overriden in BlockIo
  // REFACTOR(design.md): Emitting an output MUST NOT leave its payload in the property cache.
  setOutput(val: unknown): boolean {
    return this.onChange(val);
  }

  // REFACTOR(design.md): MUST distinguish a persistent state edit from cancelling an attached wire.
  setValue(val: unknown) {
    if (this._bindingSource) {
      // A direct user value clears the binding and its binding Block, if present.
      this._bindingSource.unlisten(this);
      if (this._bindingBlockSlot) {
        this._bindingBlockSlot.setValue(undefined);
        this._bindingBlockSlot = null;
      }
      this._bindingPath = null;
      this._bindingSource = null;
      if (this._subscribers) {
        this.addEvent({bind: null});
      }
    }
    this.onChange(val, true);
  }

  isCleared() {
    return this._bindingPath == null && this._saved === undefined;
  }

  // REFACTOR(design.md): MUST NOT expose consumed input/output event payloads as latest values.
  getValue() {
    return this._value;
  }

  // REFACTOR(design.md): MUST create or remove an explicit wire rather than storing only a source path.
  setBinding(path: string) {
    if (path === this._bindingPath) return;

    if (this._bindingSource) {
      this._bindingSource.unlisten(this);
    }
    if (this._bindingBlockSlot) {
      this._bindingBlockSlot.setValue(undefined);
      this._bindingBlockSlot = null;
    }
    this._bindingPath = path;

    if (path != null) {
      this._saved = undefined;
      this._bindingSource = this._block.createBinding(path, this);
    } else {
      this._bindingSource = null;
      this.onChange(undefined, true);
    }
    if (this._subscribers) {
      this.addEvent({bind: path});
    }
  }

  // REFACTOR(design.md): MUST replace implicit raw subscriptions with owned wires and cancellable deliveries.
  _listenRaw(source: BlockBindingSource) {
    if (this._bindingSource) {
      if (source === this._bindingSource) {
        return;
      }
      this._bindingSource.unlisten(this);
      this._bindingPath = null;
    }
    this._bindingSource = source;
    source.listen(this);
    if (this._subscribers) {
      this.addEvent({bind: null});
    }
  }

  isBound(): boolean {
    return this._bindingPath != null || Boolean(this._bindingSource);
  }

  *getBindingTargets(): IterableIterator<BlockProperty> {
    for (const listener of this._listeners) {
      if (
        listener instanceof BlockProperty &&
        listener._bindingPath &&
        listener._bindingSource?.getProperty() === this
      ) {
        yield listener;
      }
    }
  }

  getBindingSource(): BlockProperty {
    if (!this._bindingPath || !this._bindingSource) return null;
    let source = this._bindingSource.getSourceProperty?.() ?? this._bindingSource.getProperty();
    while (source instanceof ContextProperty && source._saved === undefined && source._bindingPath == null) {
      const parent = source._bindingSource?.getProperty();
      if (!parent || parent === source) break;
      source = parent;
    }
    return source && !source._block._destroyed ? source : null;
  }

  setBindingBlockSlot(prop: BindingBlockSlot) {
    this._bindingBlockSlot = prop;
  }

  _saveValue(): unknown {
    if (this._saved !== undefined) {
      if (this._saved instanceof Block) {
        return this._saved._save();
      }
      if (isSavedBlock(this._saved)) {
        // Objects containing #is or ~#is would otherwise be parsed as child
        // blocks on load, so wrap them to preserve them as plain values.
        return {'#is': this._saved};
      }
      return this._saved;
    }
  }

  // REFACTOR(design.md): MUST persist explicit wire identity and metadata instead of a binding path.
  _saveBinding(): unknown {
    if (this._bindingBlockSlot) {
      return this._bindingBlockSlot.__save();
    }
    return this._bindingPath;
  }

  // REFACTOR(design.md): MUST save wire IDs, endpoints, execution order, and route points with the flow.
  _saveToMap(map: DataMap) {
    if (this._bindingPath) {
      map[`~${this._name}`] = this._saveBinding();
    } else {
      const saved = this._saveValue();
      if (saved !== undefined) {
        map[this._name] = saved;
      }
    }
  }

  // REFACTOR(design.md): MUST load versioned port and wire records without converting an existing block's type in place.
  _load(val: unknown) {
    if (isSavedBlock(val)) {
      if (typeof val['#is'] === 'object') {
        // not a saved block, but a wrapped object
        this.onChange(val['#is'], true);
        return;
      }
      const block = this.createBlock(undefined);
      block._load(val);
      this.onChange(block, true);
    } else {
      this.onChange(val, true);
    }
  }

  _loadBindingBlock(data: DataMap, live = false) {
    const bindingBlock = this._block.createBindingBlock(this._name);
    if (live) bindingBlock._liveUpdate(data);
    else bindingBlock._load(data);
  }

  // REFACTOR(design.md): MUST apply graph edits and wire subscriptions together; MUST NOT replay transient values.
  _liveUpdate(val: unknown) {
    if (this._bindingSource) {
      // Live updates represent authoritative saved data, so any local binding is
      // detached before the new saved/runtime state is applied.
      this._bindingSource.unlisten(this);
      this._bindingSource = null;
      this._bindingPath = null;
      if (this._subscribers) {
        this.addEvent({bind: null});
      }
    }
    if (isSavedBlock(val)) {
      if (typeof val['#is'] === 'object') {
        // not a saved block, but a wrapped object
        this.onChange(val['#is'], true);
        return;
      }
      if (this._saved instanceof Block) {
        this._saved._liveUpdate(val);
      } else {
        // just do a normal loading
        const block = this.createBlock(undefined);
        block._load(val);
        this.onChange(block, true);
      }
    } else if (val !== this._saved) {
      this.onChange(val, true);
    }
  }
  // clear saved value and binding path if they exist, otherwise leave runtime value unchanged
  _liveClear() {
    if (this._bindingPath || this._saved !== undefined) {
      this.setValue(undefined);
    }
  }

  _subscribers: Set<BlockPropertySubscriber>;

  subscribe(subscriber: BlockPropertySubscriber) {
    if (this._subscribers == null) {
      this._subscribers = new Set<BlockPropertySubscriber>();
    }
    this._subscribers.add(subscriber);
  }

  unsubscribe(subscriber: BlockPropertySubscriber) {
    if (!this._subscribers) {
      return;
    }
    this._subscribers.delete(subscriber);
    if (this._subscribers.size === 0) {
      this._subscribers = null;
    }
  }

  addEvent(event: BlockPropertyEvent) {
    for (const subscriber of this._subscribers) {
      subscriber.onPropertyEvent(event);
    }
  }

  // REFACTOR(design.md): Attaching a listener MUST NOT replay a consumed input or output event.
  listen(listener: PropListener<any>) {
    this._listeners.add(listener);
    listener.onSourceChange?.(this);
    if (!this._updating) {
      // skip extra update if it's already in updating iteration
      listener.onChange(this._value);
    }
    if (this._subscribers) {
      this.addEvent({listener});
    }
  }

  unlisten(listener: PropListener<any>) {
    if (this._listeners) {
      this._listeners.delete(listener);
      if (this._subscribers) {
        this.addEvent({listener: null});
      }
    }
  }

  // REFACTOR(design.md): MUST create a fixed-type block with its own persistent identity.
  createBlock(save: boolean) {
    const block = new Block(this._block._flow, this._block, this);
    if (save) {
      this.setValue(block);
    } else if (save === false) {
      this.onChange(block);
    }
    // skip value change when save is undefined
    return block;
  }

  // REFACTOR(design.md): MUST detach owned wires and cancel their queued deliveries before releasing the property.
  destroy() {
    if (!this._listeners) {
      return;
    }
    if (this._bindingSource) {
      this._bindingSource.unlisten(this);
      this._bindingSource = null;
    }
    if (this._value instanceof Block && this._value._prop === this) {
      this._value.destroy();
    }
    for (const listener of this._listeners) {
      listener.onSourceChange?.(null);
    }
    this._listeners = null;
    this._subscribers = null;
    // TODO ?
  }

  isDestroyed() {
    return (
      this._block._destroyed || !this._listeners // maybe destroy is not called but block is in the middle of destroy()
    );
  }
}

export class BlockIO extends BlockProperty {
  constructor(block: Block, name: string) {
    super(block, name);
    if (block._ioCache) {
      block._ioCache.set(name, this);
    }
  }

  // REFACTOR(design.md): MUST treat the input as one delivery and release it after the function handles it.
  _valueChanged(saved?: boolean) {
    if (!this._outputing) {
      this._block.inputChanged(this, this._value);
    }
    if (this._block._watchers) {
      this._block._onChildChanged(this, saved);
    }
  }

  _outputing: boolean = false;

  // outputs the value but doesn't notify the function
  // REFACTOR(design.md): MUST forward an immutable output delivery without retaining it as the latest value.
  setOutput(val: unknown): boolean {
    this._outputing = true;
    const changed = this.onChange(val);
    this._outputing = false;
    return changed;
  }
}

export class BlockConfig extends BlockProperty {
  _valueChanged(saved?: boolean) {
    if (!this._outputing) {
      this._block.configChanged(this, this._value);
    }
    if (this._block._watchers) {
      this._block._onChildChanged(this, saved);
    }
  }

  _outputing: boolean = false;

  // outputs the value but doesn't notify the function
  setOutput(val: unknown): boolean {
    this._outputing = true;
    const changed = this.onChange(val);
    this._outputing = false;
    return changed;
  }
}

export class BlockAddon extends BlockProperty {
  _valueChanged(saved?: boolean) {
    if (this._block._watchers) {
      this._block._onChildChanged(this, saved);
    }
  }
}

export class ContextProperty extends BlockIO {
  constructor(block: Block, name: string) {
    super(block, name);
    this.listenToParentGlobal();
  }

  onChange(val: unknown, save?: boolean): boolean {
    const changed = super.onChange(val, save);
    if (save) this.checkInUse();
    return changed && Boolean(save);
  }

  unlisten(listener: PropListener<any>) {
    super.unlisten(listener);
    this.checkInUse();
  }

  setBinding(path: string) {
    super.setBinding(path);
    this.checkInUse();
  }

  checkInUse() {
    if (this._saved === undefined && this._bindingPath == null) {
      if (!this._listeners || this._listeners.size === 0) {
        // Context properties are demand-created mirrors of parent/global values.
        // Drop the local mirror once nothing listens to or overrides it.
        this._block._props.delete(this._name);
        if (this._block._ioCache) {
          this._block._ioCache.delete(this._name);
        }
        this.destroy();
      } else {
        this.listenToParentGlobal();
      }
    }
  }

  listenToParentGlobal() {
    this._listenRaw(this._block._flow.getParentContextProperty(this._name));
  }
}

// Runtime storage for a binding Block in a ~ binding slot.
export class BindingBlockSlot extends BlockProperty {
  // Save the binding Block through the property it supplies.
  _saveValue(): unknown {
    return undefined;
  }

  // call the raw save function
  __save(): unknown {
    if (this._saved instanceof Block) {
      return this._saved._save();
    } else {
      return undefined;
    }
  }
}
