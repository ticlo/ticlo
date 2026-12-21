import React from 'react';
import {PureDataRenderer} from '../component/DataRenderer.ts';
import {TIcon} from '../icon/Icon.tsx';
import {DragDropDiv, DragState} from 'rc-dock';
import {BaseBlockItem, BlockHeaderView, BlockItem, FieldItem, Stage, XYWRenderer} from './Field.tsx';
import {LazyUpdateSubscriber} from '../component/LazyUpdateComponent.tsx';
import {BlockWidget, BlockWidgetProps} from './view/BlockWidget.ts';
import {getFuncStyleFromDesc} from '../util/BlockColors.ts';
import {canAttachAddon, DataMap, FunctionDesc, getFuncDefaultName} from '@ticlo/core/editor.ts';
import {EditPolicyContext} from '../component/EditPolicyContext.tsx';
import {BlockStatus} from './BlockStatus.tsx';
import {BlockAddons} from './BlockAddons.tsx';
import {getDescModule} from '../util/FunctionModule.ts';
import {getTestStateColor, isTestBlockFunctionId} from '../util/TestStatus.ts';

interface BlockViewProps {
  item: BlockItem;
}

interface BlockViewState {
  moving: boolean;
  footDropping: boolean;
  addonDropping: boolean;
  resizing: boolean;
}

function snapW(val: number): number {
  val = Math.round(val);
  const m = val % 24;
  if (m > 20) {
    return val - m + 23;
  } else if (m < 2) {
    return val - m;
  }
  return val;
}

function normalizeLabelW(val: unknown): number | undefined {
  return typeof val === 'number' && Number.isFinite(val) && (val === 0 || val >= 8) ? val : undefined;
}

export class BlockView extends PureDataRenderer<BlockViewProps, BlockViewState> implements XYWRenderer {
  static contextType = EditPolicyContext;
  declare context: React.ContextType<typeof EditPolicyContext>;
  private _rootNode!: HTMLElement;
  private getRef = (node: HTMLDivElement): void => {
    this._rootNode = node;
  };

  private scrollToSelection() {
    const {item} = this.props;
    if (!item.revealOnRender || !item.descLoaded || !this._rootNode) return;
    item.revealOnRender = false;
    const selected = this._rootNode.querySelector('.ticl-e-block-addon-selected') ?? this._rootNode;
    selected.scrollIntoView({block: 'nearest', inline: 'nearest'});
  }

  componentDidMount() {
    super.componentDidMount();
    this.scrollToSelection();
  }

  componentDidUpdate(previous: BlockViewProps) {
    super.componentDidUpdate(previous);
    this.scrollToSelection();
  }

  renderXYW(x: number, y: number, w: number) {
    if (this._rootNode) {
      this._rootNode.style.left = `${x}px`;
      this._rootNode.style.top = `${y}px`;
      if (w) {
        this._rootNode.style.width = `${w}px`;
      }
    }
  }

  renderH(h: number) {
    // ignore h change, since it's handled by html layout
  }

  selectAndDrag = (e: DragState) => {
    const {item} = this.props;
    if (e.event.ctrlKey) {
      item.stage.selectBlock(item.path, true);
    } else {
      item.stage.selectBlock(item.path);
    }
    if (item.selected) {
      const draggingBlocks = item.stage.startDragBlock(e, item);
      if (!draggingBlocks.length) {
        item.stage.focus();
        return;
      }
      if (draggingBlocks.length === 1 && item.w && !item.isSourceBlock) {
        // when dragging 1 block that's not minimized, check if it can be dropped into block footer
        e.setData(
          {moveBlock: item.path, syncBlock: item.canSync() ? item.path : null, stage: item.stage},
          item.conn.getBaseConn()
        );
      }
      e.startDrag(null, null, {opacity: 0.9});
      item.stage.focus();
    }
  };

  selectAndNotDrag = (e: DragState) => {
    const {item} = this.props;
    if (e.event.ctrlKey) {
      item.stage.selectBlock(item.path, true);
    } else {
      item.stage.selectBlock(item.path);
    }
    if (item.stage.selectionChanged) {
      item.stage.onSelect();
    }
    if (item.selected) {
      item.stage.focus();
    }
  };

