import React, {CSSProperties} from 'react';
import {Button, notification, Modal} from 'antd';
import {ReloadOutlined, UndoOutlined, ZoomInOutlined, ZoomOutOutlined} from '@ant-design/icons';

import {BlockView} from './Block.tsx';
import {WireView} from './Wire.tsx';
import {DragDropDiv, DragState} from 'rc-dock';
import {cssNumber} from '../util/Types.tsx';
import {getDropBlockName, onDragBlockOver, onDropBlock} from './DragDropBlock.tsx';
import ResizeObserver_ from 'resize-observer-polyfill';
const ResizeObserver = (ResizeObserver_ as any).default || ResizeObserver_;
import {BlockStageBase, StagePropsBase} from './BlockStageBase.ts';
import {MiniBlockView} from './MiniStage.tsx';
import debounce from 'lodash/debounce.js';
import clamp from 'lodash/clamp.js';
import {TooltipIconButton} from '../component/TooltipIconButton.tsx';
import {DataMap, decode, encode} from '@ticlo/core';
import {arrayEqual, splitPathName} from '@ticlo/core/editor.ts';
import {t} from '../component/LocalizedLabel.tsx';
import {TicloCurrentFlowContext, TicloStage, TicloStageCommands} from '../component/LayoutContext.ts';

const MINI_WINDOW_SIZE = 128;

interface StageState {
  zoom: number;
  contentWidth: number;
  contentHeight: number;
  stageWidth: number;
  stageHeight: number;
  modal?: React.ReactElement;
}

const zooms = [0.25, 1 / 3, 0.5, 2 / 3, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];

function getNextZoom(v: number) {
  for (const z of zooms) {
    if (z > v) {
      return z;
    }
  }
  return 4;
}

function getPrevZoom(v: number) {
  let result = 0.25;
  for (const z of zooms) {
    if (!(z < v)) {
      break;
    }
    result = z;
  }
  return result;
}

interface BlockStageProps extends StagePropsBase {
  stageId?: string;
  toolButtons?: React.ReactNode;
  onSave?: () => void;
}

export class BlockStage extends BlockStageBase<BlockStageProps, StageState> implements TicloStageCommands {
  readonly kind = 'dataflow';
  static contextType = TicloCurrentFlowContext;

  private stageContext: TicloStage | null = null;
  private static stageCount = 0;
  private defaultStageId = `dataflow:${BlockStage.stageCount++}`;

  get stageId() {
    return this.props.stageId ?? this.defaultStageId;
  }

  activate = () => this.context.activateStage(this.stageId);

  focus() {
    this.getRootElement()?.focus({preventScroll: true});
  }

  protected onSelectionChange(paths: string[]) {
    if (this.stageContext && !arrayEqual(paths, this.stageContext.selection.paths)) {
      this.stageContext = {...this.stageContext, selection: {paths}};
      this.context.registerStage(this.stageContext);
    }
    super.onSelectionChange(paths);
  }

  private pendingReveal?: string;
  private loadedLayer?: string;

  private revealBlock = (path: string): boolean => {
    this.pendingReveal = undefined;
    if (path === this.props.basePath) {
      this.select([path]);
      return true;
    }
    const [parent, name] = splitPathName(path);
    const canvasPath = name.startsWith('#-') ? parent : path;
    const item = this.getBlock(canvasPath);
    if (item) {
      this.select([path]);
      item.revealOnRender = true;
      item.forceUpdate();
      return true;
    }
    if (splitPathName(canvasPath)[0] === this.props.basePath && this.loadedLayer !== this.props.basePath) {
      this.pendingReveal = path;
      return true;
    }
    return false;
  };

  override onChildUpdate(changes: DataMap, basePath: string) {
    super.onChildUpdate(changes, basePath);
    if (basePath === this.props.basePath) {
      this.loadedLayer = basePath;
      if (this.pendingReveal) this.revealBlock(this.pendingReveal);
    }
  }

  private _rootNode!: HTMLElement;
  private getRootRef = (node: HTMLDivElement): void => {
    this._rootNode = node;
    if (node) {
      node.addEventListener('wheel', this.onWheel, {passive: false});
    }
  };

