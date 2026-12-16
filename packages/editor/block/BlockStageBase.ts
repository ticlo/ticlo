import React from 'react';
import {
  ClientConn,
  DataMap,
  deepEqual,
  forAllPathsBetween,
  splitPathName,
  ValueSubscriber,
  ValueUpdate,
} from '@ticlo/core/editor.ts';
import {DragState} from 'rc-dock';
import {BlockItem, FieldItem, Stage} from './Field.tsx';
import {LazyUpdateComponent} from '../component/LazyUpdateComponent.tsx';
import {TicloCurrentFlowContext} from '../component/LayoutContext.ts';
import {getFuncModulePath} from '../util/FunctionModule.ts';
import {requestCallbacks} from '../util/RequestCallbacks.ts';

export interface StagePropsBase {
  conn: ClientConn;
  basePath: string;
  funcModule?: string;
  style?: React.CSSProperties;
  onSelect?: (paths: string[]) => void;
}

function snapXY(x: number, y: number): [number, number] {
  const xi = Math.round(x);
  const yi = Math.round(y);
  const xm = xi % 24;
  const ym = yi % 24;
  const dx = Math.abs(xm - 12);
  const dy = Math.abs(ym - 12);
  if (dx + dy + Math.max(dx, dy) < 10) {
    return [xi - xm + 12, yi - ym + 12];
  }
  if (dy < 3) {
    return [xi, yi - ym + 12];
  }
  return [xi, yi];
}

