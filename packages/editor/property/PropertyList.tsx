import React from 'react';
import {Button, Empty, Tooltip} from 'antd';
import {PlusSquareOutlined} from '@ant-design/icons';
import {
  attributeList,
  ClientConn,
  ValueSubscriber,
  ValueUpdate,
  blankFuncDesc,
  configDescs,
  defaultConfigDescs,
  FunctionDesc,
  PropDesc,
  PropGroupDesc,
  deepEqual,
  mapAttributeDesc,
  mapConfigDesc,
} from '@ticlo/core/editor.ts';
import {PropertyEditor} from './PropertyEditor.tsx';
import {GroupEditor} from './GroupEditor.tsx';
import {MultiSelectComponent, MultiSelectLoader} from './MultiSelectComponent.tsx';
import {ExpandIcon, ExpandState} from '../component/Tree.tsx';
import {AddCustomPropertyMenu} from './AddCustomProperty.tsx';
import {Popup} from '../component/ClickPopup.tsx';
import {BlockWidget} from '../block/view/BlockWidget.ts';
import {LazyUpdateComponent, LazyUpdateSubscriber} from '../component/LazyUpdateComponent.tsx';
import {OptionalPropertyList} from './OptionalPropertyList.tsx';
import {CustomPropertyReorder} from './PropertyReorder.ts';
import {t} from '../component/LocalizedLabel.tsx';
import {getDescModule} from '../util/FunctionModule.ts';
import {EditPolicyContext} from '../component/EditPolicyContext.tsx';
import {BlockStagePropertyListContext} from '../popup/PropertyDropdown.tsx';

function descToEditor(
  conn: ClientConn,
  paths: string[],
  funcDesc: FunctionDesc,
  propDesc: PropDesc,
  funcModule?: string
) {
  return (
    <PropertyEditor
      key={propDesc.name}
      name={propDesc.name}
      paths={paths}
      conn={conn}
      funcDesc={funcDesc}
      propDesc={propDesc}
      funcModule={funcModule}
    />
  );
}

class BlockLoader extends MultiSelectLoader<PropertyList> {
  funcId: string;
  funcModule: string;

  watchDesc(funcId?: string) {
    this.conn.unwatchDesc(this.onDesc);
    this.funcId = funcId;
    this.funcModule = this.parent.props.funcModule;
    if (typeof funcId === 'string') {
      this.conn.watchDesc(funcId, getDescModule(funcId, this.funcModule), this.onDesc);
    } else {
      this.onDesc(null);
    }
  }

  updateFuncModule() {
    if (this.funcId != null && this.funcModule !== this.parent.props.funcModule) {
      this.watchDesc(this.funcId);
    }
  }

  isListener = new ValueSubscriber({
    onUpdate: (response: ValueUpdate) => {
      this.watchDesc(response.cache.value);
    },
  });

  custom: (PropDesc | PropGroupDesc)[];
  customListener = new ValueSubscriber({
    onUpdate: (response: ValueUpdate) => {
      let value = response.cache.value;
      if (!Array.isArray(value)) {
        value = null;
      }
      if (!deepEqual(value, this.custom)) {
        this.custom = value;
        this.parent.forceUpdate();
      }
    },
  });

  widget: string = null;
  widgetListener = new ValueSubscriber({
    onUpdate: (response: ValueUpdate) => {
      let value = response.cache.value;
      if (typeof value !== 'string') {
        value = null;
      }
      if (this.widget !== value) {
        this.widget = value;
        this.parent.forceUpdate();
      }
    },
  });

  dynamicProps: (PropDesc | PropGroupDesc)[] = null;
  dynamicPropsListener = new ValueSubscriber({
    onUpdate: (response: ValueUpdate) => {
      let value = response.cache.value;
      if (!Array.isArray(value)) {
        value = null;
      }
      if (!deepEqual(value, this.dynamicProps)) {
        this.dynamicProps = value;
        this.parent.forceUpdate();
      }
    },
  });

  desc: FunctionDesc;
  onDesc = (desc: FunctionDesc) => {
    if (desc == null) {
      this.desc = blankFuncDesc;
    } else {
      this.desc = desc;
    }
    if (desc?.dynamicProps) {
      this.dynamicPropsListener.subscribe(this.conn, `${this.path}.#props`, true);
    } else {
      this.dynamicPropsListener.unsubscribe();
      this.dynamicProps = null;
    }
    this.parent.forceUpdate();
  };

  init() {
    this.isListener.subscribe(this.conn, `${this.path}.#is`, true);
    this.customListener.subscribe(this.conn, `${this.path}.#custom`, true);
    this.widgetListener.subscribe(this.conn, `${this.path}.@b-widget`, true);
  }

