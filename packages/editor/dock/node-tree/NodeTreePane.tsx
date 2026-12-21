import React from 'react';
import {ClientConn} from '@ticlo/core/editor.ts';
import {libraryPath} from '@ticlo/core/util/LibraryMetadata.ts';
import {TicloDefaultLibraryContext, TicloLayoutContext, TicloLayoutContextType} from '../../component/LayoutContext.ts';
import {NodeTree, type ModuleAutoLoad, type NodeTreeOpenAction} from '../../node-tree/NodeTree.tsx';
import {Button, Input, Menu, Tooltip} from 'antd';
import {FileAddOutlined, FolderAddOutlined, ReloadOutlined} from '@ant-design/icons';

import {AddNewFlowDialog} from '../../popup/AddNewFlowDialog.tsx';
import {DragDrop, DragState} from 'rc-dock';
import {t} from '../../component/LocalizedLabel.tsx';
import {showModal} from '../../popup/ShowModal.tsx';
import {requestCallbacks} from '../../util/RequestCallbacks.ts';

interface Props {
  conn: ClientConn;
  basePaths: string[];
  hideRoot?: boolean;
  onSelect?: (keys: string[]) => void;
  showMenu?: boolean;
  openActions?: readonly NodeTreeOpenAction[];
  onOpenStoredFlow?: NodeTreeOpenAction['onOpen'];
  moduleAutoLoad?: ModuleAutoLoad;
  showStoredFlows?: boolean;
  expandPaths?: string[];
}

interface State {
  selectedKeys: string[];
}

export class NodeTreePane extends React.PureComponent<Props, State> {
  static contextType = TicloLayoutContextType;
  declare context: TicloLayoutContext;

  state: State = {selectedKeys: []};

  _nodeTree: NodeTree;
  getNodeTree = (ref: NodeTree) => {
    this._nodeTree = ref;
  };
  private lastDefaultLibrary?: string;
  private defaultExpandPaths?: string[];
  private getDefaultExpandPaths(defaultLibrary: string): string[] | undefined {
    if (defaultLibrary !== this.lastDefaultLibrary) {
      this.lastDefaultLibrary = defaultLibrary;
      this.defaultExpandPaths =
        defaultLibrary && defaultLibrary !== '#root' ? [libraryPath(defaultLibrary)] : undefined;
    }
    return this.defaultExpandPaths;
  }

  onChange(selectedKeys: string[]) {
    this.setState({selectedKeys});
  }

  onSourceChange(source: any): void {}

  componentDidMount(): void {
    this.context?.getSelectedPaths().listen(this);
  }
  componentWillUnmount(): void {
    this.context?.getSelectedPaths().unlisten(this);
  }

  reload = () => {
    this._nodeTree?.reload();
  };

  showNewFlowModel = () => {
    const {conn} = this.props;
    showModal(<AddNewFlowDialog conn={conn} basePath={null} />, this.context.showModal);
  };
  showNewFolderModel = () => {
    const {conn} = this.props;
    showModal(<AddNewFlowDialog conn={conn} basePath={null} isFolder={true} />, this.context.showModal);
  };

  newFlowOrFolderDragOver = (e: DragState) => {
    const {conn} = this.props;
    const functionId = DragState.getData('functionId', conn.getBaseConn());
    console.log(functionId);
    if (functionId !== 'flow:folder' && functionId !== 'flow:library') {
      e.reject();
      return;
    }
    const path = DragState.getData('path', conn.getBaseConn());
    if (path) {
      e.accept('tico-txt-plus');
    }
  };
  newFlowDrop = (e: DragState) => {
    const {conn} = this.props;
    const path = DragState.getData('path', conn.getBaseConn());
    if (path) {
      showModal(<AddNewFlowDialog conn={conn} basePath={`${path}.`} />, this.context.showModal);
    }
  };
  newFolderDrop = (e: DragState) => {
    const {conn} = this.props;
    const path = DragState.getData('path', conn.getBaseConn());
    if (path) {
      showModal(<AddNewFlowDialog conn={conn} basePath={`${path}.`} isFolder={true} />, this.context.showModal);
    }
  };
  render() {
    const {conn, basePaths, hideRoot, onSelect, showMenu, openActions, moduleAutoLoad, showStoredFlows, expandPaths} =
      this.props;
    const {selectedKeys} = this.state;

    return (
      <div className="ticl-e-node-tree-pane">
        {showMenu ? (
          <div className="ticl-e-top-menu-box ticl-e-hbox">
            <Tooltip title={t('Reload')}>
              <Button size="small" icon={<ReloadOutlined />} onClick={this.reload} />
            </Tooltip>
            <Tooltip title={t('New Dataflow')}>
              <DragDrop onDragOverT={this.newFlowOrFolderDragOver} onDropT={this.newFlowDrop}>
                <Button size="small" icon={<FileAddOutlined />} onClick={this.showNewFlowModel} />
              </DragDrop>
            </Tooltip>
            <Tooltip title={t('New Folder')}>
              <DragDrop onDragOverT={this.newFlowOrFolderDragOver} onDropT={this.newFolderDrop}>
                <Button size="small" icon={<FolderAddOutlined />} onClick={this.showNewFolderModel} />
              </DragDrop>
            </Tooltip>
          </div>
        ) : null}
        <TicloDefaultLibraryContext.Consumer>
          {(defaultLibrary) => (
            <NodeTree
              ref={this.getNodeTree}
              conn={conn}
              basePaths={basePaths}
              hideRoot={hideRoot}
              selectedKeys={selectedKeys || []}
              onSelect={onSelect}
              openActions={openActions}
              moduleAutoLoad={moduleAutoLoad}
              showStoredFlows={showStoredFlows}
              expandPaths={
                expandPaths ?? (basePaths.includes('') ? this.getDefaultExpandPaths(defaultLibrary) : undefined)
              }
              onOpenStoredFlow={(path, canApply) =>
                (this.props.onOpenStoredFlow ?? this.context.editFlow)?.(
                  path,
                  canApply ? () => conn.applyFlowChange(path, undefined, requestCallbacks) : null
                )
              }
            />
          )}
        </TicloDefaultLibraryContext.Consumer>
      </div>
    );
  }
}
