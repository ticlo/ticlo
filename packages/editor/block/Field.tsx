import React, {MouseEventHandler} from 'react';
import {DragWire, WireItem} from './Wire.tsx';
import {DataRendererItem, PureDataRenderer} from '../component/DataRenderer.ts';
import {
  resolvePath,
  ClientConn,
  ValueUpdate,
  blankFuncDesc,
  blankPropDesc,
  buildPropDescCache,
  findPropDesc,
  getInlineProp,
  parsePriorityOverride,
  FunctionDesc,
  PropDesc,
  PropGroupDesc,
  arrayEqual,
  deepEqual,
  ValueSubscriber,
  voidFunction,
  getDisplayName,
  getBlockRefPath,
  type BlockTestStatus,
  type DataMap,
} from '@ticlo/core/editor.ts';
import {TIcon} from '../icon/Icon.tsx';
import {DragDropDiv, DragDrop, DragState} from 'rc-dock';
import type {DragHandler} from 'rc-dock/lib/dragdrop/DragManager.js';
import {Tooltip} from 'antd';
import {FieldValue, InlineFieldValue, getInlineEditorDesc} from './FieldValue.tsx';
import {isBindable, propAcceptsBlock, propMatchesBlockTags} from '@ticlo/core';
import {LocalizedPropertyName} from '../component/LocalizedLabel.tsx';
import {PropertyDropdown} from '../popup/PropertyDropdown.tsx';
import {BlockDropdown} from '../popup/BlockDropdown.tsx';
import {getDescModule} from '../util/FunctionModule.ts';
import {isBlockTestStatus, isTestBlockFunctionId} from '../util/TestStatus.ts';
import {EditPolicyContext} from '../component/EditPolicyContext.tsx';

export interface Stage {
  inTestCase?: boolean;
  getConn(): ClientConn;
  getBlock(path: string): BlockItem;

  getNextXYW(): [number, number, number];

  linkParentBlock(parentPath: string, targetBlock: BlockItem): void;

  unlinkParentBlock(parentPath: string, targetBlock: BlockItem): void;

  linkField(sourcePath: string, targetField: FieldItem): void;

  unlinkField(sourcePath: string, targetField: FieldItem): void;

  registerField(path: string, item: FieldItem): void;

  unregisterField(path: string, item: FieldItem): void;

  forceUpdate(): void;

  selectionChanged: boolean;

  onSelect(): void;

  selectBlock(path: string, ctrl?: boolean): void;

  selectAddon(path: string): void;

  clearAddonSelection(path: string): void;

  startDragBlock(e: DragState, item: BlockItem): [BlockItem, number, number, number][];

  onDragBlockMove(e: DragState): void;

  onDragBlockEnd(e: DragState): void;

  isDraggingBlock(): boolean;

  // get a reference element to measure the scale of the current stage
  getRefElement(): HTMLElement;

  onChildrenSizeChanged(): void;

  // since DragDropDiv prevent default focus, need to manually trigger it
  focus(): void;

  getFuncModule(): string;

  onBlockDescScopeChanged(): void;
}

export class FieldItem extends DataRendererItem {
  block: BaseBlockItem;
  name: string;
  path: string;
  // a cached array used by PropertyDropdown to prevent re-render
  pathArrayCache: string[];
  desc: PropDesc = blankPropDesc;
  inline: ReturnType<typeof getInlineProp>;
  inlineDesc?: PropDesc;

  indent = 0;
  nestedBlock?: NestedBlockItem;

  x: number = 0;
  y: number = 0;
  w: number = 0;

  inWire?: WireItem;
  outWires: Set<WireItem> = new Set<WireItem>();

  _bindingPath?: string;
  _bindingTargetPath?: string;

  get hideInputBinding() {
    return this.block.isSourceBlock && !(this.name === '#call' && (this.block as BlockItem).headerCallField);
  }

  syncNestedBlock() {
    let nextPath: string;
    let nextIsChildBlock = false;
    if (this._bindingTargetPath && this._bindingPath === `~${this.name}.#output`) {
      nextPath = `${this.block.path}.~${this.name}`;
    } else if (
      this.name &&
      !this._bindingPath &&
      !this.hideInputBinding &&
      getBlockRefPath(this.cache.value) === `${this.block.path}.${this.name}`
    ) {
      nextPath = `${this.block.path}.${this.name}`;
      nextIsChildBlock = true;
    }
    if (
      (this.nestedBlock == null && nextPath == null) ||
      (this.nestedBlock && this.nestedBlock.path === nextPath && this.nestedBlock.isChildBlock === nextIsChildBlock)
    ) {
      return false;
    }
    if (this.nestedBlock) {
      this.nestedBlock.destroy();
      this.nestedBlock = null;
    }
    if (nextPath) {
      this.nestedBlock = new NestedBlockItem(this.block.stage, nextPath, this, nextIsChildBlock);
    }
    this.block.onFieldsChanged();
    return true;
  }

  setBindingPath(str: string, force = false) {
    if (str !== this._bindingPath || force) {
      if (this._bindingTargetPath) {
        this.block.stage.unlinkField(this._bindingTargetPath, this);
      }
      this._bindingPath = str;
      this._bindingTargetPath = this.hideInputBinding ? null : resolvePath(this.block.path, this._bindingPath);

      if (this._bindingTargetPath) {
        if (this._bindingPath === `~${this.name}.#output`) {
          this.removeInWire();
        } else {
          // binding wire
          this.block.stage.linkField(this._bindingTargetPath, this);
        }
      } else {
        this.removeInWire();
      }
      this.syncNestedBlock();
      return true;
    }
    return false;
  }