  private _scrollNode!: HTMLElement;
  private getScrollLayerRef = (node: HTMLDivElement): void => {
    if (this._scrollNode) {
      this._scrollNode.removeEventListener('scroll', this.handleScroll);
      this._scrollNode.removeEventListener('touchstart', this.onTouchStart, true);
      const doc = this._scrollNode.ownerDocument;
      doc.removeEventListener('touchmove', this.onTouchMove, true);
      doc.removeEventListener('touchend', this.onTouchEnd, true);
      doc.removeEventListener('touchcancel', this.onTouchEnd, true);
    }
    this._scrollNode = node;
    this._touchGesture = null;
    this._handlingTouchGesture = false;
    if (node) {
      node.addEventListener('scroll', this.handleScroll, {passive: true});
      node.addEventListener('touchstart', this.onTouchStart, {capture: true, passive: false});
      const doc = node.ownerDocument;
      doc.addEventListener('touchmove', this.onTouchMove, {capture: true, passive: false});
      doc.addEventListener('touchend', this.onTouchEnd, true);
      doc.addEventListener('touchcancel', this.onTouchEnd, true);
    }
  };

  private _bgNode!: HTMLElement;
  private getBgRef = (node: HTMLDivElement): void => {
    this._bgNode = node;
  };

  getRefElement() {
    return this._bgNode;
  }

  getRootElement() {
    return this._rootNode;
  }

  private _selectRectNode!: HTMLElement;
  private getSelectRectRef = (node: HTMLDivElement): void => {
    this._selectRectNode = node;
  };

  private _miniWindowNode!: HTMLElement;
  private getMiniWindowRef = (node: HTMLDivElement): void => {
    this._miniWindowNode = node;
  };

  constructor(props: StagePropsBase) {
    super(props);
    this.state = {
      zoom: 1,
      contentWidth: 0,
      contentHeight: 0,
      stageWidth: 0,
      stageHeight: 0,
    };
  }

  resizeObserver: ResizeObserver;

  componentDidMount() {
    super.componentDidMount();
    this.stageContext = {
      id: this.stageId,
      basePath: this.props.basePath,
      kind: this.kind,
      conn: this.props.conn,
      funcModule: this.props.funcModule,
      selection: {paths: []},
      select: this.select,
      revealBlock: this.revealBlock,
      save: this.save,
      copy: this.copy,
      paste: this.paste,
      undo: this.undo,
      redo: this.redo,
      deleteSelection: this.deleteSelection,
    };
    this.context.registerStage(this.stageContext);
    if (this.props.stageId == null) this.activate();
    this.resizeObserver = new ResizeObserver(this.handleResize);
    this.resizeObserver.observe(this._rootNode);
  }

  _hasPopup = false;

  static findOpenPopups() {
    return (
      document.querySelector(
        'body>div:not([id])>div>div.ant-select-dropdown:not(.ant-select-dropdown-hidden):not(.slide-up-leave)'
      ) != null ||
      document.querySelector(
        'body>div:not([id])>div>div.ant-picker-dropdown:not(.ant-picker-dropdown-hidden):not(.slide-up-leave)'
      ) != null ||
      document.querySelector(
        'body>div:not([id])>div>div.ant-dropdown:not(.ant-dropdown-hidden):not(.slide-up-leave)'
      ) != null ||
      document.querySelector(
        'body>div:not([id])>div>div.ticl-e-dropdown:not(.ticl-e-dropdown-hidden):not(.slide-up-leave)'
      ) != null
    );
  }

  onSelectRectDragStart = (e: DragState) => {
    if (e.event.target === this._bgNode) {
      const rect = this._bgNode.getBoundingClientRect();
      this._dragingSelect = [(e.clientX - rect.left) * e.component.scaleX, (e.clientY - rect.top) * e.component.scaleY];
      e.startDrag(null, null, {opacity: 0.9});
      this._selectRectNode.style.display = 'block';
      this._hasPopup = BlockStage.findOpenPopups();
    }
  };

