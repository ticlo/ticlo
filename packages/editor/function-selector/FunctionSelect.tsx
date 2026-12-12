import React from 'react';
import {Button, Input, Modal, Radio, Tooltip, message} from 'antd';
import {
  AppstoreOutlined,
  BookOutlined,
  BorderlessTableOutlined,
  CloseCircleOutlined,
  FilterOutlined,
  HistoryOutlined,
  PlusOutlined,
} from '@ant-design/icons';

import {FunctionTree} from './FunctionTree.tsx';
import {ClientConn, FunctionDesc, encodeTicloName, translateEditor} from '@ticlo/core/editor.ts';
import {OnFunctionClick} from './FunctionView.tsx';
import {RadioChangeEvent} from 'antd';
import {FunctionList} from './FunctionList.tsx';
import {TicloI18NConsumer, TicloLayoutContext, TicloLayoutContextType} from '../component/LayoutContext.ts';
import {t} from '../component/LocalizedLabel.tsx';
import {requestCallbacks} from '../util/RequestCallbacks.ts';

interface Props {
  conn: ClientConn;
  showPreset?: boolean;
  onFunctionClick?: OnFunctionClick;
  onClick?: React.MouseEventHandler;
  filter?: (desc: FunctionDesc) => boolean;
  tags?: readonly string[];
  useFlow?: boolean;
  currentValue?: unknown;
  funcModule?: string;
}

interface State {
  tab: string;
  search: string;
  modelVisible: boolean;
  newFunctionName: string;
  addFunctionPrefix: string;
}

export class FunctionSelect extends React.PureComponent<Props, State> {
  static contextType = TicloLayoutContextType;
  declare context: TicloLayoutContext;

  state = {tab: 'tree', search: '', modelVisible: false, newFunctionName: '', addFunctionPrefix: ':'};

  onFilterChange = (e: React.SyntheticEvent) => {
    this.setState({search: (e.target as HTMLInputElement).value});
  };
  onFilterClear = () => {
    this.setState({search: ''});
  };

  onToggleChange = (value: RadioChangeEvent) => {
    this.setState({tab: value.target.value as string});
  };

  onFunctionNameChange = (e: React.SyntheticEvent) => {
    this.setState({newFunctionName: (e.target as HTMLInputElement).value});
  };
  onAddFunction = (prefix: string) => {
    this.setState({modelVisible: true, addFunctionPrefix: prefix});
  };
  onAddInFlowFunction = () => {
    this.onAddFunction(':');
  };
  onAddFunctionOk = () => {
    // TODO validate function name;
    const {newFunctionName, addFunctionPrefix} = this.state;
    if (newFunctionName) {
      const {conn, funcModule, onFunctionClick} = this.props;
      const isGlobal = addFunctionPrefix.startsWith('+');
      const funcId = `${addFunctionPrefix}${newFunctionName}`;
      const editPath = `#temp.#edit-${encodeTicloName(funcId)}`;
      const open = () =>
        (this.context.editWorker ?? this.context.editFlow)?.(editPath, () => {
          conn.applyFlowChange(editPath, undefined, requestCallbacks);
        });
      void Promise.resolve(
        conn.editWorker(
          editPath,
          undefined,
          funcId,
          {'#inputs': {'#is': ''}, '#outputs': {'#is': ''}},
          isGlobal ? undefined : funcModule
        )
      ).then(open, requestCallbacks.onError);

      this.setState({modelVisible: false, newFunctionName: ''});
      onFunctionClick?.(newFunctionName, {name: newFunctionName, id: funcId, src: 'worker'}, null);
    } else {
      message.error('Invalid function name.');
    }
  };
  onAddFunctionCancel = () => {
    this.setState({modelVisible: false});
  };
  onInlineClick = () => {
    const {currentValue, onFunctionClick} = this.props;
    if (!currentValue || currentValue.constructor !== Object) {
      this.props.onFunctionClick('', {name: 'inline', id: '{}'}, null);
    }
  };
  render() {
    const {conn, showPreset, onFunctionClick, onClick, filter, tags, useFlow, currentValue, funcModule} = this.props;
    const {tab, search, modelVisible, newFunctionName, addFunctionPrefix} = this.state;

    if (!conn) {
      return <div />;
    }
    const showAddFunction = Boolean((this.context?.editWorker ?? this.context?.editFlow) && tab === 'inFlow');
    return (
      <div className="ticl-e-func-select" onClick={onClick}>
        <div className="ticl-e-top-menu-box ticl-e-hbox">
          <Radio.Group defaultValue="tree" size="small" onChange={this.onToggleChange}>
            <Tooltip title={t('In-Flow')}>
              <Radio.Button value="inFlow">
                <BookOutlined />
              </Radio.Button>
            </Tooltip>
            <Tooltip title={t('Global')}>
              <Radio.Button value="tree">
                <AppstoreOutlined />
              </Radio.Button>
            </Tooltip>
            <Tooltip title={t('Recent')}>
              <Radio.Button value="recent">
                <HistoryOutlined />
              </Radio.Button>
            </Tooltip>
          </Radio.Group>
          <TicloI18NConsumer>
            {() => (
              <Input
                size="small"
                value={search}
                placeholder={translateEditor('Search')}
                style={{display: tab === 'tree' || tab === 'inFlow' ? '' : 'none'}}
                onChange={this.onFilterChange}
                suffix={
                  search ? (
                    <CloseCircleOutlined
                      title={'clear'}
                      style={{color: 'var(--ant-color-text-tertiary, rgba(0,0,0,.45))'}}
                      onClick={this.onFilterClear}
                    />
                  ) : (
                    <FilterOutlined style={{color: 'var(--ant-color-text-tertiary, rgba(0,0,0,.45))'}} />
                  )
                }
              />
            )}
          </TicloI18NConsumer>
          <Modal
            title={t('Function Name?')}
            open={this.state.modelVisible}
            onOk={this.onAddFunctionOk}
            onCancel={this.onAddFunctionCancel}
          >
            <Input
              size="small"
              addonBefore={addFunctionPrefix}
              value={newFunctionName}
              onChange={this.onFunctionNameChange}
            />
          </Modal>
        </div>
        {useFlow && (
          <Button
            type={typeof currentValue === 'object' ? 'primary' : 'default'}
            icon={<BorderlessTableOutlined />}
            size="small"
            onClick={this.onInlineClick}
          >
            {t('Inline')}
          </Button>
        )}
        <div className="ticl-e-func-tree-wrap" style={{display: tab === 'inFlow' ? '' : 'none'}}>
          {showAddFunction ? (
            <Tooltip title={t('Add Function')}>
              <Button
                className="ticl-e-func-tree-add-btn"
                shape="circle"
                onClick={this.onAddInFlowFunction}
                icon={<PlusOutlined />}
              />
            </Tooltip>
          ) : null}
          <FunctionTree
            conn={conn}
            showPreset={showPreset}
            search={search}
            filter={filter}
            tags={tags}
            onFunctionClick={onFunctionClick}
            onAddFunction={this.onAddFunction}
            funcModule={funcModule ?? ''}
          />
        </div>
        <FunctionTree
          conn={conn}
          showPreset={showPreset}
          search={search}
          filter={filter}
          tags={tags}
          onFunctionClick={onFunctionClick}
          onAddFunction={this.onAddFunction}
          style={{display: tab === 'tree' ? '' : 'none'}}
        />
        <FunctionList
          conn={conn}
          recent={true}
          funcModule={funcModule}
          tags={tags}
          style={{display: tab === 'recent' ? '' : 'none'}}
        />
      </div>
    );
  }
}