  setDesc(desc: PropDesc) {
    if (desc !== this.desc) {
      this.desc = desc;
      this.inlineDesc = getInlineEditorDesc(desc, this.inline);
      this.forceUpdate();
    }
  }

  setInline(inline: FieldItem['inline']) {
    if (!deepEqual(inline, this.inline)) {
      this.inline = inline;
      this.inlineDesc = getInlineEditorDesc(this.desc, inline);
      this.forceUpdate();
    }
  }

  indents: number[] = [];

  // return y pos of next field
  updateFieldPos(x: number, y: number, w: number, dy: number, indents: number[] = []): number {
    if (x !== this.x || y !== this.y || w !== this.w) {
      this.x = x;
      this.y = y;
      this.w = w;
      // don't redraw nested block's wire, because they will be redrawn in its updateFieldPos()
      this.redrawWire(false, true);
    }
    if (!arrayEqual(indents, this.indents)) {
      this.indents = indents.concat();
      this.forceUpdate();
    }
    y += dy;
    if (this.nestedBlock) {
      if (this.nestedBlock.hidden) {
        // share the same row with hidden properties
        y = this.nestedBlock.updateFieldPos(x, y - dy, w, 0, indents) + dy;
      } else {
        y = this.nestedBlock.updateFieldPos(x, y, w, dy, indents);
      }
    }

    return y;
  }

  redrawWire(recursiv = false, posChanged = false) {
    if (this.inWire) {
      this.inWire.redraw(posChanged);
    }
    for (const outWire of this.outWires) {
      outWire.redraw(posChanged);
    }
    if (recursiv && this.nestedBlock) {
      for (const [name, child] of this.nestedBlock.fieldItems) {
        child.redrawWire(true, posChanged);
      }
    }
  }

  getConn() {
    return this.block.conn;
  }

  getBaseConn() {
    return this.block.conn.getBaseConn();
  }

  cache: any = {};
  listener = new ValueSubscriber({
    onUpdate: (response: ValueUpdate) => {
      const change = response.change;
      if (!deepEqual(response.cache, this.cache)) {
        this.cache = response.cache;
        const bindingChanged = Object.hasOwn(change, 'bindingPath') && this.setBindingPath(response.cache.bindingPath);
        const childChanged =
          (Object.hasOwn(change, 'value') || Object.hasOwn(change, 'bindingPath')) && this.syncNestedBlock();
        if (bindingChanged || childChanged || Object.hasOwn(change, 'hasListener')) {
          this.forceUpdate();
        }
      }
    },
  });

  constructor(block: BaseBlockItem, name: string, overridePath?: string) {
    super();
    this.name = name;
    this.block = block;
    this.path = overridePath ?? `${block.path}.${name}`;
    this.pathArrayCache = [block.path];
    this.listener.subscribe(this.block.conn, this.path);
    this.block.stage.registerField(this.path, this);
  }

  destroy() {
    this.listener.unsubscribe();
    this.block.stage.unregisterField(this.path, this);
    if (this._bindingTargetPath) {
      this.block.stage.unlinkField(this._bindingTargetPath, this);
    }
    this.removeInWire();
    if (this.nestedBlock) {
      this.nestedBlock.destroy();
    }
  }

  removeInWire() {
    if (this.inWire) {
      this.inWire.destroy();
      this.inWire = null;
      this.forceUpdate();
      this.block.stage.forceUpdate();
    }
  }

  render(): React.ReactNode {
    if (this.nestedBlock) {
      return (
        <div
          key={this.path}
          className={
            this.nestedBlock.isChildBlock ? 'ticl-e-field-nested ticl-e-field-nested-child' : 'ticl-e-field-nested'
          }
        >
          <FieldView key={this.path} item={this} />
          {this.nestedBlock.renderFields()}
        </div>
      );
    } else {
      return <FieldView key={this.path} item={this} />;
    }
  }

  sourceChanged(source: FieldItem, partial = false) {
    if (source) {
      if (this.inWire) {
        if (partial && source.path.length < this.inWire.source.path.length) {
          // already has a better link
          return;
        }
        this.inWire.setSource(source);
      } else {
        this.inWire = new WireItem(source, this);
        this.forceUpdate();
        this.block.stage.forceUpdate();
      }
    } else {
      this.removeInWire();
    }
  }
}

interface FieldViewProps {
  item: FieldItem;
}

interface BlockHeaderProps extends FieldViewProps {
  isStatic: boolean;
  iconOnly?: boolean;
  onDragStartT?: DragHandler;
  onDragMoveT?: DragHandler;
  onDragEndT?: DragHandler;
  onDoubleClick?: MouseEventHandler;
  icon: string;
  displayName: string;
  blockItem: BlockItem;
}

export class BlockHeaderView extends PureDataRenderer<BlockHeaderProps, any> {
  static contextType = EditPolicyContext;
  declare context: React.ContextType<typeof EditPolicyContext>;
  onDragOver = (e: DragState) => {
    const {item} = this.props;
    if (e.dragType !== 'right') {
      const fields: string[] = DragState.getData('fields', item.getBaseConn());
      if (Array.isArray(fields)) {
        if (
          !item.desc.readonly &&
          this.context.canBindField(item.path) &&
          fields.length === 1 &&
          isBindable(item.path, fields[0])
        ) {
          e.accept('tico-svg-play');
          return;
        }
      }
    }
  };
  onDrop = (event: DragState) => {
    const {item} = this.props;
    if (event.dragType !== 'right') {
      const fields: string[] = DragState.getData('fields', item.getBaseConn());
      if (Array.isArray(fields) && fields.length === 1 && fields[0] !== item.path) {
        item.getConn().setBinding(item.path, fields[0], true);
      }
    }
  };