  destroy() {
    this.isListener.unsubscribe();
    this.customListener.unsubscribe();
    this.dynamicPropsListener.unsubscribe();
    this.widgetListener.unsubscribe();
    this.conn.unwatchDesc(this.onDesc);
  }
}

function getPropDescName(prop: PropDesc | PropGroupDesc) {
  if (prop.type === 'group') {
    return `${prop.name}[]`;
  } else if (prop.name) {
    return prop.name;
  }
  return '@invalid';
}

function comparePropDesc(a: PropDesc | PropGroupDesc, b: PropDesc | PropGroupDesc) {
  if (a.type === 'group') {
    if (a.name !== b.name) return false;
    if (
      !(a as PropGroupDesc).properties ||
      !(b as PropGroupDesc).properties ||
      (a as PropGroupDesc).properties.length !== (b as PropGroupDesc).properties.length
    ) {
      return false;
    }
    for (let i = 0; i < (a as PropGroupDesc).properties.length; ++i) {
      if (!comparePropDesc((a as PropGroupDesc).properties[i], (b as PropGroupDesc).properties[i])) {
        return false;
      }
    }
  } else {
    if (a.name !== b.name) return false;
    if ((a as PropDesc).type !== (b as PropDesc).type) return false;
  }

  return true;
}

interface Props {
  conn: ClientConn;
  paths: string[];
  funcModule?: string;
  style?: React.CSSProperties;
  fromBlockStage?: boolean;

  // minimal is used when PropertyList is shown as popup, like in the ServiceEditor
  mode?: 'minimal' | 'bindingBlock' | 'blockSlot';
}

interface State {
  showConfig: boolean;
  showAttribute: boolean;
  showCustom: boolean;
  showAddCustomPopup: boolean;
}

class PropertyDefMerger {
  map: Map<string, PropDesc | PropGroupDesc> = null;

  isNotEmpty() {
    return this.map && this.map.size > 0;
  }

  add(props: (PropDesc | PropGroupDesc)[]) {
    if (this.map) {
      // merge with existing propMap, only show properties exist in all desc
      const checkedProperties: Set<string> = new Set<string>();
      for (const prop of props) {
        const name = getPropDescName(prop);
        if (this.map.has(name) && !comparePropDesc(this.map.get(name), prop)) {
          // hide property if there is a conflict
          this.map.delete(name);
        } else {
          checkedProperties.add(name);
        }
      }
      for (const [name, prop] of this.map) {
        if (!checkedProperties.has(name)) {
          this.map.delete(name);
        }
      }
    } else {
      this.map = new Map<string, PropDesc | PropGroupDesc>();
      for (const prop of props) {
        const name = getPropDescName(prop);
        this.map.set(name, prop);
      }
    }
  }

  render(paths: string[], conn: ClientConn, funcDesc: FunctionDesc, isCustom?: boolean, funcModule?: string) {
    const children: React.ReactNode[] = [];
    if (this.map) {
      for (const [name, prop] of this.map) {
        if (prop.type === 'group') {
          children.push(
            <GroupEditor
              key={name}
              paths={paths}
              conn={conn}
              isCustom={isCustom}
              funcDesc={funcDesc}
              groupDesc={prop as PropGroupDesc}
              funcModule={funcModule}
            />
          );
        } else if (prop.name) {
          children.push(
            <PropertyEditor
              key={name}
              name={name}
              paths={paths}
              conn={conn}
              isCustom={isCustom}
              funcDesc={funcDesc}
              propDesc={prop as PropDesc}
              reorder={isCustom ? CustomPropertyReorder : null}
              funcModule={funcModule}
            />
          );
        }
      }
    }
    return children;
  }

  remove(name: string) {
    if (this.map) {
      this.map.delete(name);
    }
  }
}

export class PropertyList extends MultiSelectComponent<Props, State, BlockLoader> {
  static contextType = EditPolicyContext;
  declare context: React.ContextType<typeof EditPolicyContext>;
  constructor(props: Readonly<Props>) {
    super(props);
    this.state = {showConfig: false, showAttribute: false, showCustom: true, showAddCustomPopup: false};
    this.updateLoaders(props.paths);
  }

  createLoader(path: string) {
    return new BlockLoader(path, this);
  }

