import React from 'react';
import {Button, Tooltip, Dropdown, Input, Checkbox} from 'antd';
import {DeleteOutlined, EditOutlined, LockFilled, LockOutlined} from '@ant-design/icons';

import {
  ClientConn,
  getOutputDesc,
  ValueState,
  ValueUpdate,
  FunctionDesc,
  PropDesc,
  arrayEqual,
  deepEqual,
  ValueSubscriber,
  DataMap,
  isBindable,
  getBindingBlockFuncData,
} from '@ticlo/core/editor.ts';
import {MultiSelectComponent, MultiSelectLoader} from './MultiSelectComponent.tsx';
import {DragDrop, DragState} from 'rc-dock';
import {ExpandIcon} from '../component/Tree.tsx';
import {PropertyList} from './PropertyList.tsx';
import {ServiceEditor} from './value/ServiceEditor.tsx';
import {ReadonlyEditor} from './value/ReadonlyEditor.tsx';
import {LocalizedPropertyName, t} from '../component/LocalizedLabel.tsx';
import {PropertyDropdown} from '../popup/PropertyDropdown.tsx';
import {typeEditorMap} from './value/index.ts';
import {propAcceptsBlock, propMatchesBlockTags, getBlockRefPath} from '@ticlo/core';
import {getDescModule} from '../util/FunctionModule.ts';
import {EditPolicyContext} from '../component/EditPolicyContext.tsx';
import {
  addChildBlock,
  addBindingBlock,
  canConvertBindingBlock,
  convertBindingBlock,
  hasBindingBlockTypes,
} from './BindingBlock.ts';
import {requestCallbacks} from '../util/RequestCallbacks.ts';

class PropertyLoader extends MultiSelectLoader<PropertyEditor> {
  name: string;
  bProperties: string[] = [];

  constructor(key: string, parent: PropertyEditor) {
    super(key, parent);
    this.name = parent.props.name;
  }

  init() {
    this.valueListener.subscribe(this.conn, `${this.path}.${this.name}`);
    this.displayListener.subscribe(this.conn, `${this.path}.@b-p`);
    const {propDesc, funcModule} = this.parent.props;
    if (hasBindingBlockTypes(propDesc) && typeof propDesc.create === 'string') {
      this.conn.watchDesc(propDesc.create, getDescModule(propDesc.create, funcModule), this.onCreateDesc);
    }
  }

  cache: ValueState;
  bindingBlock = false;
  bindingBlockFuncId: string;
  childBlock = false;
  childBlockFuncId: string;
  createDesc: FunctionDesc;
  onCreateDesc = (desc: FunctionDesc) => {
    this.createDesc = desc;
    this.parent.forceUpdate();
  };
  bindingBlockListener = new ValueSubscriber({
    onUpdate: (response: ValueUpdate) => {
      this.bindingBlockFuncId = response.cache.value;
      this.parent.forceUpdate();
    },
  });
  childBlockListener = new ValueSubscriber({
    onUpdate: (response: ValueUpdate) => {
      if (this.childBlockFuncId !== response.cache.value) {
        this.childBlockFuncId = response.cache.value;
        this.parent.forceUpdate();
      }
    },
  });
  valueListener = new ValueSubscriber({
    onUpdate: (response: ValueUpdate) => {
      let changed = this.cache == null;
      this.cache = response.cache;
      if (Object.hasOwn(response.change, 'hasListener')) changed = true;
      if (Object.hasOwn(response.change, 'value') || Object.hasOwn(response.change, 'bindingPath')) {
        this.bindingBlock = response.cache.bindingPath === `~${this.name}.#output`;
        this.childBlock =
          !response.cache.bindingPath && getBlockRefPath(response.cache.value) === `${this.path}.${this.name}`;
        const {propDesc} = this.parent.props;
        if (this.bindingBlock && hasBindingBlockTypes(propDesc)) {
          this.bindingBlockListener.subscribe(this.conn, `${this.path}.~${this.name}.#is`);
        } else {
          this.bindingBlockListener.unsubscribe();
          this.bindingBlockFuncId = undefined;
        }
        if (this.childBlock) {
          this.childBlockListener.subscribe(this.conn, `${this.path}.${this.name}.#is`, true);
        } else {
          this.childBlockListener.unsubscribe();
          this.childBlockFuncId = undefined;
        }
        changed = true;
      }
      if (changed) {
        this.parent.forceUpdate();
      }
    },
  });
  displayListener = new ValueSubscriber({
    onUpdate: (response: ValueUpdate) => {
      let value = response.cache.value;
      if (!Array.isArray(value)) {
        value = [];
      }
      if (!deepEqual(value, this.bProperties)) {
        this.bProperties = value;
        if (this.cache) {
          // update only when cache is ready
          // this avoid an unnecessary render that cause all editor to blink
          this.parent.forceUpdate();
        }
      }
    },
  });