  renderImpl(): React.ReactNode {
    const {
      item,
      isStatic,
      iconOnly,
      onDragStartT,
      onDragMoveT,
      onDragEndT,
      onDoubleClick,
      icon,
      blockItem,
      displayName,
    } = this.props;
    let inBoundClass: string;
    let inBoundText: string;
    let inBoundTitle: string;
    let showOutBound = false;

    if (item) {
      showOutBound = item.cache.hasListener || (item.nestedBlock && item.nestedBlock.hidden);
      if (item.cache.bindingPath) {
        inBoundClass = 'ticl-e-slot ticl-e-inbound';
        if (item.nestedBlock) {
          inBoundClass = null;
        } else if (item.inWire) {
          inBoundTitle = item.cache.bindingPath;
          if (item.inWire.checkIsRightSide()) {
            inBoundClass = 'ticl-e-slot ticl-e-inbound-right';
            showOutBound = false;
          }
        } else {
          inBoundClass += ' ticl-e-inbound-path';
          inBoundText = item.cache.bindingPath;
        }
      }
    }
    let className = 'ticl-e-block-head';
    if (isStatic) {
      className = `${className} ticl-e-block-head-static`;
    }
    const nameLabel = getDisplayName(blockItem.name, displayName);
    const dropdownProps = {
      checkPolicy: true,
      functionId: blockItem.desc.id,
      conn: blockItem.conn,
      path: blockItem.path,
      displayName,
      canApply: false,
      funcModule: blockItem.stage.getFuncModule(),
    };
    const nameNode =
      nameLabel !== blockItem.name ? (
        <u className="ticl-e-block-head-label" title={blockItem.name}>
          {nameLabel}
        </u>
      ) : (
        <div className="ticl-e-block-head-label">{nameLabel}</div>
      );
    const head = (
      <DragDrop
        className={className}
        directDragT={true}
        onDoubleClick={onDoubleClick}
        onDragStartT={onDragStartT}
        onDragMoveT={onDragMoveT}
        onDragEndT={onDragEndT}
        onDragOverT={item ? this.onDragOver : null}
        onDropT={item ? this.onDrop : null}
      >
        {inBoundClass ? (
          <div className={inBoundClass} title={inBoundTitle}>
            {inBoundText}
          </div>
        ) : null}
        {showOutBound ? <div className="ticl-e-outbound" /> : null}
        {item?.nestedBlock ? (
          <div className="ticl-e-field-nested-icon">
            <TIcon icon={item.nestedBlock.desc.icon} />
          </div>
        ) : null}
        <TIcon icon={icon} />
        {iconOnly ? null : <BlockDropdown {...dropdownProps}>{nameNode}</BlockDropdown>}
      </DragDrop>
    );
    return iconOnly ? (
      <BlockDropdown {...dropdownProps}>
        <Tooltip title={nameLabel} mouseEnterDelay={0}>
          {head}
        </Tooltip>
      </BlockDropdown>
    ) : (
      head
    );
  }
}

export class FieldView extends PureDataRenderer<FieldViewProps, any> {
  static contextType = EditPolicyContext;
  declare context: React.ContextType<typeof EditPolicyContext>;
  private dragWire: DragWire;
  getDraggingFields() {
    return DragState.getData('fields', this.props.item.getBaseConn());
  }
  getMovingBlockPath() {
    const {item} = this.props;
    if (propAcceptsBlock(item.desc)) {
      const stage = DragState.getData('stage', item.getBaseConn());
      if (stage === item.block.stage) {
        return DragState.getData('moveBlock', item.getBaseConn());
      }
    }
    return null;
  }
  onDragStart = (e: DragState) => {
    const {item} = this.props;
    if (e.dragType === 'right') {
      if (!this.context.can({cmd: 'moveShownProp', path: item.block.path})) return;
      e.setData({moveShownField: item.name, block: item.block}, item.getBaseConn());
    } else {
      e.setData({fields: [item.path]}, item.getBaseConn());
    }

    e.startDrag(undefined, undefined, {opacity: 0.9});
    if (e.dragType !== 'right') {
      this.dragWire = new DragWire(item);
      this.dragWire.update(e);
      this.forceUpdate();
    }
  };
  onDragMove = (e: DragState) => {
    this.dragWire?.update(e);
  };
  onDragEnd = () => {
    this.dragWire?.destroy();
    this.dragWire = null;
    this.forceUpdate();
  };
  private getDropBlockData(): DataMap | null {
    const {item} = this.props;
    const blockData = DragState.getData('blockData', item.getBaseConn());
    if (blockData && Object.hasOwn(blockData, '#is')) {
      const draggedDesc = item
        .getConn()
        .watchDesc(blockData['#is'], getDescModule(blockData['#is'], item.block.stage.getFuncModule()));
      if (propMatchesBlockTags(item.desc, draggedDesc) && this.context.canCreateBlock(item.path, blockData['#is'])) {
        return blockData;
      }
    }
    return null;
  }

