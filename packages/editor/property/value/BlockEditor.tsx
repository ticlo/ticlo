import React from 'react';
import {type DataMap, type FunctionDesc, propMatchesBlockTags} from '@ticlo/core/editor.ts';
import type {ValueEditorProps} from './ValueEditorBase.ts';
import {FunctionEditor} from './FunctionEditor.tsx';
import {ReadonlyEditor} from './ReadonlyEditor.tsx';
import {getDescModule} from '../../util/FunctionModule.ts';

/** Editor for typed block slots (`PropDesc.blockTags`), delegating reference-only `block` props to `ReadonlyEditor`. */
export class BlockEditor extends React.PureComponent<ValueEditorProps> {
  onFuncChange = (nextVal: string, field: string) => {
    const {conn, desc, onChange, childBlock, addChildBlock, onChangeChildBlockFunc, funcModule} = this.props;
    if (!onChange) return;
    if (!nextVal) {
      onChange(undefined, field);
      return;
    }
    const targetDesc = conn?.watchDesc(nextVal, getDescModule(nextVal, funcModule));
    if (!propMatchesBlockTags(desc, targetDesc)) {
      return;
    }
    if (childBlock) {
      onChangeChildBlockFunc?.(nextVal);
    } else {
      addChildBlock?.(nextVal, targetDesc);
    }
  };

  onDropBlockData = (blockData: DataMap, draggedDesc: FunctionDesc) => {
    if (typeof blockData['#is'] === 'string') {
      this.props.addChildBlock?.(blockData['#is'], draggedDesc, blockData);
    }
  };

  render() {
    const {desc, childBlock, childBlockFuncId, locked, onChange} = this.props;
    if (!desc.blockTags?.length) {
      return <ReadonlyEditor {...this.props} />;
    }
    const editable = Boolean(onChange) && !locked;
    return (
      <FunctionEditor
        {...this.props}
        value={childBlock ? (childBlockFuncId ?? '') : ''}
        tags={desc.blockTags}
        onChange={editable ? this.onFuncChange : undefined}
        onDropBlockData={editable ? this.onDropBlockData : undefined}
      />
    );
  }
}