  onShowCustomClick = () => {
    this.safeSetState({showCustom: !this.state.showCustom});
  };
  onShowConfigClick = () => {
    this.safeSetState({showConfig: !this.state.showConfig});
  };
  onShowAttributeClick = () => {
    this.safeSetState({showAttribute: !this.state.showAttribute});
  };
  onAddCustomPopup = (visible: boolean) => {
    this.safeSetState({showAddCustomPopup: visible});
  };

  onAddCustom = (desc: PropDesc | PropGroupDesc) => {
    const {conn} = this.props;
    if (!this.props.paths.every((path) => this.context.can({cmd: 'addCustomProp', path, desc}))) return;
    for (const [path, subscriber] of this.loaders) {
      conn.addCustomProp(path, desc);
    }
    this.onAddCustomPopup(false);
  };

  renderImpl() {
    return (
      <BlockStagePropertyListContext.Provider value={!!this.props.fromBlockStage}>
        {this.renderProperties()}
      </BlockStagePropertyListContext.Provider>
    );
  }

  renderProperties() {
    const {conn, paths, style, mode, funcModule} = this.props;
    const {showConfig, showAttribute, showCustom, showAddCustomPopup} = this.state;

    const descChecked: Set<string> = new Set<string>();
    const propMerger: PropertyDefMerger = new PropertyDefMerger();
    const configMerger: PropertyDefMerger = new PropertyDefMerger();
    const customMerger: PropertyDefMerger = new PropertyDefMerger();

    let isEmpty = true;
    let optionalDescs = new Set<FunctionDesc>();
    for (const [path, subscriber] of this.loaders) {
      subscriber.updateFuncModule();
      let desc = subscriber.desc;
      if (desc) {
        if (isEmpty) {
          isEmpty = false;
        }
        if (optionalDescs) {
          if (desc.optional) {
            optionalDescs.add(desc);
          } else if (
            desc.base &&
            (desc =
              conn.watchDesc(desc.base, getDescModule(desc.base, funcModule)) ||
              conn.watchDesc(desc.base)) /*set value and convert to bool*/
          ) {
            optionalDescs.add(desc);
          } else {
            // no need for optioanl properties
            optionalDescs = null;
          }
        }
      } else {
        isEmpty = true;
        break;
      }
    }
    if (isEmpty) {
      // nothing selected
      return (
        <div className="ticl-e-property-list" style={style}>
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
        </div>
      );
    }

    const baseDesc = conn.getCommonBaseFunc(optionalDescs, funcModule);
    for (const [path, subscriber] of this.loaders) {
      if (subscriber.desc) {
        if (subscriber.desc.dynamicProps) {
          propMerger.add(
            subscriber.dynamicProps?.length
              ? [...subscriber.desc.properties, ...subscriber.dynamicProps]
              : subscriber.desc.properties
          );
        } else if (!descChecked.has(subscriber.desc.name)) {
          descChecked.add(subscriber.desc.name);
          propMerger.add(subscriber.desc.properties);
        }
      } else {
        // properties not ready
        propMerger.map = null;
        break;
      }
    }
    if (mode === 'bindingBlock') {
      propMerger.remove('#output');
    }
    const firstLoader: BlockLoader = this.loaders.entries().next().value[1];
    let funcDesc = firstLoader.desc;
    if (!funcDesc) {
      funcDesc = blankFuncDesc;
    }
    const children = propMerger.render(paths, conn, funcDesc, undefined, funcModule);

    if (mode !== 'minimal') {
      // merge #config properties

      let configChildren: React.ReactNode[];
      if (showConfig) {
        for (const [path, subscriber] of this.loaders) {
          if (subscriber.desc) {
            configMerger.add(mapConfigDesc(subscriber.desc.configs) || defaultConfigDescs);
          } else {
            // properties not ready
            configMerger.map = null;
            break;
          }
        }
        if (configMerger.isNotEmpty()) {
          configChildren = configMerger.render(paths, conn, funcDesc, true, funcModule);
        }
      }

      // merge #custom properties
      let customChildren: React.ReactNode[];
      for (const [path, subscriber] of this.loaders) {
        if (subscriber.custom) {
          customMerger.add(subscriber.custom);
        } else {
          // properties not ready
          customMerger.map = null;
          break;
        }
      }
      if (customMerger.isNotEmpty() && showCustom) {
        customChildren = customMerger.render(paths, conn, funcDesc, true, funcModule);
      }

      const allowAttribute = mode == null && paths.length === 1;

      let customExpand: ExpandState = 'empty';
      if (customMerger.isNotEmpty()) {
        customExpand = showCustom ? 'opened' : 'closed';
      }
      return (
        <div
          className={`ticl-e-property-list${mode === 'blockSlot' ? ' ticl-e-property-list-child' : ''}`}
          style={style}
        >
          {mode !== 'blockSlot' ? (
            <>
              <PropertyEditor
                name="#is"
                paths={paths}
                conn={conn}
                funcDesc={funcDesc}
                propDesc={configDescs['#is']}
                funcModule={funcModule}
              />

              {children.length ? (
                <div className="ticl-e-property-divider">
                  <div className="ticl-e-h-line" />
                </div>
              ) : null}
            </>
          ) : null}
          {children}

          {baseDesc ? (
            <OptionalPropertyList conn={conn} paths={paths} funcDesc={baseDesc} funcModule={funcModule} />
          ) : null}

          <div className="ticl-e-property-divider">
            <div className="ticl-e-h-line" style={{maxWidth: '16px'}} />
            <ExpandIcon opened={showConfig ? 'opened' : 'closed'} onClick={this.onShowConfigClick} />
            {t('Config')}
            <div className="ticl-e-h-line" />
          </div>
          {configChildren}

          {allowAttribute ? (
            <div className="ticl-e-property-divider">
              <div className="ticl-e-h-line" style={{maxWidth: '16px'}} />
              <ExpandIcon opened={showAttribute ? 'opened' : 'closed'} onClick={this.onShowAttributeClick} />
              {t('Misc')}
              <div className="ticl-e-h-line" />
            </div>
          ) : null}
          {allowAttribute && showAttribute ? (
            <PropertyAttributeList conn={conn} paths={paths} funcDesc={funcDesc} funcModule={funcModule} />
          ) : null}

          <div className="ticl-e-property-divider">
            <div className="ticl-e-h-line" style={{maxWidth: '16px'}} />
            <ExpandIcon opened={customExpand} onClick={this.onShowCustomClick} />
            {t('Custom')}
            <Popup
              popupVisible={showAddCustomPopup && paths.every((path) => this.context.can({cmd: 'addCustomProp', path}))}
              onPopupVisibleChange={this.onAddCustomPopup}
              popup={<AddCustomPropertyMenu conn={conn} onAddProperty={this.onAddCustom} />}
            >
              <Button
                className="ticl-e-icon-btn"
                shape="circle"
                tabIndex={-1}
                icon={<PlusSquareOutlined />}
                disabled={!paths.every((path) => this.context.can({cmd: 'addCustomProp', path}))}
              />
            </Popup>

            <div className="ticl-e-h-line" />
          </div>
          {customChildren}
        </div>
      );
    } else {
      // minimal block used by Service Editor
      return (
        <div className="ticl-e-property-list" style={style}>
          <PropertyEditor
            name="#is"
            paths={paths}
            conn={conn}
            funcDesc={funcDesc}
            propDesc={configDescs['#is(readonly)']}
            funcModule={funcModule}
          />
          <div className="ticl-e-property-divider">
            <div className="ticl-e-h-line" />
          </div>

          {children}
        </div>
      );
    }
  }
}