  onDragOver = (e: DragState) => {
    const {item} = this.props;
    if (e.dragType === 'right') {
      // reorder shown fields
      const moveShownField = DragState.getData('moveShownField', item.getBaseConn());
      const block = DragState.getData('block', item.getBaseConn());
      if (block === item.block && moveShownField !== item.name) {
        e.accept('tico-svg-right-left');
        return;
      }
    } else if (!item.block.isSourceBlock) {
      // add binding
      const fields: string[] = this.getDraggingFields();
      if (Array.isArray(fields)) {
        if (
          !item.desc.readonly &&
          this.context.canBindField(item.path) &&
          fields.length === 1 &&
          isBindable(item.path, fields[0])
        ) {
          e.accept('tico-svg-link');
          return;
        }
      } else {
        if (this.getMovingBlockPath() && this.context.canBindField(item.path)) {
          e.accept('tico-svg-link');
          return;
        }
        if (this.getDropBlockData()) {
          e.accept('tico-txt-plus');
          return;
        }
      }
    }

    e.reject();
  };
  onDrop = (event: DragState) => {
    const {item} = this.props;
    if (event.dragType === 'right') {
      const moveShownField = DragState.getData('moveShownField', item.getBaseConn());
      const block = DragState.getData('block', item.getBaseConn());
      if (block === item.block) {
        item.getConn().moveShownProp(block.path, moveShownField, item.name);
      }
    } else if (!item.block.isSourceBlock) {
      const fields: string[] = this.getDraggingFields();
      if (Array.isArray(fields) && fields.length === 1 && fields[0] !== item.path) {
        item.getConn().setBinding(item.path, fields[0], true);
      } else {
        const movingBlockPath = this.getMovingBlockPath();
        if (movingBlockPath) {
          item.getConn().setBinding(item.path, movingBlockPath, true);
          // return 'field' to indicate the value is dropped on a property, this reset the moving block to original position
          return 'field';
        }
        const blockData = this.getDropBlockData();
        if (blockData) {
          void item.getConn().addBlock(item.path, blockData);
        }
      }
    }
  };

  onNameDoubleClick = (event: React.MouseEvent) => {
    const {item} = this.props;
    if (item.nestedBlock && this.context.canWriteField(`${item.nestedBlock.path}.@b-hide`)) {
      item.getConn().setValue(`${item.nestedBlock.path}.@b-hide`, item.nestedBlock.hidden ? undefined : true);
    }
  };

  renderImpl(): React.ReactNode {
    const {item} = this.props;
    const desc = item.block.desc;
    const editorDesc = item.cache.bindingPath == null && item.name !== '@b-inline' && item.inlineDesc;
    const isCallEvent = editorDesc && editorDesc.type === 'event' && item.name === '#call';
    const inlineDesc =
      editorDesc &&
      this.context.can({
        cmd: isCallEvent
          ? 'callFunction'
          : editorDesc.type === 'event'
            ? 'update'
            : editorDesc.type === 'service'
              ? 'bind'
              : 'set',
        path: isCallEvent ? item.block.path : item.path,
      }) &&
      editorDesc;

    let showOutBound = item.cache.hasListener || (item.nestedBlock && item.nestedBlock.hidden);

    let fieldClass = 'ticl-e-field';
    let inBoundClass = 'ticl-e-slot';
    let inBoundText: string;
    let inBoundTitle: string;
    if (item.block.isSourceBlock) {
      inBoundClass = null;
    } else if (item.cache.bindingPath) {
      inBoundClass = 'ticl-e-slot ticl-e-inbound';
      if (item.nestedBlock) {
        if (item.nestedBlock.hidden) {
          fieldClass = 'ticl-e-field ticl-e-field-close';
        } else {
          inBoundClass = null;
        }
      } else if (item.inWire) {
        inBoundTitle = item.cache.bindingPath;
        if (item.inWire.checkIsRightSide()) {
          inBoundClass = 'ticl-e-slot ticl-e-inbound-right';
          showOutBound = false;
        }
      } else {
        inBoundClass += ' ticl-e-inbound-path';
        inBoundText = item.cache.bindingPath;
      }
    } else if (item.nestedBlock) {
      if (item.nestedBlock.hidden) {
        fieldClass = 'ticl-e-field ticl-e-field-close';
      } else {
        inBoundClass = null;
      }
    } else if (item.desc?.readonly || !this.context.canBindField(item.path)) {
      inBoundClass = null;
    }
    const indentChildren = [];
    for (let i = 0; i < item.indents.length; ++i) {
      indentChildren.push(<div key={i} className={`ticl-e-field-indent${item.indents[i]}`} />);
    }

    const propName = (
      <PropertyDropdown
        funcDesc={item.block.desc}
        propDesc={item.desc}
        bindingPath={item._bindingPath}
        hasListener={item.cache.hasListener}
        conn={item.getConn()}
        display={true}
        fromBlockStage
        paths={item.pathArrayCache}
        name={item.name}
        onAddBindingBlock={voidFunction} // TODO
        // group={group}
        // valueDefined={valueDefined}
        // isCustom={isCustom}
        // baseName={baseName}
      >
        <LocalizedPropertyName desc={desc} name={item.name} />
      </PropertyDropdown>
    );

    return (
      <DragDropDiv
        className={inlineDesc ? `${fieldClass} ticl-e-field-inline` : fieldClass}
        style={
          item.indents.length ? ({'--ticl-indent': `${item.indents.length * 18}px`} as React.CSSProperties) : undefined
        }
        onDragStartT={this.onDragStart}
        onDragMoveT={this.onDragMove}
        onDragEndT={this.onDragEnd}
        useRightButtonDragT={true}
        onDragOverT={this.onDragOver}
        onDropT={this.onDrop}
      >
        {inBoundClass ? (
          <div className={inBoundClass} title={inBoundTitle}>
            {inBoundText}
          </div>
        ) : null}
        {showOutBound || this.dragWire ? <div className="ticl-e-outbound" /> : null}
        {indentChildren}
        <div className="ticl-e-field-name" onDoubleClick={this.onNameDoubleClick}>
          {item.nestedBlock ? (
            <div className="ticl-e-field-nested-icon" style={{left: item.indents.length * 18}}>
              <TIcon icon={item.nestedBlock.desc.icon} />
            </div>
          ) : null}
          {propName}
        </div>
        {item.nestedBlock?.isChildBlock ? (
          <div className="ticl-e-field-value">{item.nestedBlock.isValue ?? ''}</div>
        ) : inlineDesc ? (
          <InlineFieldValue
            key={item.path}
            conn={item.getConn()}
            path={item.path}
            keys={item.pathArrayCache}
            name={item.name}
            desc={inlineDesc}
            funcDesc={desc}
            funcModule={item.block.stage.getFuncModule()}
          />
        ) : (
          <FieldValue conn={item.getConn()} path={item.path} />
        )}
      </DragDropDiv>
    );
  }