  onDragMove = (e: DragState) => {
    const {item} = this.props;
    if (item._syncParent && !item._syncParent.selected && e.moved()) {
      item.unLinkSyncParent();
    } else {
      const dropOnFooter = BlockView._footerDropMap.get(e);
      if (dropOnFooter) {
        item.setXYW(dropOnFooter.x, dropOnFooter.y + dropOnFooter.h, dropOnFooter.w);
        return;
      }
    }
    if (!this.state.moving && e.moved()) {
      this.safeSetState({moving: true});
    }
    this.props.item.stage.onDragBlockMove(e);
  };
  onDragEnd = (e: DragState) => {
    this.props.item.stage.onDragBlockEnd(e);
    this.safeSetState({moving: false});
  };

  expandBlock = (e: React.MouseEvent) => {
    const {item} = this.props;
    if (item._syncParent) {
      // Only allow user to double-click the parent block to expand/minimize the block.
      return;
    }
    if (item.w) {
      item.setXYW(item.x, item.y, 0);
    } else {
      item.setXYW(item.x, item.y, 143);
    }
  };

  _baseW: number = -1;

  startDragW = (e: DragState) => {
    let {item} = this.props;
    while (item._syncParent) {
      item = item._syncParent;
    }
    if (!this.context.canWriteField(`${item.path}.@b-xyw`)) return;
    this._baseW = item.w;
    this.safeSetState({resizing: true});
    e.startDrag(null, null, {opacity: 0.9});
  };

  onDragWMove = (e: DragState) => {
    let {item} = this.props;
    let newW = snapW(this._baseW + e.dx);
    if (!(newW > 80)) {
      newW = 80;
    }
    if (newW !== item.w) {
      while (item._syncParent) {
        // adjust the whole synced block chain
        item = item._syncParent;
      }
      item.setXYW(item.x, item.y, newW, true);
    }
  };

  onDragWEnd = (e: DragState) => {
    this._baseW = -1;
    this.safeSetState({resizing: false});
  };

  private getAddonDrop(e: DragState) {
    const {item} = this.props;
    if (item.desc.view || item.isSourceBlock || !item.w) return null;
    const scope = item.conn.getBaseConn();
    const blockData = DragState.getData('blockData', scope);
    if (!blockData || !Object.hasOwn(blockData, '#is')) return null;
    const funcId = blockData['#is'];
    const desc: FunctionDesc =
      DragState.getData('functionDesc', scope) ??
      (typeof funcId === 'string'
        ? item.conn.watchDesc(funcId, getDescModule(funcId, item.stage.getFuncModule()))
        : undefined);
    if (!canAttachAddon(item.desc, desc)) return null;
    let rawName: string =
      DragState.getData('blockName', scope) ||
      (desc && getFuncDefaultName(desc)) ||
      (typeof funcId === 'string' ? funcId : '') ||
      '';
    if (rawName.includes('.')) {
      rawName = rawName.split('.').pop();
    }
    const addonName = rawName.startsWith('#-') ? rawName : `#-${rawName}`;
    const addonData: DataMap = desc.tags?.includes('addon')
      ? {...blockData, '#mode': 'onCall', '~#call': '##.#emit'}
      : {...blockData};
    if (desc.tags?.includes('addon')) delete addonData['#call'];
    return {addonName, addonData};
  }