  destroy() {
    this.valueListener.unsubscribe();
    this.displayListener.unsubscribe();
    this.bindingBlockListener.unsubscribe();
    this.childBlockListener.unsubscribe();
    this.conn.unwatchDesc(this.onCreateDesc);
  }
}

export interface PropertyReorder {
  getDragData(props: PropertyEditorProps): DataMap;
  onDragOver(props: PropertyEditorProps, e: DragState): string;
  onDragDrop(props: PropertyEditorProps, e: DragState): void;
}

export interface PropertyEditorProps {
  conn: ClientConn;
  paths: string[];
  name: string; // name is usually same as propDesc.name, but when it's in group, it will have a number after
  funcDesc: FunctionDesc;
  propDesc: PropDesc;
  isCustom?: boolean;
  isTemp?: boolean;
  group?: string;
  baseName?: string; // the name used in propDesc.name
  reorder?: PropertyReorder;
  funcModule?: string;
}

interface State {
  unlocked: boolean;
  showNestedBlock: boolean;
  showMenu: boolean;
  converting?: boolean;
}

interface PropertyState {
  count: number;
  value?: any;
  valueSame: boolean;
  isTemp: boolean;
  bindingPath?: string;
  bindingSame: boolean;
  bindingBlock: boolean;
  childBlock: boolean;
  childBlockFuncId?: string;
  display: boolean;
  displaySame: boolean;
}

const notReadyState = {
  count: 0,
  valueSame: false,
  isTemp: false,
  bindingSame: false,
  bindingBlock: false,
  childBlock: false,
  display: false,
  displaySame: false,
};

export class PropertyEditor extends MultiSelectComponent<PropertyEditorProps, State, PropertyLoader> {
  static contextType = EditPolicyContext;
  declare context: React.ContextType<typeof EditPolicyContext>;

  canWrite(value?: any, hasValue = false) {
    const {paths, name, propDesc} = this.props;
    return (
      !propDesc.readonly &&
      paths.every((path) =>
        this.context.can(
          name.endsWith('[]')
            ? {cmd: 'setLen', path, group: name.slice(0, -2), length: value}
            : {cmd: 'set', path: `${path}.${name}`, ...(hasValue ? {value} : {})}
        )
      )
    );
  }

  canBind() {
    return (
      !this.props.propDesc.readonly &&
      this.props.paths.every((path) => this.context.canBindField(`${path}.${this.props.name}`))
    );
  }

  constructor(props: Readonly<PropertyEditorProps>) {
    super(props);
    this.state = {unlocked: false, showNestedBlock: false, showMenu: false};
    this.updateLoaders(props.paths);
  }

  createLoader(path: string) {
    return new PropertyLoader(path, this);
  }

  // map parent paths to nested block paths
  // this needs to be cached to optimize children rendering
  nestedBlockPaths: string[];
  cachedIsChildBlock = false;

  buildNestedBlockPaths(props: PropertyEditorProps, isChildBlock = false) {
    const {name, paths} = props;
    this.cachedPaths = paths;
    this.cachedIsChildBlock = isChildBlock;
    this.nestedBlockPaths = paths.map((s: string) => (isChildBlock ? `${s}.${name}` : `${s}.~${name}`));
  }

  unlock = (e: any) => {
    this.safeSetState({unlocked: !this.state.unlocked});
  };
  expandNestedBlock = (e: any) => {
    this.safeSetState({showNestedBlock: !this.state.showNestedBlock});
  };