  componentWillUnmount() {
    super.componentWillUnmount();
    this.onDragEnd();
  }
}

export interface XYWRenderer {
  renderXYW(x: number, y: number, z: number): void;

  renderH(h: number): void;
}

export abstract class BaseBlockItem extends DataRendererItem<XYWRenderer> {
  get conn(): ClientConn {
    return this.stage.getConn();
  }
  x: number = 0;
  y: number = 0;
  w: number = 0;
  xyzInvalid = true;

  name: string;
  desc: FunctionDesc = blankFuncDesc;
  custom: (PropDesc | PropGroupDesc)[];
  propDescCache: {[key: string]: PropDesc};
  optionalPropDescs: {[key: string]: PropDesc};
  fields: string[] = [];
  fieldItems: Map<string, FieldItem> = new Map<string, FieldItem>();

  getRenderFields() {
    return this.fields;
  }

  get isSourceBlock() {
    return false;
  }

  abstract get selected(): boolean;

  constructor(
    public stage: Stage,
    public path: string
  ) {
    super();
    this.name = path.substring(path.lastIndexOf('.') + 1);
  }

  // renderer both the block and children fields
  abstract forceRendererChildren(): void;

  abstract onFieldsChanged(): void;

  isValue: string;
  descScope: string;
  watchDesc() {
    this.conn.unwatchDesc(this.descListener);
    this.descScope = this.stage.getFuncModule();
    if (typeof this.isValue === 'string') {
      this.conn.watchDesc(this.isValue, getDescModule(this.isValue, this.descScope), this.descListener);
    }
  }

  onDescScopeChanged() {
    if (this.isValue != null && this.descScope !== this.stage.getFuncModule()) {
      this.watchDesc();
    }
  }

  isListener = new ValueSubscriber({
    onUpdate: (response: ValueUpdate) => {
      const {value} = response.cache;
      if (typeof value === 'string') {
        this.isValue = value;
        this.watchDesc();
      } else {
        this.isValue = null;
        this.conn.unwatchDesc(this.descListener);
      }
    },
    onError: (err: string) => {
      if (this.isValue != null) {
        // source changed. re-watch
        this.isValue = null;
        this.destroy();
        this.startSubscribe();
      }
    },
  });
  customListener = new ValueSubscriber({
    onUpdate: (response: ValueUpdate) => {
      let value = response.cache.value;
      if (!Array.isArray(value)) {
        value = null;
      }
      if (!deepEqual(value, this.custom)) {
        this.custom = value;
        this.updatePropCache();
      }
    },
  });
  pListener = new ValueSubscriber({
    onUpdate: (response: ValueUpdate) => {
      const {value} = response.cache;
      if (Array.isArray(value)) {
        this.setP(value);
      } else {
        this.setP([]);
      }
    },
  });
  inlineConfig: unknown;
  inlineListener = new ValueSubscriber({
    onUpdate: ({cache}) => {
      const value = cache.value;
      if (Object.is(value, this.inlineConfig)) return;
      this.inlineConfig = value;
      for (const [name, item] of this.fieldItems) {
        item.setInline(getInlineProp(value, name));
      }
    },
  });

  dynamicProps: (PropDesc | PropGroupDesc)[] = null;
  dynamicPropsListener = new ValueSubscriber({
    onUpdate: (response: ValueUpdate) => {
      let value = response.cache.value;
      if (!Array.isArray(value)) {
        value = null;
      }
      if (!deepEqual(value, this.dynamicProps)) {
        this.dynamicProps = value;
        this.updatePropCache();
      }
    },
  });

  descLoaded = false;
  descListener = (funcDesc: FunctionDesc) => {
    this.setDesc(funcDesc || blankFuncDesc);
    this.descLoaded = true;
  };

  startSubscribe() {
    this.isListener.subscribe(this.conn, `${this.path}.#is`, true);
    this.customListener.subscribe(this.conn, `${this.path}.#custom`, true);
    this.pListener.subscribe(this.conn, `${this.path}.@b-p`, true);
    this.inlineListener.subscribe(this.conn, `${this.path}.@b-inline`, true);
  }

  setDesc(desc: FunctionDesc) {
    if (desc !== this.desc) {
      this.desc = desc;
      if (desc?.dynamicProps) {
        this.dynamicPropsListener.subscribe(this.conn, `${this.path}.#props`, true);
      } else {
        this.dynamicPropsListener.unsubscribe();
        this.dynamicProps = null;
      }
      this.updatePropCache();
      this.forceUpdate();
      this.forceRendererChildren();
    }
  }

  createField(name: string): FieldItem {
    const item = new FieldItem(this, name);
    item.setDesc(this.getFieldDesc(name));
    item.setInline(getInlineProp(this.inlineConfig, name));
    return item;
  }

  private getFieldDesc(name: string) {
    const desc = findPropDesc(name, this.propDescCache);
    if (desc !== blankPropDesc) return desc;
    if (this.optionalPropDescs && Object.hasOwn(this.optionalPropDescs, name)) return this.optionalPropDescs[name];
    return blankPropDesc;
  }