  onDragSelectMove = (e: DragState) => {
    const [x1, y1] = this._dragingSelect;
    const x2 = e.dx + x1;
    const y2 = e.dy + y1;
    this._selectRectNode.style.left = `${cssNumber(Math.min(x1, x2))}px`;
    this._selectRectNode.style.width = `${cssNumber(Math.abs(x1 - x2))}px`;
    this._selectRectNode.style.top = `${cssNumber(Math.min(y1, y2))}px`;
    this._selectRectNode.style.height = `${cssNumber(Math.abs(y1 - y2))}px`;
  };
  onDragSelectEnd = (e: DragState) => {
    // if e==null, then the dragging is canceled
    if (e && e.event) {
      // when single click blank area closed some popups, skip the de-selecting
      if (!(e.dx === 0 && e.dy === 0 && this._hasPopup && !BlockStage.findOpenPopups())) {
        this.clearSelectedChildren();
        const [x1, y1] = this._dragingSelect;
        const x2 = e.dx + x1;
        const y2 = e.dy + y1;
        const left = Math.min(x1, x2) - 1;
        const right = Math.max(x1, x2) + 1;
        const top = Math.min(y1, y2) - 1;
        const bottom = Math.max(y1, y2) + 1;
        const addToSelect = e.event.shiftKey || e.event.ctrlKey;
        for (const [blockKey, blockItem] of this._blocks) {
          if (
            blockItem.x >= left &&
            blockItem.w + blockItem.x <= right &&
            blockItem.y >= top &&
            blockItem.y + 24 <= bottom
          ) {
            blockItem.setSelected(true);
          } else if (blockItem.selected && !addToSelect) {
            blockItem.setSelected(false);
          }
        }

        if (e.dx === 0 && e.dy === 0) {
          this.onSelectBase();
        } else {
          this.onSelect();
        }
      }
      this.focus();
    }
    this._selectRectNode.style.display = null;
    this._selectRectNode.style.width = '0';
    this._dragingSelect = null;
  };
  onRightDragStart = (e: DragState) => {
    if (e.dragType === 'right') {
      this._dragScrollPos = [this._scrollX, this._scrollY];
      e.startDrag(null, null, {opacity: 0.9});
    }
  };
  onRightDragMove = (e: DragState) => {
    this.onDragMoveScroll(e, true);
  };
  onRightDragEnd = (e: DragState) => {
    this._dragScrollPos = null;
  };

  onDragOver = (e: DragState) => {
    const {conn} = this.props;
    // Only new-block drops are handled here; other drags may simply move existing UI.
    if (!DragState.getData('blockData', conn.getBaseConn())) return;
    if (!this.canDropBlock(e)) return e.reject();
    onDragBlockOver(conn, e);
  };

  onDrop = (e: DragState) => {
    const {conn, basePath} = this.props;
    if (!this.canDropBlock(e)) return;
    onDropBlock(conn, e, this.createBlock, this._bgNode, basePath);
  };

  canDropBlock(e: DragState) {
    const {conn, basePath} = this.props;
    const data = DragState.getData('blockData', conn.getBaseConn());
    if (!data) return false;
    const name = getDropBlockName(conn, e, basePath, data);
    const parent =
      e.event.altKey || DragState.getData('isStaticBlock', conn.getBaseConn()) ? this._staticPath : basePath;
    return this.policy.can({cmd: 'addBlock', path: `${parent}.${name}`, data, findName: true});
  }

  handleResize = () => {
    if (this.onResizeDebounce) {
      this.onResizeDebounce();
    }
  };
  _scrollX = 0;
  _scrollY = 0;
  _pendingScroll: [number, number];

  handleScroll = (event: UIEvent) => {
    if (this._scrollX !== this._scrollNode.scrollLeft || this._scrollY !== this._scrollNode.scrollTop) {
      this._scrollX = this._scrollNode.scrollLeft;
      this._scrollY = this._scrollNode.scrollTop;
      this.forceUpdate();
    }
  };