  onChange = (value: any) => {
    const {conn, paths, name, propDesc} = this.props;
    if (!this.canWrite(value, true)) return;
    if (value === propDesc.default) {
      switch (typeof value) {
        case 'number':
          // number value should only convert default 0 to undefined, to prevent confusing binding result
          if (value === 0) {
            value = undefined;
          }
          break;
        case 'boolean':
          // boolean value should only convert default false to undefined, to prevent confusing binding result
          if (value === false) {
            value = undefined;
          }
          break;
        default:
          value = undefined;
      }
    }
    for (const path of paths) {
      conn.setValue(`${path}.${name}`, value);
    }
  };

  onDragStart = (e: DragState) => {
    const {conn, paths, name, reorder} = this.props;

    if (e.dragType === 'right') {
      const data = reorder?.getDragData(this.props);
      if (data) {
        e.setData(data, conn.getBaseConn());
        e.startDrag(undefined, undefined, {opacity: 0.9});
      } else {
        return;
      }
    } else {
      const fields = paths.map((s) => `${s}.${name}`);
      e.setData({fields}, conn.getBaseConn());
      e.startDrag(undefined, undefined, {opacity: 0.9});
    }
  };
  onDragOver = (e: DragState) => {
    const {conn, paths, name, propDesc, reorder} = this.props;
    if (e.dragType === 'right') {
      // check reorder drag with right click
      const accepted = reorder?.onDragOver(this.props, e);
      if (accepted) {
        e.accept(accepted);
        return;
      }
    } else {
      // check drag from property
      const dragFields: string[] = DragState.getData('fields', conn.getBaseConn());
      if (Array.isArray(dragFields)) {
        if (!this.canBind()) return e.reject();
        if (!propDesc.readonly && (dragFields.length === 1 || dragFields.length === paths.length)) {
          if (dragFields.length === paths.length) {
            let bindable = false;
            for (let i = 0; i < paths.length; ++i) {
              if (isBindable(`${paths[i]}.${name}`, dragFields[i])) {
                bindable = true;
                break;
              }
            }
            if (!bindable) {
              e.reject();
              return;
            }
          }
          e.accept('tico-svg-link');
          return;
        }
      }
      if (propAcceptsBlock(propDesc)) {
        // bind from a block
        const moveBlock = DragState.getData('moveBlock', conn.getBaseConn());
        if (moveBlock && this.canBind()) {
          e.accept('tico-svg-link');
          return;
        }
      }
      // check drag from type
      const blockData = DragState.getData('blockData', conn.getBaseConn());
      if (blockData && blockData['#is']) {
        const desc = conn.watchDesc(blockData['#is'], getDescModule(blockData['#is'], this.props.funcModule));
        if (propMatchesBlockTags(propDesc, desc)) {
          if (!paths.every((path) => this.context.canCreateBlock(`${path}.${name}`, blockData['#is']))) {
            return e.reject();
          }
          e.accept('tico-txt-plus');
          return;
        }
        if (!paths.every((path) => this.context.canCreateBlock(`${path}.~${name}`, blockData['#is'])))
          return e.reject();
        const outProp = getOutputDesc(desc);
        if (outProp) {
          e.accept('tico-txt-plus');
          return;
        }
      }
    }
    e.reject();
  };
  onDrop = (e: DragState) => {
    const {conn, propDesc, paths, name, reorder} = this.props;
    if (e.dragType === 'right') {
      reorder?.onDragDrop(this.props, e);
    } else {
      // check drag from property
      const dragFields: string[] = DragState.getData('fields', conn.getBaseConn());
      if (Array.isArray(dragFields)) {
        if (dragFields.length === 1) {
          for (const path of paths) {
            const field = `${path}.${name}`;
            if (dragFields[0] !== field) {
              conn.setBinding(field, dragFields[0], true);
            }
          }
        } else if (dragFields.length === paths.length) {
          for (let i = 0; i < paths.length; ++i) {
            const field = `${paths[i]}.${name}`;
            if (dragFields[i] !== field) {
              conn.setBinding(field, dragFields[i], true);
            }
          }
        }
        return;
      }
      if (propAcceptsBlock(propDesc)) {
        // bind from a block
        const moveBlock = DragState.getData('moveBlock', conn.getBaseConn());
        if (moveBlock) {
          for (const path of paths) {
            conn.setBinding(`${path}.${name}`, moveBlock, true);
          }
          // return 'field' to indicate the value is dropped on a property, this reset the moving block to original position
          return 'field';
        }
      }
      // check drag from type
      const blockData = DragState.getData('blockData', conn.getBaseConn());
      if (blockData && blockData['#is']) {
        const desc = conn.watchDesc(blockData['#is'], getDescModule(blockData['#is'], this.props.funcModule));
        if (propMatchesBlockTags(propDesc, desc)) {
          this.onAddChildBlock(blockData['#is'], desc, blockData);
          return;
        }
        this.onAddBindingBlock(blockData['#is'], null, getBindingBlockFuncData(blockData));
        return;
      }
    }
  };

