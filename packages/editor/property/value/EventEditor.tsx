import React from 'react';
import {Button} from 'antd';
import {CaretRightOutlined, PlayCircleOutlined} from '@ant-design/icons';

import {ValueEditorProps} from './ValueEditorBase.ts';
import {renderValue} from '../../component/renderValue.tsx';

export class EventEditor extends React.PureComponent<ValueEditorProps, any> {
  onClick = () => {
    const {conn, keys, name} = this.props;
    for (const key of keys) {
      if (name && name !== '#call') {
        conn.updateValue(`${key}.${name}`, {}, true);
      } else {
        conn.callFunction(key);
      }
    }
  };

  render() {
    const {desc, value, locked, onChange} = this.props;
    const icon = onChange ? <CaretRightOutlined /> : <PlayCircleOutlined />;
    return (
      <Button
        size="small"
        icon={icon}
        shape={value != null ? 'round' : undefined}
        disabled={onChange == null}
        onClick={this.onClick}
      >
        {renderValue(value)}
      </Button>
    );
  }
}
