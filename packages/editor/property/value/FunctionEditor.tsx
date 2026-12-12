import React from 'react';
import {Input} from 'antd';
import {DownOutlined} from '@ant-design/icons';
import {DataMap, FunctionDesc} from '@ticlo/core';
import {ValueEditorProps} from './ValueEditorBase.ts';
import {TIcon} from '../../icon/Icon.tsx';
import {DragDropDiv, DragState} from 'rc-dock';
import {StringEditorBase} from './StringEditorBase.ts';
import {FunctionSelect} from '../../function-selector/FunctionSelect.tsx';
import {addRecentFunction} from '../../function-selector/FunctionList.tsx';
import {Popup} from '../../component/ClickPopup.tsx';
import {getFuncStyleFromDesc} from '../../util/BlockColors.ts';
import {getDescModule} from '../../util/FunctionModule.ts';

interface State {
  opened: boolean;
}

export type FunctionEditorProps = ValueEditorProps & {
  tags?: readonly string[];
  onDropBlockData?: (data: DataMap, desc: FunctionDesc) => void;
};

export class FunctionEditor extends StringEditorBase<FunctionEditorProps, State> {
  state: State = {opened: false};

  commitChange(value: string) {
    super.commitChange(value);
    if (typeof value === 'string' && this.props.conn.watchDesc(value, getDescModule(value, this.props.funcModule))) {
      addRecentFunction(value);
    }
  }

  openPopup = () => {
    if (!this.props.onChange || this.props.locked) return;
    this.setState({opened: true});
  };
  onPopupClose = (visible?: boolean) => {
    if (!visible) {
      this.setState({opened: false});
    }
  };

  onFunctionClick = (name: string, desc: FunctionDesc) => {
    this.commitChange(desc.id);
    this.setState({opened: false});
  };

  private matchesTags(funcId: string): FunctionDesc | null {
    const {conn, tags, funcModule} = this.props;
    const desc = conn.watchDesc(funcId, getDescModule(funcId, funcModule));
    if (tags?.length && !desc?.tags?.some((tag) => tags.includes(tag))) {
      return null;
    }
    return desc;
  }

  onDragOver = (e: DragState) => {
    if (!this.props.onChange || this.props.locked) return e.reject();
    const {conn, tags, onDropBlockData} = this.props;
    const blockData = DragState.getData('blockData', conn.getBaseConn());
    if (blockData && Object.hasOwn(blockData, '#is') && onDropBlockData) {
      if (this.matchesTags(blockData['#is'])) {
        e.accept('tico-txt-plus');
        return;
      }
      return e.reject();
    }
    const block = DragState.getData('block', conn.getBaseConn());

    if (block && Object.hasOwn(block, '#is') && (!tags?.length || this.matchesTags(block['#is']))) {
      e.accept('');
      return;
    }
    e.reject();
  };

  onDrop = (e: DragState) => {
    if (!this.props.onChange || this.props.locked) return;
    const {conn, tags, onDropBlockData} = this.props;
    const blockData = DragState.getData('blockData', conn.getBaseConn());
    if (blockData && Object.hasOwn(blockData, '#is') && onDropBlockData) {
      const desc = this.matchesTags(blockData['#is']);
      if (desc) {
        this._pendingValue = null;
        onDropBlockData(blockData, desc);
      }
      return;
    }
    const block = DragState.getData('block', conn.getBaseConn());

    if (block && Object.hasOwn(block, '#is') && (!tags?.length || this.matchesTags(block['#is']))) {
      this.commitChange(block['#is']);
    }
  };

  render() {
    let {value, locked, onChange, conn, funcModule, tags} = this.props;
    const {opened} = this.state;

    if (this._pendingValue != null) {
      value = this._pendingValue;
    } else if (locked || (typeof value === 'string' && value.startsWith('flow:'))) {
      onChange = null;
    }

    const funcDesc = conn.watchDesc(value, getDescModule(value, funcModule));
    const [colorStyle, iconName] = getFuncStyleFromDesc(funcDesc, conn);

    return (
      <DragDropDiv className="ticl-e-type-editor ticl-e-hbox" onDragOverT={this.onDragOver} onDropT={this.onDrop}>
        <TIcon icon={iconName} style={colorStyle} />
        <Popup
          popupVisible={opened && onChange != null}
          onPopupVisibleChange={this.onPopupClose}
          popup={
            <FunctionSelect conn={conn} tags={tags} onFunctionClick={this.onFunctionClick} funcModule={funcModule} />
          }
        >
          <Input
            value={value}
            disabled={onChange == null}
            size="small"
            onChange={this.onInputChange}
            onBlur={this.onBlur}
            onKeyDown={this.onKeyDown}
            suffix={
              <DownOutlined
                style={{color: 'var(--ant-color-text-tertiary, rgba(0,0,0,.45))'}}
                onClick={onChange ? this.openPopup : null}
              />
            }
          />
        </Popup>
      </DragDropDiv>
    );
  }
}