  mergePropertyState(): PropertyState {
    const it = this.loaders[Symbol.iterator]();
    const [firstKey, firstLoader] = it.next().value;
    const firstCache = firstLoader.cache;
    if (!firstCache) {
      return notReadyState;
    }

    const {name} = this.props;

    const count = this.loaders.size;
    const value = firstCache.value;
    let valueSame = true;
    let isTemp = firstCache.temp;
    let bindingPath = firstCache.bindingPath;
    let bindingSame = true;
    let bindingBlock = firstLoader.bindingBlock;
    let childBlock = firstLoader.childBlock;
    const childBlockFuncId = firstLoader.childBlockFuncId;
    let childBlockFuncSame = true;
    let display = firstLoader.bProperties.includes(name);
    let displaySame = true;

    for (const [key, loader] of it) {
      const cache = loader.cache;
      if (!cache) {
        return notReadyState;
      }
      if (!Object.is(value, cache.value)) {
        valueSame = false;
      }
      if (cache.temp) {
        isTemp = true;
      }
      if (bindingPath !== cache.bindingPath) {
        bindingSame = false;
        if (!bindingPath && cache.bindingPath) {
          bindingPath = cache.bindingPath;
        }
      }

      if (!loader.bindingBlock) {
        bindingBlock = false;
      }
      if (!loader.childBlock) {
        childBlock = false;
      } else if (childBlockFuncId !== loader.childBlockFuncId) {
        childBlockFuncSame = false;
      }
      const thisDisplay = loader.bProperties.includes(name) !== display;
      if (thisDisplay !== display) {
        displaySame = false;
        if (thisDisplay) {
          display = true;
        }
      }
    }
    if (childBlock) {
      valueSame = childBlockFuncSame;
    }
    return {
      count,
      value,
      valueSame,
      isTemp,
      bindingPath,
      bindingSame,
      bindingBlock,
      childBlock,
      childBlockFuncId,
      display,
      displaySame,
    };
  }

  onBindChange = (str: string) => {
    if (!this.canBind()) return;
    const {conn, paths, name} = this.props;
    if (str === '') {
      str = undefined;
    }
    for (const key of paths) {
      conn.setBinding(`${key}.${name}`, str);
    }
  };

  onAddBindingBlock = async (id: string, desc?: FunctionDesc, data?: DataMap) => {
    const props = this.props;
    try {
      if ((await addBindingBlock(props, this.context, id, desc, data)) && this.props === props) {
        this.safeSetState({showNestedBlock: true});
      }
    } catch (error) {
      requestCallbacks.onError(String(error));
    }
  };

  onAddChildBlock = async (id: string, desc?: FunctionDesc, data?: DataMap) => {
    const props = this.props;
    try {
      if ((await addChildBlock(props, this.context, id, desc, data)) && this.props === props) {
        this.safeSetState({showNestedBlock: true});
      }
    } catch (error) {
      requestCallbacks.onError(String(error));
    }
  };

  onChangeChildBlockFunc = (funcId: string) => {
    const {conn, paths, name} = this.props;
    if (!paths.every((path) => this.context.can({cmd: 'set', path: `${path}.${name}.#is`, value: funcId}))) return;
    for (const path of paths) {
      conn.setValue(`${path}.${name}.#is`, funcId);
    }
  };