export abstract class BlockStageBase<Props extends StagePropsBase, State>
  extends LazyUpdateComponent<Props, State>
  implements Stage
{
  static contextType = TicloCurrentFlowContext;
  declare context: React.ContextType<typeof TicloCurrentFlowContext>;

  get policy() {
    return this.props.conn.getEditPolicyView();
  }

  getConn() {
    return this.props.conn;
  }

  componentDidUpdate(prevProps: Readonly<Props>, prevState: Readonly<State>) {
    if (prevProps.conn !== this.props.conn) {
      for (const block of this._blocks.values()) block.forceRendererChildren();
    }
    if (
      this.selectedChildren.size &&
      (prevProps.basePath !== this.props.basePath || prevProps.conn.getBaseConn() !== this.props.conn.getBaseConn())
    )
      this.select([]);
  }

  abstract getRefElement(): HTMLElement;

  abstract getRootElement(): HTMLElement;

  abstract focus(): void;

  abstract onChildrenSizeChanged(): void;

  // automatic block location
  nextBlockX = 0;
  nextBlockY = 0;

  /** order of new block's auto position
   * 0 1 4 9
   * 2 3 5 A
   * 6 7 8 B
   * C D E F
   */
  getNextXYW() {
    const result: [number, number, number] = [this.nextBlockX * 192 + 36, this.nextBlockY * 192 + 36, 143];
    if (this.nextBlockX === this.nextBlockY) {
      this.nextBlockX = this.nextBlockY + 1;
      this.nextBlockY = 0;
    } else if (this.nextBlockY > this.nextBlockX) {
      this.nextBlockX++;
    } else {
      this.nextBlockY++;
      if (this.nextBlockX === this.nextBlockY) {
        this.nextBlockX = 0;
      }
    }
    return result;
  }

  _staticPath: string;

  _blocks: Map<string, BlockItem> = new Map<string, BlockItem>();
  _blockLinks: Map<string, Set<BlockItem>> = new Map<string, Set<BlockItem>>();
  _fields: Map<string, FieldItem> = new Map<string, FieldItem>();
  _fieldLinks: Map<string, Set<FieldItem>> = new Map<string, Set<FieldItem>>();
  _funcModule: string;

  getFuncModule(): string {
    return this.props.funcModule ?? this._funcModule ?? this.props.basePath;
  }

  onBlockDescScopeChanged(): void {
    for (const [, blockItem] of this._blocks) {
      blockItem.onDescScopeChanged();
    }
  }

  // Outline descendants, including addons, have no BlockItem of their own on this canvas.
  protected selectedChildren = new Map<string, () => void>();

  select = (paths: string[]) => {
    const {basePath, conn} = this.props;
    const prefix = basePath ? `${basePath}.` : '';
    for (const path of this.selectedChildren.keys()) {
      if (!paths.includes(path)) this.deselectChild(path);
    }
    const [parentPath, name] = paths.length === 1 ? splitPathName(paths[0]) : [];
    for (const block of this._blocks.values()) {
      block.setSelected(paths.includes(block.path));
      block.setSelectedAddon(block.path === parentPath && name.startsWith('#-') ? paths[0] : null);
    }
    if (paths.length === 1 && paths[0] === basePath) {
      this.onSelectBase();
      return;
    }
    for (const path of paths) {
      if (this._blocks.has(path) || this.selectedChildren.has(path)) continue;
      if (!path.startsWith(prefix) || path.indexOf('.', prefix.length) < 0) continue;
      // The property list and Outline share this subscription. Losing its source
      // means this block was removed or replaced, even if its path is reused.
      const key = `${path}.#is`;
      const listener = {onError: () => this.deselectChild(path, true)};
      this.selectedChildren.set(path, () => conn.unsubscribe(key, listener));
      conn.subscribe(key, listener);
    }
    this.onSelect();
  };

  private getSelectedPaths() {
    const paths = [...this.selectedChildren.keys()];
    for (const block of this._blocks.values()) {
      if (block.selected) paths.push(block.path);
    }
    return paths;
  }

  onSelect() {
    this.onSelectionChange(this.getSelectedPaths());
  }

  onSelectBase() {
    this.clearSelectedChildren();
    this.onSelectionChange([this.props.basePath]);
  }

  protected onSelectionChange(paths: string[]) {
    this.props.onSelect?.(paths);
    this.selectionChanged = false;
  }

  selectionChanged = false;

  private deselectChild(path: string, notify = false) {
    const unsubscribe = this.selectedChildren.get(path);
    if (!unsubscribe) return;
    unsubscribe();
    this.selectedChildren.delete(path);
    const [parentPath] = splitPathName(path);
    const parent = this._blocks.get(parentPath);
    if (parent?.selectedAddon === path) parent.setSelectedAddon(null);
    this.selectionChanged = true;
    if (notify) this.onSelect();
  }

  protected clearSelectedChildren() {
    for (const path of this.selectedChildren.keys()) this.deselectChild(path);
  }

  clearAddonSelection(path: string) {
    this.deselectChild(path, true);
  }

  selectAddon(path: string) {
    const [parent] = splitPathName(path);
    if (this._blocks.has(parent)) this.select([path]);
  }

  selectBlock(path: string, ctrl: boolean = false) {
    if (this._blocks.has(path)) {
      this.clearSelectedChildren();
      const block = this._blocks.get(path);
      if (ctrl) {
        block.setSelected(!block.selected);
        this.selectionChanged = true;
      } else {
        if (block.selected) {
          if (this.selectionChanged) {
            this.onSelect();
          }
          return;
        }
        for (const [blockPath, blockItem] of this._blocks) {
          if (path === blockPath) {
            if (!blockItem.selected) {
              blockItem.setSelected(true);
              this.selectionChanged = true;
            }
          } else if (blockItem.selected) {
            blockItem.setSelected(false);
            this.selectionChanged = true;
          }
        }
      }
      if (!block.selected && this.selectionChanged) {
        // current block is not selected, dragging wont start
        // update the onSelect event now
        this.onSelect();
      }
    }
  }

  _draggingBlocks?: [BlockItem, number, number, number][];
  _dragingSelect?: [number, number];

  isDraggingBlock(): boolean {
    return Boolean(this._draggingBlocks);
  }

  // drag a block, return true when the dragging is started
  startDragBlock(e: DragState, item: BlockItem) {
    const moving = [item, ...[...this._blocks.values()].filter((block) => block.selected && block !== item)];
    if (
      !moving.every((block) => this.policy.canWriteField(`${block.path}.@b-xyw`)) ||
      (item._syncParent && !item._syncParent.selected && !item.canSync())
    ) {
      this.onSelect();
      return [];
    }
    // first item is the one being dragged
    this._draggingBlocks = moving.map((block) => [block, block.x, block.y, block.w]);
    return this._draggingBlocks;
  }

  onDragBlockMove(e: DragState) {
    const {conn} = this.props;
    if (this._draggingBlocks?.length) {
      conn.lockImmediate(e);
      const [firstItem, firstX, firstY] = this._draggingBlocks[0];
      const [ax, ay] = snapXY(firstX + e.dx, firstY + e.dy);
      const dx = ax - firstX;
      const dy = ay - firstY;
      for (const [blockItem, x, y, w] of this._draggingBlocks) {
        if (!blockItem._syncParent) {
          blockItem.setXYW(x + dx, y + dy, w, true);
        }
      }
      conn.unlockImmediate(e);
    }
  }

  onDragBlockEnd(e: DragState) {
    if (!this._draggingBlocks) return;
    if (e.event == null || e.dropped === 'field') {
      // revert to previous position if drag is cancelled or a binding is created
      for (const [blockItem, x, y, w] of this._draggingBlocks) {
        blockItem.setXYW(x, y, w, true);
      }
    }
    this._draggingBlocks = null;
    if (this.selectionChanged) {
      // call the onSelect callback only when mouse up
      this.selectionChanged = false;
      this.onSelect();
    }
    this.onChildrenSizeChanged();
  }

  getBlock(path: string): BlockItem {
    return this._blocks.get(path);
  }

  linkParentBlock(parentPath: string, childBlock: BlockItem) {
    if (typeof childBlock === 'string') {
      const block = this._blocks.get(childBlock);
      if (block) {
        this.linkParentBlock(parentPath, block);
      }
      return;
    }
    if (!this._blockLinks.has(parentPath)) {
      this._blockLinks.set(parentPath, new Set<BlockItem>());
    }
    this._blockLinks.get(parentPath).add(childBlock);
    if (this._blocks.has(parentPath)) {
      childBlock.syncParent = this._blocks.get(parentPath);
    }
  }

  unlinkParentBlock(parentPath: string, childBlock: BlockItem) {
    const links = this._blockLinks.get(parentPath);
    if (links) {
      links.delete(childBlock);
      if (links.size === 0) {
        this._fieldLinks.delete(parentPath);
      }
    }
  }

  linkField(sourcePath: string, targetField: FieldItem) {
    if (!this._fieldLinks.has(sourcePath)) {
      this._fieldLinks.set(sourcePath, new Set<FieldItem>());
    }
    this._fieldLinks.get(sourcePath).add(targetField);
    const sourceFound = forAllPathsBetween(sourcePath, this.props.basePath, (path) => {
      const field = this._fields.get(path);
      if (field && (path === sourcePath || path !== field.block.path)) {
        targetField.sourceChanged(field);
        return true;
      }
    });
    if (!sourceFound) {
      targetField.sourceChanged(null);
    }
  }

  unlinkField(sourcePath: string, targetField: FieldItem) {
    const links = this._fieldLinks.get(sourcePath);
    if (links) {
      links.delete(targetField);
      if (links.size === 0) {
        this._fieldLinks.delete(sourcePath);
      }
    }
  }

  registerField(path: string, item: FieldItem) {
    this._fields.set(path, item);
    if (this._fieldLinks.has(path)) {
      for (const target of this._fieldLinks.get(path)) {
        target.sourceChanged(item);
      }
    }
    // The block's own source anchor only supports exact bindings.
    if (path === item.block.path) return;
    const preFixPath = `${path}.`;
    for (const [path, links] of this._fieldLinks) {
      // search for children path to have a indirect binding wire
      if (path.startsWith(preFixPath)) {
        for (const target of links) {
          target.sourceChanged(item, true);
        }
      }
    }
  }

  unregisterField(path: string, item: FieldItem) {
    if (this._fields.get(path) === item) {
      this._fields.delete(path);
      if (this._fieldLinks.has(path)) {
        for (const target of this._fieldLinks.get(path)) {
          target.sourceChanged(null);
        }
      } else {
        const preFixPath = `${path}.`;
        for (const [path, links] of this._fieldLinks) {
          // search for children path to remove indirect binding wire
          if (path.startsWith(preFixPath)) {
            for (const target of links) {
              if (target.inWire?.source === item) {
                target.sourceChanged(null);
              }
            }
          }
        }
      }
    }
  }

  onChildUpdate(changes: DataMap, basePath: string) {
    for (const name in changes) {
      const change = changes[name];
      const path = `${basePath}.${name}`;
      if (change === null) {
        const block = this._blocks.get(path);
        if (block) {
          if (block.selected) {
            this.selectionChanged = true;
          }
          // block.destroy(); // no need for destroy, already handled in block.onDetached();
          this._blocks.delete(path);
          this.forceUpdate();
        }
      } else {
        if (!this._blocks.has(path)) {
          // create new block
          const newBlockItem = new BlockItem(this, path, basePath === this._staticPath);
          this._blocks.set(path, newBlockItem);
          // update block links
          if (this._blockLinks.has(path)) {
            for (const target of this._blockLinks.get(path)) {
              target.syncParent = newBlockItem;
            }
          }
          this.forceUpdate();
        }
      }
    }
    if (this.selectionChanged) {
      this.onSelect();
    }
  }
  watchListener = {
    onUpdate: (response: DataMap) => {
      this.onChildUpdate(response.changes as DataMap, this.props.basePath);
    },
  };
  staticWatchListener = {
    onUpdate: (response: DataMap) => {
      this.onChildUpdate(response.changes as DataMap, this._staticPath);
    },
  };
  clearStaticBlocks() {
    let changed = false;
    for (const [key, block] of this._blocks) {
      if (block.isStatic) {
        changed = true;
        if (block.selected) {
          this.selectionChanged = true;
        }
        // block.destroy(); // no need for destroy, already handled in block.onDetached();
        this._blocks.delete(block.path);
      }
    }
    if (changed) {
      this.forceUpdate();
      if (this.selectionChanged) {
        this.onSelect();
      }
    }
  }

  staticListener = new ValueSubscriber({
    onUpdate: (response: ValueUpdate) => {
      if (response.cache.value != null) {
        const {conn} = this.props;
        conn.watch(this._staticPath, this.staticWatchListener);
      } else {
        this.props.conn.unwatch(this._staticPath, this.staticWatchListener);
        this.clearStaticBlocks();
      }
    },
  });

  scopeListener = new ValueSubscriber({
    onUpdate: (response: ValueUpdate) => {
      const {basePath, funcModule} = this.props;
      const nextScope = funcModule ?? getFuncModulePath(response.cache.value, basePath);
      if (nextScope !== this._funcModule) {
        this._funcModule = nextScope;
        this.onBlockDescScopeChanged();
      }
    },
  });

  inTestCase = false;
  flowTypeListener = new ValueSubscriber({
    onUpdate: (response: ValueUpdate) => {
      const next = response.cache.value === 'flow:test-case';
      if (next !== this.inTestCase) {
        this.inTestCase = next;
        for (const block of this._blocks.values()) {
          block.onTestContextChanged();
        }
      }
    },
  });

  protected constructor(props: Props) {
    super(props);
    const {basePath} = props;
    this._staticPath = `${basePath}.#static`;
    this.watchingPath = basePath;
    this._funcModule = props.funcModule ?? basePath;
  }

  componentDidMount() {
    super.componentDidMount();
    const {conn} = this.props;
    conn.watch(this.watchingPath, this.watchListener);
    this.staticListener.subscribe(conn, this._staticPath);
    this.scopeListener.subscribe(conn, `${this.props.basePath}.#module`, true);
    this.flowTypeListener.subscribe(conn, this.props.basePath ? `${this.props.basePath}.#flow.#is` : '#is', true);
  }

  watchingPath: string;
  render() {
    const {basePath, funcModule} = this.props;
    if (funcModule && this._funcModule !== funcModule) {
      this._funcModule = funcModule;
      this.onBlockDescScopeChanged();
    }
    if (this.watchingPath !== basePath) {
      // TODO clear cached blocks
      this.props.conn.unwatch(this.watchingPath, this.watchListener);
      this.watchingPath = basePath;
      this._staticPath = `${basePath}.#static`;
      this._funcModule = this.props.funcModule ?? basePath;
      this.props.conn.watch(basePath, this.watchListener);
      this.staticListener.subscribe(this.props.conn, this._staticPath);
      this.scopeListener.subscribe(this.props.conn, `${basePath}.#module`, true);
      this.flowTypeListener.subscribe(this.props.conn, basePath ? `${basePath}.#flow.#is` : '#is', true);
      this.onBlockDescScopeChanged();
    }
    return super.render();
  }

  createBlock = async (name: string, blockData: {[key: string]: any}, isStatic: boolean) => {
    const {conn, basePath} = this.props;
    const parentPath = isStatic ? this._staticPath : basePath;
    if (!this.policy.can({cmd: 'addBlock', path: `${parentPath}.${name}`, data: blockData, findName: true})) return;
    try {
      const newName = (await conn.addBlock(`${parentPath}.${name}`, blockData, true)).name;
      const newPath = `${parentPath}.${newName}`;
      this.selectBlock(newPath, false);
      this.onSelect(); // update the property list
    } catch (e) {
      // TODO show warning?
    }
  };

  deleteSelectedBlocks() {
    const {conn, basePath} = this.props;
    const paths = this.getSelectedPaths();
    if (!paths.length || !paths.every((path) => this.policy.canDeleteBlock(path))) return false;
    const selected = new Set(paths);
    for (const path of paths) {
      const [parent] = splitPathName(path);
      if (forAllPathsBetween(parent, basePath, (ancestor) => selected.has(ancestor))) continue;
      conn.deleteBlock(path, {
        ...requestCallbacks,
        onDone: () => conn.childrenChangeStream().dispatch({path: parent}),
      });
    }
    return true;
  }

  componentWillUnmount() {
    this.clearSelectedChildren();
    const {conn, basePath} = this.props;
    this.staticListener.unsubscribe();
    this.scopeListener.unsubscribe();
    this.flowTypeListener.unsubscribe();
    conn.unwatch(basePath, this.watchListener);
    conn.unwatch(this._staticPath, this.staticWatchListener);
    super.componentWillUnmount();
  }
}