  setP(fields: string[], forceRefresh = false) {
    if (!arrayEqual(fields, this.fields)) {
      for (const f of this.fields) {
        if (!fields.includes(f)) {
          this.fieldItems.get(f).destroy();
          this.fieldItems.delete(f);
        }
      }
      this.fields = fields;
      for (const f of fields) {
        if (!this.fieldItems.has(f)) {
          this.fieldItems.set(f, this.createField(f));
        }
      }
      this.onFieldsChanged();
    } else if (forceRefresh) {
      this.fields = fields;
      this.onFieldsChanged();
    }
  }

  updatePropCache() {
    this.propDescCache = buildPropDescCache(this.desc, this.custom, this.dynamicProps);
    this.optionalPropDescs = this.conn.getOptionalProps(this.desc, this.stage.getFuncModule());
    for (const [key, item] of this.fieldItems) {
      item.setDesc(this.getFieldDesc(key));
    }
  }

  forceUpdateFields() {
    for (const [key, item] of this.fieldItems) {
      item.forceUpdate();
    }
  }

  renderFields(): React.ReactNode[] {
    const result: React.ReactNode[] = [];
    for (const field of this.getRenderFields()) {
      result.push(this.fieldItems.get(field).render());
    }
    return result;
  }

  destroy() {
    this.isListener.unsubscribe();
    this.customListener.unsubscribe();
    this.dynamicPropsListener.unsubscribe();
    this.pListener.unsubscribe();
    this.inlineListener.unsubscribe();
    this.inlineConfig = undefined;
    this.conn.unwatchDesc(this.descListener);
    for (const [, fieldItem] of this.fieldItems) {
      fieldItem.destroy();
    }
    this.fieldItems.clear();
    this.fields = [];
  }

  getConn() {
    return this.conn;
  }
}

// Hidden source anchor. It registers block.path so bindings to the
// block's own property can draw outbound wires without creating a draggable row.
class BlockSelfFieldItem extends FieldItem {
  constructor(block: BlockItem) {
    super(block, '', block.path);
  }

  forceUpdate() {
    this.block.forceUpdate();
  }

  render(): React.ReactNode {
    return null;
  }
}

class NestedBlockItem extends BaseBlockItem {
  parentField: FieldItem;

  constructor(
    stage: Stage,
    path: string,
    field: FieldItem,
    readonly isChildBlock = false
  ) {
    super(stage, path);
    this.parentField = field;
    this.startSubscribe();
  }

  hidden = true;
  hideListener = new ValueSubscriber({
    onUpdate: (response: ValueUpdate) => {
      const hidden = Boolean(response.cache.value);
      if (hidden !== this.hidden) {
        this.hidden = hidden;
        this.onFieldsChanged();
        this.forceRendererChildren();
      }
    },
  });

  startSubscribe() {
    super.startSubscribe();
    this.hideListener.subscribe(this.conn, `${this.path}.@b-hide`, true);
  }

  get selected() {
    return this.parentField.block.selected;
  }

  // render the whole block
  forceUpdate() {
    this.parentField.block.forceUpdate();
  }

  forceRendererChildren() {
    // refresh parent field to update icon
    this.parentField.forceUpdate();
    this.forceUpdateFields();
  }

  onFieldsChanged(): void {
    this.parentField.block.onFieldsChanged();
  }

  updateFieldPos(x: number, y: number, w: number, dy: number, indents: number[]): number {
    const newIndents = indents.concat([3]);
    for (let j = 0; j < indents.length; ++j) {
      if (newIndents[j] > 1) {
        newIndents[j] -= 2;
      }
    }
    for (let i = 0; i < this.fields.length; ++i) {
      const field = this.fields[i];
      if (i === this.fields.length - 1) {
        newIndents[indents.length] = 2;
      }
      y = this.fieldItems.get(field).updateFieldPos(x, y, w, dy, newIndents);
    }
    return y;
  }

  renderFields(): React.ReactNode[] {
    if (this.hidden) {
      return [];
    }
    return super.renderFields();
  }

  destroy() {
    this.hideListener.unsubscribe();
    super.destroy();
  }
}

const fieldYOffset = 12;
const fieldHeight = 24;

export class BlockItem extends BaseBlockItem {
  h: number;

  setH(h: number) {
    if (h !== this.h) {
      this.h = h;
      for (const renderer of this._renderers) {
        renderer.renderH(h);
      }
      this.stage.onChildrenSizeChanged();
    }
  }

  selected: boolean = false;
  selectedAddon: string | null = null;
  revealOnRender = false;

  actualFields: string[] = [];
  headerCallField = false;
  selfField: BlockSelfFieldItem;
  private _subscribed = false;
  private _isSource = false;

  override get isSourceBlock() {
    return this._isSource;
  }

  viewListener = new ValueSubscriber({
    onUpdate: (response: ValueUpdate) => {
      const next = response.cache.value === 'source';
      if (next !== this._isSource) {
        this._isSource = next;
        if (next) {
          this.selfField?.destroy();
          this.selfField = null;
        } else if (!this.selfField && this._subscribed) {
          this.selfField = new BlockSelfFieldItem(this);
        }
        for (const field of this.fieldItems.values()) {
          if (field._bindingPath && (!this.headerCallField || field.name !== '#call')) {
            field.setBindingPath(field._bindingPath, true);
          }
        }
        this.onFieldsChanged();
        this.forceRendererChildren();
      }
    },
  });

  setP(fields: string[]) {
    // in case actual fields changed but super.setP receive same array
    const forceRefresh = fields.length !== this.actualFields.length;

    this.actualFields = fields;
    const FullView = this.desc.view;
    const prevHeaderCall = this.headerCallField;
    this.headerCallField = false;
    if (
      !(
        this._syncParent || // sync child block doesn't need extra #call item
        fields.includes('#call') ||
        FullView
      ) // fullView blocks don't need extra #call item
    ) {
      fields = fields.concat(['#call']);
      this.headerCallField = true;
    }
    super.setP(fields, forceRefresh);
    if (this._isSource && prevHeaderCall !== this.headerCallField) {
      const callField = this.fieldItems.get('#call');
      callField?.setBindingPath(callField._bindingPath, true);
    }
  }