  canConvertObject(loader: PropertyLoader, toBindingBlock: boolean) {
    const {name, propDesc} = this.props;
    if (!loader?.cache || (toBindingBlock && !loader.createDesc)) return false;
    const {value, bindingPath} = loader.cache;
    return canConvertBindingBlock(
      this.context,
      loader.path,
      name,
      propDesc,
      value,
      bindingPath,
      toBindingBlock ? loader.createDesc : undefined,
      loader.bindingBlockFuncId
    );
  }

  convertObject = async (toBindingBlock: boolean) => {
    if (
      this.state.converting ||
      ![...this.loaders.values()].every((loader) => this.canConvertObject(loader, toBindingBlock))
    )
      return;
    const {conn, paths, name, propDesc, funcModule} = this.props;
    this.safeSetState({converting: true, showNestedBlock: false});
    try {
      for (const path of paths) {
        const loader = this.loaders.get(path);
        const converted = await convertBindingBlock(
          conn,
          this.context,
          path,
          name,
          propDesc,
          funcModule,
          () =>
            this._mounted &&
            this.props.conn === conn &&
            this.props.name === name &&
            this.props.propDesc === propDesc &&
            arrayEqual(this.props.paths, paths) &&
            this.canConvertObject(this.loaders.get(path), toBindingBlock),
          toBindingBlock ? loader.createDesc : undefined
        );
        if (!converted) return;
      }
      if (toBindingBlock) this.safeSetState({showNestedBlock: true});
    } catch (error) {
      requestCallbacks.onError(String(error));
    } finally {
      this.safeSetState({converting: false});
    }
  };

  onConvertToBindingBlock = () => this.convertObject(true);
  onConvertToObject = () => this.convertObject(false);

