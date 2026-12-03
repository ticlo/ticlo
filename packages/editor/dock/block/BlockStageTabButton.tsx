import React, {useContext} from 'react';
import {Button, Dropdown} from 'antd';
import {CloseOutlined, SaveOutlined} from '@ant-design/icons';

import {DockContext, DockContextType, type TabData} from 'rc-dock';
import {LazyUpdateComponent} from '../../component/LazyUpdateComponent.tsx';
import {Block} from '@ticlo/core';
import {ClientConn, ValueSubscriber, ValueUpdate, getDisplayName, TRUNCATED} from '@ticlo/core/editor.ts';
import {flowRefFromPath} from '@ticlo/core/block/FlowRuntime.ts';
import {NoSerialize} from '@ticlo/core/util/NoSerialize.ts';
import {TicloCurrentFlowContext, TicloDefaultLibraryContext} from '../../component/LayoutContext.ts';
import {EditPolicyContext} from '../../component/EditPolicyContext.tsx';
import {LocalizedNodeName, t} from '../../component/LocalizedLabel.tsx';

interface Props {
  conn: ClientConn;
  title?: React.ReactNode;
  icon?: React.ReactNode;
  id: string;
  path: string;
  onSave?: () => void;
  onOpenFlow?: (path: string, onSave?: () => void) => string;
}

export interface StageTabData extends TabData {
  stage: {path: string; canCloseWithoutSaving: () => boolean; closingInBulk?: boolean};
}

export function createStageTab(props: Props, content: React.ReactElement): StageTabData {
  const {id, path, conn, onSave} = props;
  return {
    id,
    group: 'main',
    closable: !onSave,
    stage: {
      path,
      canCloseWithoutSaving() {
        if (!onSave) return true;
        const change = conn.getBaseConn().subscribes.get(`${path}.@has-change`);
        return Boolean(change?._hasUpdate && !change._disconnectd && !change._cache.value);
      },
    },
    title: <BlockStageTabButton {...props} />,
    content,
  };
}

interface State {
  hasChange: boolean;
}

function tabTitlePath(path: string, defaultLibrary: string): string | undefined {
  if (!path || (path.startsWith('+') && !path.includes('.'))) return undefined;
  const {library, kind, name} = flowRefFromPath(path);
  if (library !== defaultLibrary) return library === '#root' ? `#root / ${path}` : path;
  if (name.includes('.')) return kind === 'module' ? `:${name}` : name;
}

const StageTabTitle = React.memo(function StageTabTitle({path, title, icon}: Pick<Props, 'path' | 'title' | 'icon'>) {
  const library = useContext(TicloDefaultLibraryContext);
  const name = getDisplayName(path.slice(path.lastIndexOf('.') + 1), null);
  return (
    <span className="ticl-e-stage-panel-tab-title" title={tabTitlePath(path, library)}>
      {icon}
      {title ?? (name.startsWith('#') ? <LocalizedNodeName name={name} /> : name)}
    </span>
  );
});

export class BlockStageTabButton extends LazyUpdateComponent<Props, State> {
  static contextType = DockContextType;
  declare context: DockContext;

  state: State = {hasChange: false};
  hasChangeListener = new ValueSubscriber({
    onUpdate: (response: ValueUpdate) => {
      this.safeSetState({hasChange: Boolean(response.cache.value)});
    },
  });

  private targetListener = new ValueSubscriber({
    onUpdate: ({cache, change}) => {
      if (!Object.hasOwn(change ?? cache, 'value')) return;
      const {value} = cache;
      if (
        !(value instanceof Block || (value instanceof NoSerialize && value.type === 'Block') || value === TRUNCATED)
      ) {
        this.closeTab();
      }
    },
    onError: (error) => {
      if (error === 'invalid path') this.closeTab();
    },
  });

  componentDidMount() {
    super.componentDidMount();
    this.subscribe();
  }

  componentDidUpdate({conn, path, onSave}: Props) {
    if (conn !== this.props.conn || path !== this.props.path || onSave !== this.props.onSave) this.subscribe();
  }

  private subscribe() {
    const {conn, path, onSave} = this.props;
    this.hasChangeListener.subscribe(onSave ? conn : null, `${path}.@has-change`);
    if (this.context) this.targetListener.subscribe(conn, path);
  }

  componentWillUnmount(): void {
    this.targetListener.unsubscribe();
    this.hasChangeListener.unsubscribe();
    super.componentWillUnmount();
  }

  private closeTab = () => {
    if (!this._mounted) return;
    const tab = this.context?.find(this.props.id) as TabData | undefined;
    if (tab) this.context.dockMove(tab, null, 'remove');
  };

  private closeTabs(toRight: boolean) {
    const current = this.context?.find(this.props.id) as TabData;
    if (!current?.parent) return;
    const {tabs} = current.parent;
    for (const tab of (toRight ? tabs.slice(tabs.indexOf(current) + 1) : tabs) as StageTabData[]) {
      if (tab === current || !tab.stage?.canCloseWithoutSaving()) continue;
      tab.stage.closingInBulk = true;
      this.context.dockMove(tab, null, 'remove');
    }
  }

  onClose = (e: React.MouseEvent) => {
    e.stopPropagation();
    this.closeTab();
  };
  onSave = (e: React.MouseEvent) => {
    e.stopPropagation();
    const {onSave} = this.props;
    if (this.props.conn.getEditPolicyView().can({cmd: 'applyFlowChange', path: this.props.path}) === false) return;
    onSave?.();
  };

  renderImpl() {
    const {path, title, icon, onSave, onOpenFlow} = this.props;
    const {hasChange} = this.state;
    let closeButtun: React.ReactElement;
    if (onSave && hasChange) {
      closeButtun = (
        <div className="ticl-e-stage-panel-save">
          <EditPolicyContext.Consumer>
            {(policy) => (
              <Button
                className="ticl-e-icon-btn"
                shape="circle"
                icon={<SaveOutlined />}
                onClick={this.onSave}
                disabled={!policy.can({cmd: 'applyFlowChange', path: this.props.path})}
              />
            )}
          </EditPolicyContext.Consumer>
          <Button className="ticl-e-icon-btn" shape="circle" icon={<CloseOutlined />} onClick={this.onClose} />
        </div>
      );
    } else {
      closeButtun = (
        <div className="dock-tab-close-btn" onClick={this.onClose}>
          <span className="dock-icon dock-icon-close" />
        </div>
      );
    }
    return (
      <TicloCurrentFlowContext.Consumer>
        {(currentFlow) => (
          <Dropdown
            trigger={['contextMenu']}
            menu={{
              items: [
                onOpenFlow && {
                  key: 'open-flow',
                  label: t('Open Flow'),
                  onClick: () => currentFlow.activateStage(onOpenFlow(path, onSave)),
                },
                {key: 'close-others', label: t('Close Other Tabs'), onClick: () => this.closeTabs(false)},
                {key: 'close-right', label: t('Close Tabs to the Right'), onClick: () => this.closeTabs(true)},
              ],
              onClick: ({domEvent}) => domEvent.stopPropagation(),
            }}
          >
            <span
              className={`ticl-e-stage-panel-tab${currentFlow.activeStage?.id === this.props.id ? ' ticl-e-stage-panel-tab-focused' : ''}`}
              onClick={() => currentFlow.activateStage(this.props.id)}
            >
              <StageTabTitle path={path} title={title} icon={icon} />
              {onSave && closeButtun}
            </span>
          </Dropdown>
        )}
      </TicloCurrentFlowContext.Consumer>
    );
  }
}