interface PropertyAttributeProps {
  conn: ClientConn;
  paths: string[];
  funcDesc: FunctionDesc;
  funcModule?: string;
}

class PropertyAttributeList extends LazyUpdateComponent<PropertyAttributeProps, any> {
  widgetListener = new LazyUpdateSubscriber(this);

  _subscribingPath: string;
  updatePaths(paths: string[]) {
    if (paths[0] === this._subscribingPath) {
      return;
    }
    this._subscribingPath = paths[0];
    const {conn} = this.props;
    this.widgetListener.subscribe(conn, `${this._subscribingPath}.@b-widget`);
  }

  constructor(props: PropertyAttributeProps) {
    super(props);
    this.updatePaths(props.paths);
  }

  renderImpl() {
    const {conn, paths, funcDesc, funcModule} = this.props;
    this.updatePaths(paths);

    const attributeChildren = [];
    for (const attributeDesc of [...attributeList, ...(mapAttributeDesc(funcDesc.attributes) ?? [])]) {
      attributeChildren.push(descToEditor(conn, paths, funcDesc, attributeDesc, funcModule));
    }
    attributeChildren.push(descToEditor(conn, paths, funcDesc, BlockWidget.widgetDesc, funcModule));
    const widget = BlockWidget.get(this.widgetListener.value);
    if (widget) {
      for (const propDesc of widget.viewProperties) {
        attributeChildren.push(descToEditor(conn, paths, funcDesc, propDesc as PropDesc, funcModule));
      }
    }
    return attributeChildren;
  }
  componentWillUnmount() {
    this.widgetListener.unsubscribe();
    super.componentWillUnmount();
  }
}