  static _footerDropMap: WeakMap<DragState, BlockItem> = new WeakMap<DragState, BlockItem>();
  onDragOverFoot = (e: DragState) => {
    const {item} = this.props;
    const addonDrop = this.getAddonDrop(e);
    if (addonDrop) {
      if (
        item.conn.getEditPolicyView().can({
          cmd: 'addBlock',
          path: `${item.path}.${addonDrop.addonName}`,
          data: addonDrop.addonData,
          findName: true,
        })
      ) {
        e.accept('tico-txt-plus');
        this.safeSetState({addonDropping: true});
      } else {
        e.accept('');
        e.reject();
      }
      return;
    }
    if (item._syncChild) {
      return;
    }
    const movingBlockKey: string = DragState.getData('syncBlock', item.conn.getBaseConn());
    const movingBlockStage = DragState.getData('stage', item.conn.getBaseConn());
    if (movingBlockKey && movingBlockKey !== item.path && movingBlockStage === item.stage) {
      BlockView._footerDropMap.set(e, item);
      e.accept('');
      this.safeSetState({footDropping: true});
    }
  };
  onDropFoot = async (e: DragState) => {
    const {item} = this.props;
    this.safeSetState({footDropping: false, addonDropping: false});
    const addonDrop = this.getAddonDrop(e);
    if (addonDrop) {
      const targetPath = `${item.path}.${addonDrop.addonName}`;
      if (
        !item.conn
          .getEditPolicyView()
          .can({cmd: 'addBlock', path: targetPath, data: addonDrop.addonData, findName: true})
      ) {
        return;
      }
      try {
        const result = (await item.conn.addBlock(targetPath, addonDrop.addonData, true)) as {name?: string};
        if (this._rendering !== undefined && item.stage.getBlock(item.path) === item && result?.name) {
          item.stage.selectAddon(`${item.path}.${result.name}`);
          item.stage.focus();
        }
      } catch {
        // ignore rejected drop
      }
      return;
    }
    const movingBlockKey: string = DragState.getData('syncBlock', item.conn.getBaseConn());
    const movingBlockStage = DragState.getData('stage', item.conn.getBaseConn());
    if (movingBlockKey && movingBlockKey !== item.path && movingBlockStage === item.stage) {
      const block = item.stage.getBlock(movingBlockKey);
      if (block) {
        block.linkSyncParent(item);
      }
    }
  };
  onDragLeaveFoot = (e: DragState) => {
    this.safeSetState({footDropping: false, addonDropping: false});
  };

  displayName = new LazyUpdateSubscriber(this);
  labelW = new LazyUpdateSubscriber(this);

  widget = new LazyUpdateSubscriber((widgetName: string) => {
    if (!widgetName) {
      const {item} = this.props;
      item.setViewH(0);
    }
    this.forceUpdate();
  });

  private _labelWDragCleanup?: () => void;

  private applyLabelWDom(w: number | undefined) {
    if (!this._rootNode) return;
    if (w === 0) {
      this._rootNode.classList.remove('ticl-e-block-fixed-label');
      this._rootNode.classList.add('ticl-e-block-hide-labels');
      this._rootNode.style.removeProperty('--ticl-label-w');
    } else if (w != null) {
      this._rootNode.classList.remove('ticl-e-block-hide-labels');
      this._rootNode.classList.add('ticl-e-block-fixed-label');
      this._rootNode.style.setProperty('--ticl-label-w', `${w}px`);
    } else {
      this._rootNode.classList.remove('ticl-e-block-fixed-label', 'ticl-e-block-hide-labels');
      this._rootNode.style.removeProperty('--ticl-label-w');
    }
  }

