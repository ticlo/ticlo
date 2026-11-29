import React from 'react';
import {Menu, Dropdown} from 'antd';
import {ValueEditorProps} from './ValueEditorBase.ts';
import {ValueType, isColorStr} from '@ticlo/core';
import {NumberEditor} from './NumberEditor.tsx';
import {StringEditor} from './StringEditor.tsx';
import {ToggleEditor} from './ToggleEditor.tsx';
import {ColorEditor} from './ColorEditor.tsx';
import {DateEditor} from './DateEditor.tsx';
import {DateRangeEditor} from './DateRangeEditor.tsx';
import {ReadonlyEditor} from './ReadonlyEditor.tsx';
import {ObjectEditor} from './ObjectEditor.tsx';
import {SelectEditor} from './SelectEditor.tsx';
import {TableEditor} from './TableEditor.tsx';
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

  static getTypeFromValue(value: any, options?: readonly (string | number)[]): ValueType {
    if (value == null) {
      return null;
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
    this.setState({currentType: param.key as ValueType});
  };

  getCurrentType(): ValueType {
    const {desc, value, onChange} = this.props;
    let {currentType} = this.state;
    const types = desc.types || defaultTypes;
    if (!onChange) {
      currentType = 'object';
    } else if (!currentType || !onChange) {
      if (types.includes('select')) {
        currentType = DynamicEditor.getTypeFromValue(value, desc.options);
      } else {
        currentType = DynamicEditor.getTypeFromValue(value);
      }

      if (!currentType || !types.includes(currentType)) {
        if (currentType === 'array' && types.includes('table')) {
          currentType = 'table';
        } else if (
          currentType === 'object' &&
          types.includes('table') &&
          value &&
          Array.isArray((value as {columns?: unknown}).columns) &&
          Array.isArray((value as {rows?: unknown}).rows)
        ) {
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
      editor = <EditorClass {...this.props} onChange={onChange ? this.onValueChange : undefined} />;
    }
    let typeIcon = (
      <div className="ticl-e-dynamic-type-icon" title={'Change Type'}>
        {dynamicTypeIcon[currentType]}
      </div>
    );
    if (onChange && types.length > 1) {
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