  cachedPaths: string[] = [];
  renderImpl() {
    const {conn, paths, funcDesc, name, reorder, group, isCustom, baseName, funcModule} = this.props;
    const {propDesc} = this.props;
    const readonly = !this.canWrite();
    const {unlocked, showNestedBlock, showMenu} = this.state;

    const propertyName = isCustom ? <span>{name}</span> : <LocalizedPropertyName desc={funcDesc} name={name} />;

    const onChange = readonly ? null : this.onChange;

    const isIndexed = group != null && !name.endsWith('[]');

    const propertyState = this.mergePropertyState();
    const {count, value, valueSame, isTemp, bindingSame, bindingBlock, childBlock, childBlockFuncId, display} =
      propertyState;
    let {bindingPath} = propertyState;
    if (count === 0) {
      // not ready yet
      return (
        <div className="ticl-e-property">
          <div className="ticl-e-property-name">{propertyName}</div>
          <div className="ticl-e-property-value">
            <div className="ticl-e-property-loader" />
          </div>
        </div>
      );
    }
    let inBoundClass;
    if (bindingBlock || childBlock) {
      // inBoundClass = 'ticl-e-prop-inbound';
    } else if (bindingPath) {
      inBoundClass = 'ticl-e-property-inbound';
      if (!bindingSame) {
        bindingPath = '???';
      }
    } else if (!readonly) {
      inBoundClass = 'ticl-e-property-input';
    }

    // lock icon
    let locked = bindingPath || !valueSame;
    let renderLockIcon = locked && !readonly;
    let locktooltip: React.ReactNode;
    let lockIcon: React.ReactNode;
    if (renderLockIcon) {
      if (unlocked) {
        locktooltip = t('Unlocked for editing\nDouble click to lock');
        lockIcon = <EditOutlined />;
      } else if (bindingPath) {
        locktooltip = t('Editing blocked by binding\nDouble click to edit');
        lockIcon = <LockFilled />;
      } else if (!valueSame) {
        locktooltip = t('Inconsistent values\nDouble click to edit');
        lockIcon = <LockOutlined />;
      }
    }

    // expand icon
    const hasNestedBlock = bindingBlock || childBlock;
    const renderNestedBlock = hasNestedBlock && showNestedBlock;
    if (this.nestedBlockPaths && (!arrayEqual(this.cachedPaths, paths) || this.cachedIsChildBlock !== childBlock)) {
      this.buildNestedBlockPaths(this.props, childBlock);
    } else if (renderNestedBlock && !this.nestedBlockPaths) {
      this.buildNestedBlockPaths(this.props, childBlock);
    }

    let editor: React.ReactNode;
    if (propDesc.type === 'service') {
      locked = bindingPath && !bindingSame;
      renderLockIcon = locked && !readonly;
      if (renderLockIcon) {
        if (unlocked) {
          locktooltip = t('Unlocked for editing\nDouble click to lock');
        } else if (!bindingSame) {
          locktooltip = t('Inconsistent values\nDouble click to edit');
        }
      }
      editor = (
        <ServiceEditor
          conn={conn}
          keys={paths}
          value={value}
          funcDesc={funcDesc}
          desc={propDesc}
          bindingPath={bindingPath}
          locked={locked && !unlocked}
          onPathChange={this.canBind() ? this.onBindChange : null}
          funcModule={funcModule}
        />
      );
    } else {
      let EditorClass = typeEditorMap[propDesc.type];
      if (!EditorClass) {
        EditorClass = ReadonlyEditor;
      }
      let editorValue = value;
      if (value === undefined && propDesc.default != null) {
        editorValue = propDesc.default;
      }
      editor = (
        <EditorClass
          conn={conn}
          keys={paths}
          value={editorValue}
          funcDesc={funcDesc}
          desc={propDesc}
          name={name}
          locked={locked && !unlocked}
          onChange={onChange}
          addBindingBlock={this.onAddBindingBlock}
          childBlock={childBlock}
          childBlockFuncId={childBlockFuncId}
          addChildBlock={this.onAddChildBlock}
          onChangeChildBlockFunc={this.onChangeChildBlockFunc}
          onConvertToBindingBlock={
            !this.state.converting && [...this.loaders.values()].every((loader) => this.canConvertObject(loader, true))
              ? this.onConvertToBindingBlock
              : undefined
          }
          onConvertToObject={
            !this.state.converting && [...this.loaders.values()].every((loader) => this.canConvertObject(loader, false))
              ? this.onConvertToObject
              : undefined
          }
          funcModule={funcModule}
        />
      );
    }

    const nameClass = `ticl-e-property-name${readonly ? ' ticl-e-property-readonly' : ''}${
      display ? ' ticl-e-property-display' : ''
    }`;
    return (
      <div className="ticl-e-property">
        {inBoundClass ? <div className={inBoundClass} title={bindingPath} /> : null}
        <PropertyDropdown
          funcDesc={funcDesc}
          propDesc={this.props.propDesc}
          bindingPath={bindingPath}
          hasListener={paths.length === 1 && this.loaders.get(paths[0])?.cache?.hasListener}
          conn={conn}
          group={group}
          valueDefined={value !== undefined}
          isCustom={isCustom}
          isTemp={isTemp}
          display={display}
          paths={paths}
          name={name}
          baseName={baseName}
          onAddBindingBlock={this.onAddBindingBlock}
          funcModule={funcModule}
        >
          <DragDrop
            className={nameClass}
            onDragStartT={this.onDragStart}
            useRightButtonDragT={reorder != null}
            onDragOverT={this.onDragOver}
            onDropT={this.onDrop}
          >
            {propertyName}
          </DragDrop>
        </PropertyDropdown>
        {renderLockIcon ? (
          <Tooltip title={locktooltip} overlayClassName="ticl-e-tooltip">
            <Button
              className="ticl-e-icon-btn"
              shape="circle"
              tabIndex={-1}
              icon={lockIcon}
              onDoubleClick={this.unlock}
            />
          </Tooltip>
        ) : null}
        {bindingBlock ? (
          <ExpandIcon opened={showNestedBlock ? 'opened' : 'closed'} onClick={this.expandNestedBlock} />
        ) : childBlock ? (
          <ExpandIcon
            className="ticl-e-tree-arr-child"
            opened={showNestedBlock ? 'opened' : 'closed'}
            onClick={this.expandNestedBlock}
          />
        ) : null}
        <div className="ticl-e-property-value">{editor}</div>
        {renderNestedBlock ? (
          <PropertyList
            conn={conn}
            paths={this.nestedBlockPaths}
            mode={childBlock ? 'blockSlot' : 'bindingBlock'}
            funcModule={funcModule}
          />
        ) : null}
      </div>
    );
  }
}
