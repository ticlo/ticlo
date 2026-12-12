import React from 'react';
import {Menu, Dropdown} from 'antd';
import {ValueEditorProps} from './ValueEditorBase.ts';
import {ValueType, arrayEqual, deepEqual, getBlockRefPath, isColorStr, isDataTruncated} from '@ticlo/core/editor.ts';
import {NumberEditor} from './NumberEditor.tsx';
import {StringEditor} from './StringEditor.tsx';
import {ToggleEditor} from './ToggleEditor.tsx';
import {ColorEditor} from './ColorEditor.tsx';
import {DateEditor} from './DateEditor.tsx';
import {DateRangeEditor} from './DateRangeEditor.tsx';
import {ReadonlyEditor} from './ReadonlyEditor.tsx';
import {ObjectEditor} from './ObjectEditor.tsx';
import {SelectEditor} from './SelectEditor.tsx';
import {BlockEditor} from './BlockEditor.tsx';
import {TableEditor, canEditTable, convertValueToTable, isTableValue} from './TableEditor.tsx';
import {DateTime} from 'luxon';

const defaultTypes: ValueType[] = ['string', 'number', 'toggle', 'color', 'date', 'date-range', 'object', 'array'];

export const dynamicEditorMap: {[key: string]: any} = {
  'number': NumberEditor,
  'string': StringEditor,
  'toggle': ToggleEditor,
  'color': ColorEditor,
  'select': SelectEditor,
  'date': DateEditor,
  'date-range': DateRangeEditor,
  'object': ObjectEditor,
  'array': ObjectEditor,
  'table': TableEditor,
  'block': BlockEditor,
};

const dynamicTypeIcon: {[key: string]: React.ReactElement} = {
  'string': <div className="tico-txt">' '</div>,
  'number': <div className="tico-txt">1</div>,
  'toggle': <div className="tico-txt">T</div>,
  'color': <div className="tico-txt">C</div>,
  'select': <div className="tico-txt">S</div>,
  'date': <div className="tico-txt">D</div>,
  'date-range': <div className="tico-txt">R</div>,
  'object': <div className="tico-txt tico-small-txt">{'{}'}</div>,
  'array': <div className="tico-txt tico-small-txt">[]</div>,
  'table': <div className="tico-txt">▦</div>,
  'block': <div className="tico-txt">▣</div>,
};

const dynamicTypeMenuItem: {[key: string]: {key: string; label: React.ReactElement}} = {};
for (const type in dynamicTypeIcon) {
  dynamicTypeMenuItem[type] = {
    key: type,
    label: (
      <div className="ticl-e-dynamic-type-menu-item">
        <div className="ticl-e-dynamic-type-icon">{dynamicTypeIcon[type]}</div>
        {type}
      </div>
    ),
  };
}

interface State {
  currentType?: ValueType;
}

export class DynamicEditor extends React.PureComponent<ValueEditorProps, State> {
  state: State = {};
  private _mounted = false;
  private tableConvertId = 0;

  componentDidMount() {
    this._mounted = true;
  }

  componentDidUpdate(prevProps: ValueEditorProps) {
    if (this.props.childBlock !== prevProps.childBlock && this.state.currentType !== undefined) {
      this.setState({currentType: undefined});
    }
  }

  componentWillUnmount() {
    this._mounted = false;
    ++this.tableConvertId;
  }

  static getTypeFromValue(value: any, options?: readonly (string | number)[]): ValueType {
    if (value == null) {
      return null;
    }
    if (getBlockRefPath(value) !== undefined) {
      return 'block';
    }
    switch (typeof value) {
      case 'number': {
        return 'number';
      }
      case 'object': {
        if (DateTime.isDateTime(value)) {
          return 'date';
        }
        if (Array.isArray(value)) {
          if (value.length === 2 && DateTime.isDateTime(value[0] && DateTime.isDateTime(value[1]))) {
            return 'date-range';
          }
          return 'array';
        }
        return 'object';
      }
      case 'string': {
        if (isColorStr(value)) {
          return 'color';
        }
        if (options?.includes(value)) {
          return 'select';
        }
        return 'string';
      }
      case 'boolean': {
        return 'toggle';
      }
    }
    return null;
  }

  onValueChange = (value: any) => {
    const {onChange, name} = this.props;
    const {currentType} = this.state;
    // automatically set the currentType when there is a value change
    if (!currentType) {
      this.setState({currentType: this.getCurrentType()});
    }
    onChange(value, name);
  };

  onMenuClick = (param: {key: React.Key}) => {
    const nextType = param.key as ValueType;
    const convertId = ++this.tableConvertId;
    this.setState({currentType: nextType});
    if (nextType === 'table' && canEditTable(this.props)) {
      const {value, desc, onChange, name, conn, keys} = this.props;
      if (!isDataTruncated(value)) {
        const converted = convertValueToTable(value, desc);
        if (converted) onChange(converted.value, name);
      } else if (conn && keys?.length) {
        void conn
          .getValue(`${keys[0]}.${name}`)
          .then(({value: fullValue}) => {
            if (
              !this._mounted ||
              convertId !== this.tableConvertId ||
              this.state.currentType !== 'table' ||
              !canEditTable(this.props) ||
              this.props.conn !== conn ||
              this.props.name !== name ||
              !arrayEqual(this.props.keys, keys) ||
              !deepEqual(this.props.desc, desc)
            ) {
              return;
            }
            const converted = convertValueToTable(fullValue, desc);
            if (converted) this.props.onChange?.(converted.value, name);
          })
          .catch(() => {});
      }
    }
  };

  getCurrentType(): ValueType {
    const {desc, value, onChange} = this.props;
    let {currentType} = this.state;
    const types = desc.types || defaultTypes;
    if (!onChange) {
      if (types.includes('table')) {
        return currentType ?? (isTableValue(value, desc) ? 'table' : 'object');
      }
      currentType = 'object';
    } else if (!currentType) {
      currentType = DynamicEditor.getTypeFromValue(value, types.includes('select') ? desc.options : undefined);

      if (types.includes('table') && isTableValue(value, desc)) {
        currentType = 'table';
      } else if (!currentType || !types.includes(currentType)) {
        if (currentType === 'array' && types.includes('table')) {
          currentType = 'table';
        } else {
          // when not readonly, must use one of the allowed types
          currentType = types[0];
        }
      }
    }

    return currentType;
  }

  render() {
    const {desc, onChange} = this.props;
    const types = desc.types || defaultTypes;
    const currentType = this.getCurrentType();

    const EditorClass = dynamicEditorMap[currentType];
    let editor: React.ReactNode;
    if (EditorClass) {
      const editorProps =
        currentType !== 'block' && getBlockRefPath(this.props.value) !== undefined
          ? {...this.props, value: undefined}
          : this.props;
      editor = <EditorClass {...editorProps} onChange={onChange ? this.onValueChange : undefined} />;
    }
    let typeIcon = (
      <div className="ticl-e-dynamic-type-icon" title={'Change Type'}>
        {dynamicTypeIcon[currentType]}
      </div>
    );
    if ((onChange || types.includes('table')) && types.length > 1) {
      const menu = {items: types.map((type) => dynamicTypeMenuItem[type]), onClick: this.onMenuClick};
      typeIcon = (
        <Dropdown menu={menu} trigger={['click']}>
          {typeIcon}
        </Dropdown>
      );
    }

    return (
      <div className="ticl-e-dynamic-editor">
        {editor}
        {typeIcon}
      </div>
    );
  }
}