  getHeaderCallField(): FieldItem {
    // #call can be a synthetic header-only field that is not part of @b-p.
    // The block's own source anchor should not affect header rendering.
    if (this.headerCallField) {
      return this.fieldItems.get('#call');
    }
    return null;
  }

  constructor(
    stage: Stage,
    path: string,
    public isStatic?: boolean
  ) {
    super(stage, path);
  }

  startSubscribe() {
    this._subscribed = true;
    super.startSubscribe();
    if (!this._isSource) {
      this.selfField = new BlockSelfFieldItem(this);
    }
    this.viewListener.subscribe(this.conn, `${this.path}.@b-view`, true);
    this.syncListener.subscribe(this.conn, `${this.path}.#sync`, true);
    this.priorityListener.subscribe(this.conn, `${this.path}.#priority`);
    this.xywListener.subscribe(this.conn, `${this.path}.@b-xyw`, true);
    this.syncTestListener();
  }

  setDesc(desc: FunctionDesc) {
    if (desc !== this.desc) {
      super.setDesc(desc);
      if (desc.dynamicStyle) {
        this.styleListener.subscribe(this.conn, `${this.path}.@b-style`, true);
      } else {
        this.styleListener.unsubscribe();
      }
      this.syncTestListener();
    }
  }

  onTestContextChanged() {
    this.syncTestListener();
  }

  testStatus: BlockTestStatus | null = null;
  testListener = new ValueSubscriber({
    onUpdate: (response: ValueUpdate) => {
      const next = isBlockTestStatus(response.cache.value) ? response.cache.value : null;
      if (deepEqual(next, this.testStatus)) {
        return;
      }
      this.testStatus = next;
      this.forceUpdate();
    },
  });

  private syncTestListener() {
    if (this._subscribed && (this.stage.inTestCase || isTestBlockFunctionId(this.desc.id))) {
      this.testListener.subscribe(this.conn, `${this.path}.@b-test`, true);
    } else {
      this.testListener.unsubscribe();
      if (this.testStatus !== null) {
        this.testStatus = null;
        this.forceUpdate();
      }
    }
  }

  dynamicStyle: {color?: string; icon?: string};
  styleListener = new ValueSubscriber({
    onUpdate: (response: ValueUpdate) => {
      const style = response.cache.value;
      if (deepEqual(style, this.dynamicStyle)) {
        return;
      }
      if (style?.constructor === Object) {
        this.dynamicStyle = style;
      } else {
        this.dynamicStyle = null;
      }
      this.forceUpdate();
    },
  });

  private priorityOverride?: number;
  private priorityListener = new ValueSubscriber({
    onUpdate: ({cache: {value}}) => {
      this.priorityOverride = parsePriorityOverride(value);
    },
  });

  private get autoSyncOnDrop() {
    return (this.priorityOverride ?? this.desc.priority) !== 3;
  }

  synced = false;
  syncListener = new ValueSubscriber({
    onUpdate: (response: ValueUpdate) => {
      const newSynced = Boolean(response.cache.value);
      if (newSynced !== this.synced) {
        this.synced = newSynced;
        this.forceUpdate();
      }
    },
  });

  xywListener = new ValueSubscriber({
    onUpdate: (response: ValueUpdate) => {
      const {value} = response.cache;
      if (this.selected && this.stage.isDraggingBlock()) {
        // ignore xyw change from server during dragging
        return;
      }
      // TODO also protect width dragging?

      if (Array.isArray(value)) {
        this.setXYW(...(value as [number, number, number]));
      } else if (typeof value === 'string') {
        this.setSyncParentPath(this.path.replace(/[^.]+$/, value));
      } else if (this.xyzInvalid) {
        this.setXYW(...this.stage.getNextXYW());
      }
    },
  });

  // height of special view area
  viewH: number = 0;
  setViewH = (h: number) => {
    const h24 = Math.ceil(h / 24) * 24;
    if (h24 !== this.viewH) {
      this.viewH = h24;
      this.conn.callImmediate(this.updateFieldPosition);
      this.forceUpdate();
    }
  };

  forceRendererChildren() {
    this.forceUpdate();
    this.forceUpdateFields();
  }

  onFieldsChanged() {
    this.conn.callImmediate(this.updateFieldPosition);
    this.forceUpdate();
  }

  getRenderFields() {
    return this.actualFields;
  }

  setSelected(val: boolean) {
    if (val !== this.selected) {
      this.selected = val;
      this.forceUpdate();
      for (const field of this.fields) {
        this.fieldItems.get(field).redrawWire(true);
      }
    }
  }

  setSelectedAddon(path: string | null) {
    if (path !== this.selectedAddon) {
      this.selectedAddon = path;
      this.forceUpdate();
    }
  }

  setXYW(x: number, y: number, w: number, save = false) {
    if (!(x >= 0)) {
      x = 0;
    }
    if (!(y >= 0)) {
      y = 0;
    }
    if (x !== this.x || y !== this.y || w !== this.y) {
      this.x = x;
      this.y = y;
      if (Boolean(w) !== Boolean(this.w)) {
        this.w = w;
        this.forceUpdate();
      } else {
        this.w = w;
        for (const renderer of this._renderers) {
          renderer.renderXYW(x, y, w);
        }
      }
      this.updateFieldPosition();
      this.stage.onChildrenSizeChanged();
    }
    if (save) {
      this.conn.setValue(`${this.path}.@b-xyw`, [x, y, w]);
    } else {
      this.xyzInvalid = false;
    }
    if (this._syncChild) {
      this._syncChild.setXYW(this.x, this.y + this.h, this.w);
    }
  }