  componentDidUpdate(prevProps: Readonly<BlockStageProps>, prevState: Readonly<StageState>, snapshot?: any): void {
    super.componentDidUpdate(prevProps, prevState);
    if (
      prevProps.basePath !== this.props.basePath ||
      prevProps.stageId !== this.props.stageId ||
      prevProps.conn !== this.props.conn ||
      prevProps.funcModule !== this.props.funcModule
    ) {
      const wasActive = this.context.activeStage?.id === this.stageContext.id;
      if (this.stageContext.id !== this.stageId) this.context.unregisterStage(this.stageContext.id);
      this.stageContext = {
        ...this.stageContext,
        id: this.stageId,
        basePath: this.props.basePath,
        conn: this.props.conn,
        funcModule: this.props.funcModule,
      };
      this.context.registerStage(this.stageContext);
      if (wasActive) this.activate();
    }
    if (this._pendingScroll) {
      this._scrollX = this._pendingScroll[0];
      if (this._scrollX > this._scrollNode.scrollWidth - this._scrollNode.clientWidth) {
        this._scrollX = this._scrollNode.scrollWidth - this._scrollNode.clientWidth;
      }
      this._scrollNode.scrollLeft = this._scrollX;

      this._scrollY = this._pendingScroll[1];
      if (this._scrollY > this._scrollNode.scrollHeight - this._scrollNode.clientHeight) {
        this._scrollY = this._scrollNode.scrollHeight - this._scrollNode.clientHeight;
      }
      this._scrollNode.scrollTop = this._scrollY;

      this._pendingScroll = null;
    }
  }

  _dragScrollPos?: [number, number];
  onZoomWindowDragStart = (e: DragState) => {
    this._dragScrollPos = [this._scrollX, this._scrollY];
    e.startDrag(null, null, {opacity: 0.9});
  };
  onDragMoveScroll = (e: {dx: number; dy: number}, reverseDrag = false) => {
    const {zoom, contentWidth, contentHeight, stageWidth, stageHeight} = this.state;
    const viewWidth = Math.max(contentWidth, Math.floor(stageWidth / zoom));
    const viewHeight = Math.max(contentHeight, Math.floor(stageHeight / zoom));
    let posRatio: number;
    if (!reverseDrag) {
      const miniScale = Math.min(MINI_WINDOW_SIZE / viewWidth, MINI_WINDOW_SIZE / viewHeight);
      posRatio = zoom / miniScale;
    } else {
      posRatio = -1;
    }
    let scrollX = Math.round(this._dragScrollPos[0] + e.dx * posRatio);
    let scrollY = Math.round(this._dragScrollPos[1] + e.dy * posRatio);
    if (scrollX < 0) {
      scrollX = 0;
    } else if (scrollX > this._scrollNode.scrollWidth - this._scrollNode.clientWidth) {
      scrollX = this._scrollNode.scrollWidth - this._scrollNode.clientWidth;
    }
    if (scrollY < 0) {
      scrollY = 0;
    } else if (scrollY > this._scrollNode.scrollHeight - this._scrollNode.clientHeight) {
      scrollY = this._scrollNode.scrollHeight - this._scrollNode.clientHeight;
    }

    if (this._pendingScroll) {
      this._pendingScroll = [scrollX, scrollY];
    } else {
      this._scrollNode.scrollLeft = scrollX;
      this._scrollNode.scrollTop = scrollY;
    }
  };
  onZoomWindowDragEnd = (e: DragState) => {
    this._dragScrollPos = null;
  };

  private _handlingTouchGesture = false;
  private _touchGesture: {ids: number[]; distance: number; zoom: number; zoomEnabled: boolean; x: number; y: number};

