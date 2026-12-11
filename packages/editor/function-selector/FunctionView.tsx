import React from 'react';
import {
  FunctionDesc,
  getDefaultFuncData,
  getFuncDefaultName,
  ClientConn,
  encodeTicloName,
  translateFunction,
  TicloI18nSettings,
} from '@ticlo/core/editor.ts';
import {TIcon} from '../icon/Icon.tsx';
import {DragDropDiv, DragState} from 'rc-dock';
import {getFuncStyleFromDesc} from '../util/BlockColors.ts';
import {Dropdown, Menu} from 'antd';
import {BuildOutlined, DeleteOutlined, EditOutlined} from '@ant-design/icons';

import {TicloLayoutContext, TicloLayoutContextType} from '../component/LayoutContext.ts';
import {LocalizedFunctionName, t} from '../component/LocalizedLabel.tsx';
import {MenuProps} from 'antd';
import {requestCallbacks} from '../util/RequestCallbacks.ts';

export type OnFunctionClick = (name: string, desc: FunctionDesc, data: any) => void;

interface Props {
  conn: ClientConn;
  desc: FunctionDesc;
  name?: any;
  data?: any;
  onClick?: OnFunctionClick;
  funcModule?: string;
}

export class FunctionView extends React.PureComponent<Props, any> {
  static contextType = TicloLayoutContextType;
  declare context: TicloLayoutContext;

  onDrag = (e: DragState) => {
    let {conn, data, desc} = this.props;

    if (!data) {
      data = getDefaultFuncData(desc);
    }

    let name = getFuncDefaultName(desc);
    if (TicloI18nSettings.useLocalizedBlockName) {
      name = translateFunction(desc.id, desc.name, desc.libraryId, undefined, name);
    }
    e.setData(
      {
        blockName: name,
        blockData: data,
        functionDesc: desc,
        isStaticBlock: e.event.altKey,
      },
      conn.getBaseConn()
    );
    e.startDrag(undefined, undefined, {opacity: 0.9});
  };

  onClick = (e: React.MouseEvent) => {
    let {onClick, desc, name, data} = this.props;
    if (onClick) {
      if (!name) {
        name = getFuncDefaultName(desc);
      }
      onClick(name, desc, data);
    }
  };
  onEditClicked = () => {
    const {conn, desc, funcModule} = this.props;
    const editPath = `#temp.#edit-${encodeTicloName(desc.id)}`;
    const open = () =>
      (this.context.editWorker ?? this.context.editFlow)?.(editPath, () => {
        conn.applyFlowChange(editPath, undefined, requestCallbacks);
      });
    void Promise.resolve(
      conn.editWorker(editPath, null, desc.id, undefined, desc.id.startsWith(':') ? funcModule : undefined)
    ).then(open, requestCallbacks.onError);
  };
  onDeleteClicked = () => {
    const {conn, desc, funcModule} = this.props;
    conn.deleteFunction(desc.id, desc.id.startsWith(':') ? funcModule : undefined, requestCallbacks);
  };

  getMenu = (): MenuProps => {
    return {
      selectable: false,
      items: [
        {
          key: 'edit',
          onClick: this.onEditClicked,
          label: (
            <>
              <BuildOutlined />
              {t('Edit')}
            </>
          ),
        },
        {
          key: 'rename',
          label: (
            <>
              <EditOutlined />
              {t('Rename')}
            </>
          ),
        },
        {
          key: 'delete',
          onClick: this.onDeleteClicked,
          label: (
            <>
              <DeleteOutlined />
              {t('Delete')}
            </>
          ),
        },
      ],
    };
  };

  render() {
    const {desc, conn} = this.props;
    const {libraryId, id} = desc;
    let prefix: string | null = null;
    if (!desc.useFullName) {
      const idParts = id.split(':');
      if (idParts.length > 1) {
        prefix = idParts.at(-2);
        if (!prefix && idParts.length > 2) {
          prefix = idParts.at(-3);
        }
      }
    }
    const [colorStyle, iconName] = getFuncStyleFromDesc(desc, conn);
    const typeView = (
      <DragDropDiv className="ticl-e-func-view" style={colorStyle} onClick={this.onClick} onDragStartT={this.onDrag}>
        <TIcon icon={iconName} />
        {prefix ? <span className="ticl-e-func-library">{prefix}</span> : null}
        <LocalizedFunctionName desc={desc} className="ticl-e-func-name" />
      </DragDropDiv>
    );

    if (
      (libraryId?.startsWith('+') || (id.startsWith(':') && this.props.funcModule != null)) &&
      desc.src === 'worker' &&
      (this.context?.editWorker ?? this.context?.editFlow)
    ) {
      return (
        <Dropdown menu={this.getMenu()} trigger={['contextMenu']}>
          {typeView}
        </Dropdown>
      );
    } else {
      return typeView;
    }
  }
}