  onBodyMouseDownCapture = (e: React.MouseEvent) => {
    if (!e.shiftKey || e.button !== 0) return;
    const {item} = this.props;
    if (!this._rootNode || !this.context.canWriteField(`${item.path}.@b-label-w`)) return;
    const fieldEl = (e.target as HTMLElement)?.closest?.('.ticl-e-field') as HTMLElement | null;
    const nameEl = fieldEl?.querySelector('.ticl-e-field-name') as HTMLElement | null;
    if (!nameEl || nameEl.offsetWidth === 0) return;
    const nameRect = nameEl.getBoundingClientRect();
    if (Math.abs(e.clientX - nameRect.right) > 10) return;

    e.preventDefault();
    e.stopPropagation();
    this._labelWDragCleanup?.();

    const rootRect = this._rootNode.getBoundingClientRect();
    const scale =
      rootRect.width > 0 && this._rootNode.offsetWidth > 0 ? rootRect.width / this._rootNode.offsetWidth : 1;
    const initialSaved = normalizeLabelW(this.labelW.value);
    const indentPx = parseFloat(fieldEl.style.getPropertyValue('--ticl-indent')) || 0;
    const baseW = initialSaved ?? Math.round(nameEl.offsetWidth + indentPx);
    const maxW = Math.max(8, Math.round(item.w - (item.isSourceBlock ? 48 : 32)));
    const startX = e.clientX;
    let currentW = initialSaved;
    let moved = false;

    const doc = this._rootNode.ownerDocument;
    const prevCursor = doc.body.style.cursor;
    doc.body.style.cursor = 'ew-resize';

    const onMove = (ev: MouseEvent) => {
      const rawW = Math.round(baseW + (ev.clientX - startX) / scale);
      const nextW = rawW < 8 ? undefined : Math.min(rawW, maxW);
      currentW = nextW;
      moved = true;
      this.applyLabelWDom(nextW);
      ev.preventDefault();
    };
    const finish = (commit: boolean) => {
      doc.removeEventListener('mousemove', onMove, true);
      doc.removeEventListener('mouseup', onUp, true);
      doc.removeEventListener('keydown', onKeyDown, true);
      doc.body.style.cursor = prevCursor;
      this._labelWDragCleanup = undefined;
      if (!commit) {
        this.applyLabelWDom(initialSaved);
      } else if (moved && currentW !== initialSaved) {
        item.conn.setValue(`${item.path}.@b-label-w`, currentW);
      }
    };
    const onUp = () => finish(true);
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        finish(false);
      }
    };
    doc.addEventListener('mousemove', onMove, true);
    doc.addEventListener('mouseup', onUp, true);
    doc.addEventListener('keydown', onKeyDown, true);
    this._labelWDragCleanup = () => finish(false);
  };

  constructor(props: BlockViewProps) {
    super(props);
    this.state = {moving: false, footDropping: false, addonDropping: false, resizing: false};
    this.displayName.subscribe(props.item.conn, `${props.item.path}.#label`);
    this.labelW.subscribe(props.item.conn, `${props.item.path}.@b-label-w`, true);
    this.widget.subscribe(props.item.conn, `${props.item.path}.@b-widget`);
  }

  renderWidthDrag() {
    const {item} = this.props;
    if (item._syncParent || !this.context.canWriteField(`${item.path}.@b-xyw`)) {
      return null;
    }
    return (
      <DragDropDiv
        className="ticl-e-width-drag"
        directDragT={true}
        onDragStartT={this.startDragW}
        onDragMoveT={this.onDragWMove}
        onDragEndT={this.onDragWEnd}
      />
    );
  }

  renderHead(icon: string, callField: FieldItem, iconOnly?: boolean) {
    const {item} = this.props;
    return (
      <BlockHeaderView
        item={callField}
        isStatic={item.isStatic}
        iconOnly={iconOnly}
        onDoubleClick={this.expandBlock}
        onDragStartT={this.selectAndDrag}
        onDragMoveT={this.onDragMove}
        onDragEndT={this.onDragEnd}
        blockItem={item}
        icon={icon}
        displayName={this.displayName.value}
      />
    );
  }

  renderImpl() {
    const {item} = this.props;
    const {moving, footDropping, addonDropping, resizing} = this.state;
    const FullView = item.desc.view as new () => React.Component<BlockWidgetProps>;

    const selectedAddon = item.selectedAddon && <BlockAddons item={item} selectedAddon={item.selectedAddon} />;
    const classNames: string[] = [];
    if (item.selected) {
      classNames.push('ticl-e-block-selected');
    }
    if (item.synced) {
      classNames.push('ticl-e-block-synced');
    }
    if (item._syncChild || footDropping) {
      classNames.push('ticl-e-block-sync-parent');
    }
    if (moving) {
      classNames.push('ticl-e-block-moving');
    }
    if (resizing) {
      classNames.push('ticl-e-block-resizing');
    }

    const isTestBlock = isTestBlockFunctionId(item.desc.id);
    const blockTestStatus = isTestBlock ? undefined : item.testStatus;

    if (FullView) {
      classNames.push('ticl-e-block-full-view');
      let width = item.w;
      if (!(width > 80)) {
        width = 143;
      }
      return (
        <DragDropDiv
          className={classNames.join(' ')}
          directDragT={true}
          getRef={this.getRef}
          style={{top: item.y, left: item.x, width}}
          onDragStartT={this.selectAndDrag}
          onDragMoveT={this.onDragMove}
          onDragEndT={this.onDragEnd}
          onDragOverT={this.onDragOverFoot}
          onDropT={this.onDropFoot}
          onDragLeaveT={this.onDragLeaveFoot}
        >
          <FullView conn={item.conn} path={item.path} updateViewHeight={item.setViewH} />
          {selectedAddon}
          <BlockStatus conn={item.conn} path={item.path} testStatus={blockTestStatus} />
          {this.renderWidthDrag()}
        </DragDropDiv>
      );
    } else if (!item.descLoaded) {
      // data not ready, don't renderer
      return <div ref={this.getRef} />;
    } else {
      let [colorStyle, icon] = getFuncStyleFromDesc(item.desc, item.conn);
      classNames.push('ticl-e-block');
      if (item.dynamicStyle) {
        const [dynamicColor, dynamicIcon] = getFuncStyleFromDesc(item.dynamicStyle, null);
        colorStyle = dynamicColor;
        if (dynamicIcon) {
          icon = dynamicIcon;
        }
      } else if (item.testStatus && isTestBlock) {
        [colorStyle] = getFuncStyleFromDesc({color: getTestStateColor(item.testStatus.state)}, null);
      }
      if (item.w) {
        // not minimized
        let widget: React.ReactNode;
        const WidgetType = BlockWidget.get(this.widget.value);
        if (WidgetType) {
          widget = (
            <div className="ticl-e-block-view" style={{minHeight: item.viewH}}>
              <WidgetType conn={item.conn} path={item.path} updateViewHeight={item.setViewH} />
            </div>
          );
        }
        const labelW = normalizeLabelW(this.labelW.value);
        const blockStyle: React.CSSProperties & {'--ticl-label-w'?: string} = {
          ...colorStyle,
          top: item.y,
          left: item.x,
          width: item.w,
        };
        if (labelW === 0) {
          classNames.push('ticl-e-block-hide-labels');
        } else if (labelW != null) {
          classNames.push('ticl-e-block-fixed-label');
          blockStyle['--ticl-label-w'] = `${labelW}px`;
        }
        if (item.isSourceBlock) {
          classNames.push('ticl-e-block-source');
          return (
            <div ref={this.getRef} className={classNames.join(' ')} style={blockStyle}>
              {this.renderHead(icon, item.getHeaderCallField(), true)}
              <div className="ticl-e-block-source-body">
                {widget}
                <div className="ticl-e-block-body" onMouseDownCapture={this.onBodyMouseDownCapture}>
                  {item.renderFields()}
                </div>
              </div>
              <BlockStatus conn={item.conn} path={item.path} testStatus={blockTestStatus} />
              {selectedAddon}
              {this.renderWidthDrag()}
            </div>
          );
        }
        return (
          <div ref={this.getRef} className={classNames.join(' ')} style={blockStyle}>
            {this.renderHead(icon, item.getHeaderCallField())}
            {widget}
            <div className="ticl-e-block-body" onMouseDownCapture={this.onBodyMouseDownCapture}>
              {item.renderFields()}
            </div>
            <DragDropDiv
              className={addonDropping ? 'ticl-e-block-foot ticl-e-block-foot-addon-dropping' : 'ticl-e-block-foot'}
              directDragT={true}
              onDragStartT={this.selectAndNotDrag}
              onDragOverT={this.onDragOverFoot}
              onDropT={this.onDropFoot}
              onDragLeaveT={this.onDragLeaveFoot}
            >
              <BlockStatus conn={item.conn} path={item.path} testStatus={blockTestStatus} />
              <BlockAddons item={item} selectedAddon={item.selectedAddon} />
              {item.selfField?.outWires.size ? <div className="ticl-e-outbound" /> : null}
              <DragDropDiv
                className="ticl-e-width-drag"
                style={this.context.canWriteField(`${item.path}.@b-xyw`) ? undefined : {display: 'none'}}
                onDragStartT={this.startDragW}
                onDragMoveT={this.onDragWMove}
                onDragEndT={this.onDragWEnd}
              />
            </DragDropDiv>
          </div>
        );
      } else {
        // minimized block
        classNames.push('ticl-e-block-min');
        return (
          <div ref={this.getRef} className={classNames.join(' ')} style={{...colorStyle, top: item.y, left: item.x}}>
            <div className="ticl-e-block-min-bound" />
            {this.renderHead(icon, null, true)}
            {selectedAddon}
            <BlockStatus conn={item.conn} path={item.path} testStatus={blockTestStatus} />
          </div>
        );
      }
    }
  }
  componentWillUnmount() {
    this._labelWDragCleanup?.();
    this.displayName.unsubscribe();
    this.labelW.unsubscribe();
    this.widget.unsubscribe();
    super.componentWillUnmount();
  }
}