  private touchPosition(touches: TouchList) {
    const [first, second] = Array.from(touches);
    const rect = this._scrollNode.getBoundingClientRect();
    return {
      x: (((first.clientX + second.clientX) / 2 - rect.left) * this._scrollNode.offsetWidth) / rect.width,
      y: (((first.clientY + second.clientY) / 2 - rect.top) * this._scrollNode.offsetHeight) / rect.height,
      distance: Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY),
    };
  }

  private onTouchStart = (e: TouchEvent) => {
    if (e.touches.length < 2) {
      return;
    }
    if (!Array.from(e.touches).every((touch) => this._scrollNode.contains(touch.target as Node))) {
      return;
    }
    // rc-dock cancels active block, wire and selection drags on Escape.
    if (!this._handlingTouchGesture) {
      this._scrollNode.ownerDocument.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}));
    }
    this._handlingTouchGesture = true;
    e.preventDefault();
    e.stopPropagation();
    this._touchGesture = null;
    if (e.touches.length === 2) {
      const {x, y, distance} = this.touchPosition(e.touches);
      if (distance > 0) {
        const {zoom} = this.state;
        const [scrollX, scrollY] = this._pendingScroll ?? [this._scrollNode.scrollLeft, this._scrollNode.scrollTop];
        this._touchGesture = {
          ids: Array.from(e.touches, (touch) => touch.identifier),
          distance,
          zoom,
          zoomEnabled: false,
          x: (scrollX + x) / zoom,
          y: (scrollY + y) / zoom,
        };
      }
    }
  };

  private onTouchMove = (e: TouchEvent) => {
    if (!this._handlingTouchGesture) {
      return;
    }
    e.preventDefault();
    // Keep rc-dock's pending single-finger drags from starting during a pinch.
    e.stopImmediatePropagation();
    const gesture = this._touchGesture;
    if (!gesture || e.touches.length !== 2) {
      return;
    }
    const {x, y, distance} = this.touchPosition(e.touches);
    const ratio = distance / gesture.distance;
    if (ratio < 0.75 || ratio > 1.25) {
      gesture.zoomEnabled = true;
    }
    const zoom = gesture.zoomEnabled ? clamp(gesture.zoom * ratio, 0.25, 4) : gesture.zoom;
    this._pendingScroll = [Math.max(0, gesture.x * zoom - x), Math.max(0, gesture.y * zoom - y)];
    this.safeSetState({zoom});
    // Panning also needs a commit when the zoom is unchanged.
    this.forceUpdate();
  };

  private onTouchEnd = (e: TouchEvent) => {
    if (
      e.type === 'touchcancel' ||
      !this._touchGesture?.ids.every((id) => Array.from(e.touches).some((t) => t.identifier === id))
    ) {
      this._touchGesture = null;
    }
    // Do not turn the remaining finger into a block drag.
    if (e.touches.length === 0) {
      this._handlingTouchGesture = false;
    }
  };

  getMiniStageStyle(): {
    miniStageStyle?: CSSProperties;
    minStageBgStyle?: CSSProperties;
    miniWindowStyle?: CSSProperties;
  } {
    const {zoom, contentWidth, contentHeight, stageWidth, stageHeight} = this.state;
    const viewWidth = Math.max(contentWidth, Math.floor(stageWidth / zoom));
    const viewHeight = Math.max(contentHeight, Math.floor(stageHeight / zoom));
    const miniScale = Math.min(MINI_WINDOW_SIZE / viewWidth, MINI_WINDOW_SIZE / viewHeight);
    const miniWidth = miniScale * viewWidth;
    const miniHeight = miniScale * viewHeight;

    const windowWidth = (stageWidth * miniScale) / zoom;
    const windowHeight = (stageHeight * miniScale) / zoom;
    if (!windowWidth || !windowHeight || (windowWidth > miniWidth - 1 && windowHeight > miniHeight - 1)) {
      return {};
    }

    const miniStageStyle = {
      transform: `scale(${miniScale},${miniScale})`,
    };
    const minStageBgStyle = {
      width: Math.ceil(viewWidth * miniScale),
      height: Math.ceil(viewHeight * miniScale),
    };
    const miniWindowStyle = {
      width: windowWidth,
      height: windowHeight,
      left: (this._scrollX * miniScale) / zoom,
      top: (this._scrollY * miniScale) / zoom,
    };
    return {miniStageStyle, minStageBgStyle, miniWindowStyle};
  }

  onWheel = (e: WheelEvent) => {
    if (e.altKey) {
      if (e.deltaY < 0) {
        this.zoomIn(e);
      } else if (e.deltaY > 0) {
        this.zoomOut(e);
      }
      e.stopPropagation();
      e.preventDefault();
    }
  };
  zoomIn = (event: any) => {
    const {zoom} = this.state;
    if (!(event instanceof MouseEvent)) {
      event = null;
    }
    if (zoom < 4) {
      const newZoom = getNextZoom(zoom);
      this.changeZoom(newZoom, event);
      this.safeSetState({zoom: newZoom});
    }
  };
  zoomOut = (event: any) => {
    const {zoom} = this.state;
    if (!(event instanceof MouseEvent)) {
      event = null;
    }
    if (zoom > 0.25) {
      const newZoom = getPrevZoom(zoom);
      this.changeZoom(newZoom, event);
      this.safeSetState({zoom: newZoom});
    }
  };

  changeZoom(newZoom: number, event?: {clientX: number; clientY: number}) {
    const {zoom, stageWidth, stageHeight, contentWidth, contentHeight} = this.state;
    let offX = stageWidth / 2;
    let offY = stageHeight / 2;
    if (event) {
      const rect = this._scrollNode.getBoundingClientRect();
      offX = ((event.clientX - rect.left) * this._scrollNode.offsetWidth) / rect.width;
      offY = ((event.clientY - rect.top) * this._scrollNode.offsetHeight) / rect.height;
    }
    const centerX = (this._scrollX + offX) / zoom;
    const centerY = (this._scrollY + offY) / zoom;
    let pendingScrollX = centerX * newZoom - offX;
    let pendingScrollY = centerY * newZoom - offY;
    if (pendingScrollX < 0) {
      pendingScrollX = 0;
    }
    if (pendingScrollY < 0) {
      pendingScrollY = 0;
    }
    this._pendingScroll = [pendingScrollX, pendingScrollY];
    if (this._dragScrollPos) {
      this._dragScrollPos[0] += pendingScrollX - this._scrollX;
      this._dragScrollPos[1] += pendingScrollY - this._scrollY;
    }
  }

  onResize = () => {
    if (!(this._scrollNode.offsetWidth > 32 && this._scrollNode.offsetHeight > 32)) {
      // ignore resize event when size is too small
      // measure and layout is useless
      return;
    }
    this.safeSetState({
      stageWidth: this._scrollNode.offsetWidth - 11,
      stageHeight: this._scrollNode.offsetHeight - 11,
    });
  };
  onResizeDebounce = debounce(this.onResize, 500);

  measureChildren = () => {
    let width = 0;
    let height = 0;
    // add blocks
    for (const [key, blockItem] of this._blocks) {
      // TODO check width height other time
      if (blockItem.w + blockItem.x > width) {
        width = blockItem.w + blockItem.x;
      }
      if (blockItem.h + blockItem.y > height) {
        height = blockItem.h + blockItem.y;
      }
    }
    this.safeSetState({
      contentWidth: width + 32,
      contentHeight: height + 32,
    });
  };
  measureChildrenDebounce = debounce(this.measureChildren, 40);

  onChildrenSizeChanged() {
    if (this.measureChildrenDebounce && !this._draggingBlocks) {
      this.measureChildrenDebounce();
    }
  }

  undo = () => {
    const {conn, basePath} = this.props;
    conn.undo(basePath);
    return true;
  };
  redo = () => {
    const {conn, basePath} = this.props;
    conn.redo(basePath);
    return true;
  };

  renderImpl() {
    const {style, conn, basePath, toolButtons} = this.props;
    const {zoom, contentWidth, contentHeight, stageWidth, stageHeight, modal} = this.state;

    const children: React.ReactNode[] = [];
    const miniChildren: React.ReactNode[] = [];

    // add wires
    for (const [key, fieldItem] of this._fields) {
      if (fieldItem.inWire) {
        children.push(<WireView key={`~${key}`} item={fieldItem.inWire} />);
      }
    }
    // add blocks
    for (const [key, blockItem] of this._blocks) {
      children.push(<BlockView key={key} item={blockItem} />);
      miniChildren.push(<MiniBlockView key={key} item={blockItem} />);
    }

    const viewWidth = Math.max(contentWidth, Math.floor(stageWidth / zoom));
    const viewHeight = Math.max(contentHeight, Math.floor(stageHeight / zoom));

    // work around of how browser calculate scroll content size
    // since the size before scale and after scale are both counted, we need to get the smaller one
    const contentSizeZoom = zoom > 1 ? 1 : zoom;

    const contentLayerStyle = {
      transform: `scale(${zoom},${zoom})`,
      width: viewWidth * contentSizeZoom,
      height: viewHeight * contentSizeZoom,
    };
    const contentBgStyle = {
      width: viewWidth,
      height: viewHeight,
    };

    const {miniStageStyle, minStageBgStyle, miniWindowStyle} = this.getMiniStageStyle();

    let miniStage: React.ReactNode;
    if (miniWindowStyle) {
      miniStage = (
        <div className="ticl-e-mini-stage-bg" style={minStageBgStyle}>
          <div className="ticl-e-mini-stage" style={miniStageStyle}>
            {miniChildren}
          </div>
          <DragDropDiv
            getRef={this.getMiniWindowRef}
            className="ticl-e-mini-stage-window"
            style={miniWindowStyle}
            onDragStartT={this.onZoomWindowDragStart}
            onDragMoveT={this.onDragMoveScroll}
            onDragEndT={this.onZoomWindowDragEnd}
          />
        </div>
      );
    }

    return (
      <div
        style={style}
        className={`ticl-e-stage${this.context.activeStage?.id === this.stageId ? ' ticl-e-selected-stage' : ''}`}
        ref={this.getRootRef}
        onMouseDown={this.onMouseDown}
        onPointerUpCapture={this.activate}
        tabIndex={0}
      >
        <DragDropDiv
          className="ticl-e-stage-scroll"
          getRef={this.getScrollLayerRef}
          onDragOverT={this.onDragOver}
          onDropT={this.onDrop}
        >
          <DragDropDiv
            className="ticl-e-stage-scroll-content"
            style={contentLayerStyle}
            onDragStartT={this.onRightDragStart}
            onDragMoveT={this.onRightDragMove}
            onDragEndT={this.onRightDragEnd}
            useRightButtonDragT={true}
          >
            <DragDropDiv
              className="ticl-e-stage-bg"
              getRef={this.getBgRef}
              style={contentBgStyle}
              directDragT={true}
              onDragStartT={this.onSelectRectDragStart}
              onDragMoveT={this.onDragSelectMove}
              onDragEndT={this.onDragSelectEnd}
            />
            {children}
            <div ref={this.getSelectRectRef} className="ticl-e-block-select-rect" />
          </DragDropDiv>
        </DragDropDiv>
        <div className="ticl-e-stage-zoom">
          <div className="ticl-e-hbox">
            <Button className="ticl-e-icon-btn" shape="circle" icon={<ZoomOutOutlined />} onClick={this.zoomOut} />
            <span className="ticl-e-stage-zoom-label">{Math.round(zoom * 100)}%</span>
            <Button className="ticl-e-icon-btn" shape="circle" icon={<ZoomInOutlined />} onClick={this.zoomIn} />
          </div>
          {miniStage}
        </div>
        <div className="ticl-e-stage-toolbar">
          {toolButtons}
          <TooltipIconButton
            conn={conn}
            path={`${basePath}.#flow.@has-undo`}
            tooltip={t('Undo')}
            tooltipPlacement="left"
            icon={<UndoOutlined />}
            onClick={this.undo}
          />
          <TooltipIconButton
            conn={conn}
            path={`${basePath}.#flow.@has-redo`}
            tooltip={t('Redo')}
            tooltipPlacement="left"
            icon={<ReloadOutlined />}
            onClick={this.redo}
          />
        </div>
        {modal}
      </div>
    );
  }

  onMouseDown = () => {
    this.focus();
  };

  save = () => {
    const {onSave} = this.props;
    if (!this.policy.can({cmd: 'applyFlowChange', path: this.props.basePath})) return false;
    if (onSave) {
      onSave();
      return true;
    }
    return false;
  };

  deleteSelection = () => this.deleteSelectedBlocks();

  copy = () => {
    if (this.selectedChildren.size) return false;
    const props = this.getSelectedBlockProps();
    if (!props.length) {
      return false;
    }
    this.copyProps(props);
    return true;
  };

  async copyProps(props: string[]) {
    try {
      const {conn, basePath} = this.props;
      const data = await conn.copy(basePath, props);
      await window.navigator.clipboard.writeText(encode(data.value));
    } catch (e) {
      notification.error({title: 'Failed to copy', description: String(e)});
    }
  }

  getSelectedBlockProps() {
    const {basePath} = this.props;
    const props: string[] = [];
    const basePathDot = `${basePath}.`;
    for (const [, blockItem] of this._blocks) {
      if (blockItem.selected && blockItem.path.startsWith(basePathDot)) {
        props.push(blockItem.path.substring(basePathDot.length));
      }
    }
    return props;
  }

  paste = (e: React.ClipboardEvent) => {
    const txt = e.clipboardData.getData('Text');
    try {
      const data = decode(txt);
      if (data && typeof data === 'object') {
        this.pasteData(data);
      } else {
        notification.error({title: 'Failed to paste', description: 'Invalid input'});
      }
    } catch (e) {
      notification.error({title: 'Failed to paste', description: String(e)});
    }
    return true;
  };
  async pasteData(data: DataMap, resolve?: 'overwrite' | 'rename') {
    const {conn, basePath} = this.props;
    const error = this.policy.check({cmd: 'paste', path: basePath, data, resolve}, (path) => this._blocks.has(path));
    if (error) {
      notification.error({title: 'Failed to paste', description: error});
      return;
    }
    if (!resolve) {
      const existing: string[] = [];
      // check if object already exist
      for (const key in data) {
        if (key === '#static') {
          const staticData = data['#static'];
          if (staticData && typeof staticData === 'object') {
            for (const skey in staticData) {
              if (this._blocks.has(`${basePath}.#static.${skey}`)) {
                existing.push(`#static.${skey}`);
              }
            }
          }
        } else if (this._blocks.has(`${basePath}.${key}`)) {
          existing.push(key);
        }
      }
      if (existing.length) {
        this.showPasteConflict(existing, data);
        return;
      }
    }
    try {
      const response = await conn.paste(basePath, data, resolve);
      if (Array.isArray(response.pasted) && response.pasted.length) {
        setTimeout(() => {
          // make sure this is not unmounted
          if (this._mounted) {
            this.clearSelectedChildren();
            const paths = new Set(response.pasted.map((s: string) => `${basePath}.${s}`));
            for (const [blockKey, blockItem] of this._blocks) {
              if (paths.has(blockKey)) {
                blockItem.setSelected(true);
              } else {
                blockItem.setSelected(false);
              }
            }
            this.onSelect();
            this.focus();
          }
        }, 1);
      }
    } catch (e) {
      notification.error({title: 'Failed to paste', description: String(e)});
    }
    this.closeModal();
  }
  showPasteConflict(blocks: string[], data: DataMap) {
    this.setState({
      modal: (
        <Modal
          open={true}
          title="Conflict"
          onCancel={this.closeModal}
          bodyStyle={{whiteSpace: 'pre'}}
          footer={[
            <Button key="cancel" onClick={this.closeModal}>
              Cancel
            </Button>,
            <Button key="rename" onClick={() => this.pasteData(data, 'rename')}>
              Rename
            </Button>,
            <Button key="overwrite" onClick={() => this.pasteData(data, 'overwrite')}>
              Overwrite
            </Button>,
          ]}
        >
          <p>Following blocks already exist:</p>
          <p>{blocks.join('\n')}</p>
        </Modal>
      ),
    });
  }

  closeModal = () => {
    this.setState({modal: null});
  };

  componentWillUnmount() {
    this.context.unregisterStage(this.stageId);
    this.stageContext = null;

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
    }

    this.onResizeDebounce.cancel();

    this.measureChildrenDebounce.cancel();

    super.componentWillUnmount();
  }
}