  updateFieldPosition = () => {
    let {x, y, w} = this;

    const FullView = this.desc.view;

    if (FullView) {
      this.selfField?.updateFieldPos(x, y + this.viewH, w, 0);
      this.setH(this.viewH); // footer height
    } else if (!w) {
      // minimized block
      const y1 = y + fieldYOffset + 1;
      x -= 1;
      w = fieldHeight + 2;
      for (const field of this.fields) {
        this.fieldItems.get(field).updateFieldPos(x, y1, w, 0);
      }
      this.selfField?.updateFieldPos(x, y1, w, 0);
      this.setH(fieldHeight);
    } else if (this.isSourceBlock) {
      let y1 = y + 1 + fieldYOffset;
      const headerCallField = this.getHeaderCallField();
      if (headerCallField) {
        headerCallField.updateFieldPos(x, y1, w, fieldHeight);
      }
      y1 += this.viewH;
      for (const field of this.getRenderFields()) {
        y1 = this.fieldItems.get(field).updateFieldPos(x, y1, w, fieldHeight);
      }
      const contentH = y1 - fieldYOffset - (y + 1);
      const h = Math.max(fieldHeight, contentH) + 2;
      this.setH(h);
    } else {
      let headerHeight = fieldHeight;

      // special view, right under the header
      headerHeight += this.viewH;

      let y1 = y + 1; // top border;
      y1 += fieldYOffset;

      const headerCallField = this.getHeaderCallField();
      if (headerCallField) {
        headerCallField.updateFieldPos(x, y1, w, fieldHeight);
      }

      y1 += headerHeight;
      for (const field of this.getRenderFields()) {
        y1 = this.fieldItems.get(field).updateFieldPos(x, y1, w, fieldHeight);
      }
      const h = y1 - fieldYOffset + 23 - y; // footer height
      // Align the synthetic source with .ticl-e-block-foot's outbound marker.
      this.selfField?.updateFieldPos(x, y + h - 11, w, 0);
      this.setH(h);
    }
    if (this._syncChild) {
      this._syncChild.setXYW(this.x, this.y + this.h, this.w);
    }
  };

  onAttached() {
    this.startSubscribe();
  }

  onDetached() {
    this.destroy();
  }

  canSync() {
    if (this.isSourceBlock) return false;
    const policy = this.conn.getEditPolicyView();
    return (
      this.descLoaded &&
      this.priorityListener.wasValid &&
      policy.canWriteField(`${this.path}.@b-xyw`) &&
      (!this.autoSyncOnDrop || policy.canWriteField(`${this.path}.#sync`)) &&
      policy.canBindField(`${this.path}.#call`)
    );
  }

  linkSyncParent(parent: BlockItem) {
    if (parent.stage === this.stage && this.canSync()) {
      this.conn.setValue(`${this.path}.@b-xyw`, parent.name);
      this.conn.setBinding(`${this.path}.#call`, `${parent.path}.#emit`, true);
      if (this.autoSyncOnDrop) this.conn.setValue(`${this.path}.#sync`, true);
      this.setSyncParentPath(parent.path);
    }
  }

  unLinkSyncParent() {
    if (!this.canSync()) return;
    this.conn.setBinding(`${this.path}.#call`, null);
    if (this.autoSyncOnDrop) this.conn.setValue(`${this.path}.#sync`, undefined);
    this.setSyncParentPath(null);
  }

  _syncParentPath: string;

  setSyncParentPath(parentPath: string) {
    if (parentPath === this._syncParentPath) {
      return;
    }
    if (this._syncParentPath) {
      this.stage.unlinkParentBlock(this._syncParentPath, this);
    }
    this._syncParentPath = parentPath;
    if (parentPath) {
      this.stage.linkParentBlock(parentPath, this);
    } else {
      this.syncParent = null;
    }
  }

  _syncChild: BlockItem;
  _syncParent: BlockItem;
  set syncParent(parent: BlockItem) {
    if (parent == this._syncParent) {
      return;
    }
    const oldParent = this._syncParent;
    this._syncParent = parent;
    if (oldParent && oldParent._syncChild === this) {
      oldParent.syncChild = null;
    }
    if (parent) {
      parent.syncChild = this;
    }
    // update actual fields to add/remove #call
    this.setP(this.actualFields);
    this.forceUpdate();
  }

  set syncChild(child: BlockItem) {
    if (child == this._syncChild) {
      return;
    }
    const oldChild = this._syncChild;
    this._syncChild = child;
    if (oldChild && oldChild._syncParent === this) {
      oldChild.syncParent = null;
    }
    if (child) {
      child.syncParent = this;
      child.setXYW(this.x, this.y + this.h, this.w);
    }
    this.forceUpdate();
  }

  destroy() {
    this._subscribed = false;
    this.viewListener.unsubscribe();
    if (this._syncChild) {
      this._syncChild.syncParent = null;
      this._syncChild = null;
    }
    if (this._syncParent) {
      this._syncParent.syncChild = null;
      this._syncParent = null;
    }
    this.syncListener.unsubscribe();
    this.priorityListener.unsubscribe();
    this.xywListener.unsubscribe();
    this.styleListener.unsubscribe();
    this.testListener.unsubscribe();
    if (this._syncChild?._syncParent === this) {
      this._syncChild._syncParent = null;
    }
    this.selfField?.destroy();
    this.selfField = null;
    super.destroy();
    this.actualFields = [];
  }
}
