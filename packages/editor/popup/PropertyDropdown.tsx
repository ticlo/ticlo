import React from 'react';
import {Menu, Popup, SubMenuItem, MenuItem} from '../component/ClickPopup.tsx';
import {FunctionSelect} from '../function-selector/FunctionSelect.tsx';
import {
  DataMap,
  FunctionDesc,
  getInlineProp,
  getTailingNumber,
  PropDesc,
  PropGroupDesc,
  smartStrCompare,
  stopPropagation,
  voidFunction,
} from '@ticlo/core';
import {LocalizedPropCommand, t} from '../component/LocalizedLabel.tsx';
import {Button, Checkbox, Input} from 'antd';
import {PlayCircleFilled, SearchOutlined} from '@ant-design/icons';
import {AddCustomPropertyMenu} from '../property/AddCustomProperty.tsx';
import {ClientConn, ValueSubscriber} from '@ticlo/core/connect/ClientConn.ts';
import {CheckboxChangeEvent} from 'antd';
import {BindingTargetsMenu} from './BindingTargetsMenu.tsx';
import {CommandMenu} from './CommandMenu.tsx';
import {requestCallbacks} from '../util/RequestCallbacks.ts';
import {ValueUpdate} from '@ticlo/core/connect/ClientRequests.ts';
import {EditPolicyContext} from '../component/EditPolicyContext.tsx';
import {TicloLayoutContextType} from '../component/LayoutContext.ts';

interface Props {
  children: React.ReactElement;
  funcDesc: FunctionDesc;
  propDesc: PropDesc;
  bindingPath: string;
  hasListener?: boolean;
  conn: ClientConn;
  group?: string;
  valueDefined?: boolean;
  isTemp?: boolean;
  isCustom?: boolean;
  // whether property is shown in block view
  display: boolean;
  fromBlockStage?: boolean;
  paths: string[];
  name: string;
  baseName?: string;
  funcModule?: string;
  onAddBindingBlock: (id: string, desc?: FunctionDesc, data?: any) => void;
}

function InlineCheckbox({conn, paths, name}: Pick<Props, 'conn' | 'paths' | 'name'>) {
  const [status, setStatus] = React.useState({loaded: 0, checked: 0});
  React.useEffect(() => {
    const checkedByPath = new Map<string, boolean>();
    setStatus({loaded: 0, checked: 0});
    const subscribers = paths.map((path) => {
      const subscriber = new ValueSubscriber({
        onUpdate: ({cache}) => {
          const checked = getInlineProp(cache.value, name) !== undefined;
          const previous = checkedByPath.get(path);
          if (previous === checked) return;
          checkedByPath.set(path, checked);
          setStatus(({loaded, checked: count}) => ({
            loaded: previous === undefined ? loaded + 1 : loaded,
            checked: count + (checked ? 1 : 0) - (previous ? 1 : 0),
          }));
        },
      });
      subscriber.subscribe(conn, `${path}.@b-inline`, true);
      return subscriber;
    });
    return () => subscribers.forEach((subscriber) => subscriber.unsubscribe());
  }, [conn, paths, name]);

  return (
    <Checkbox
      checked={status.checked === paths.length}
      indeterminate={status.checked > 0 && status.checked < paths.length}
      disabled={status.loaded !== paths.length}
      onChange={(event) => {
        for (const path of paths) conn.setInlineProp(path, name, event.target.checked, requestCallbacks);
      }}
    >
      {t('Inline')}
    </Checkbox>
  );
}

function BindingSourceButton({conn, path, close}: {conn: ClientConn; path: string; close: () => void}) {
  const {revealBlock} = React.useContext(TicloLayoutContextType);
  const mounted = React.useRef(true);
  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return (
    <Button
      shape="circle"
      size="small"
      icon={<SearchOutlined />}
      disabled={!revealBlock}
      onClick={() => {
        const reveal = revealBlock;
        conn.getBindingSource(path).then(({blockPath}) => {
          if (mounted.current && blockPath && reveal) {
            close();
            reveal(blockPath, conn);
          }
        }, voidFunction);
      }}
    />
  );
}

function BindingPathInput({
  value,
  disabled,
  onChange,
  onUnbind,
}: {
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
  onUnbind?: () => void;
}) {
  const [pending, setPending] = React.useState<string>(null);
  React.useEffect(() => {
    setPending(null);
  }, [value]);

  const commit = (next: string) => {
    setPending(null);
    onChange(next);
  };

  return (
    <Input
      size="small"
      value={pending ?? value}
      disabled={disabled}
      onChange={(e) => {
        const next = e.target.value;
        if (next !== value || pending != null) {
          setPending(next);
        }
      }}
      onBlur={() => {
        if (pending != null) {
          commit(pending);
        }
      }}
      onKeyDown={(e) => {
        if (!e.ctrlKey && !e.metaKey) {
          e.stopPropagation();
        }
        if (e.key === 'Escape') {
          if (pending != null) {
            setPending(null);
          }
        } else if (e.key === 'Enter') {
          commit(pending ?? value);
          e.preventDefault();
        }
      }}
      allowClear={Boolean(onUnbind)}
      onClear={() => {
        setPending(null);
        if (value) {
          onUnbind?.();
        }
      }}
    />
  );
}

const PendingUpdate = <div />;
interface State {
  visible: boolean;
  isTempOverride?: boolean;
  valueDenfinedOverride?: boolean;
}
export const BlockStagePropertyListContext = React.createContext(false);

export function PropertyDropdown(props: Props) {
  const stageList = React.useContext(BlockStagePropertyListContext);
  return <PropertyMenu {...props} fromBlockStage={props.fromBlockStage || stageList} />;
}

class PropertyMenu extends React.PureComponent<Props, State> {
  static contextType = EditPolicyContext;
  declare context: React.ContextType<typeof EditPolicyContext>;

  can(cmd: string, data: DataMap = {}) {
    const {paths, name, propDesc} = this.props;
    const fieldCommand = ['set', 'bind', 'restoreSaved'].includes(cmd);
    if (fieldCommand && propDesc.readonly) return false;
    return paths.every((path) =>
      this.context.can({
        cmd,
        path: cmd === 'addBlock' ? `${path}.~${name}` : fieldCommand ? `${path}.${name}` : path,
        ...data,
      })
    );
  }
  state: State = {visible: false};

  subscriber = new ValueSubscriber({
    onUpdate: (response: ValueUpdate) => {
      const {value, temp} = response.cache;
      this.setState({valueDenfinedOverride: value !== undefined, isTempOverride: temp});
    },
  });

  componentDidMount() {
    const {conn, valueDefined, paths, name} = this.props;
    if (valueDefined === undefined && paths?.length === 1) {
      // when parent component doesn't know the value, subscribe the value inside the
      this.subscriber.subscribe(conn, `${paths[0]}.${name}`);
    }
  }

  componentWillUnmount() {
    this.subscriber.unsubscribe();
  }

  closeMenu = () => {
    this.setState({visible: false});
  };

  onMenuVisibleChange = (visible: boolean) => {
    this.setState({visible});
  };

  onInsertIndex = () => {
    if (!this.can('insertGroupProp')) return;
    const {conn, paths, name, group} = this.props;
    const index = getTailingNumber(name);
    for (const path of paths) {
      conn.insertGroupProp(path, group, index);
    }
    this.closeMenu();
  };
  onDeleteIndex = () => {
    if (!this.can('removeGroupProp')) return;
    const {conn, paths, name, group} = this.props;
    const index = getTailingNumber(name);
    for (const path of paths) {
      conn.removeGroupProp(path, group, index);
    }
    this.closeMenu();
  };

  onClear = () => {
    if (!this.can('set')) return;
    const {conn, paths, name} = this.props;
    for (const path of paths) {
      conn.setValue(`${path}.${name}`, undefined);
    }
    this.closeMenu();
  };
  onRestoreSaved = () => {
    if (!this.can('restoreSaved')) return;
    const {conn, paths, name} = this.props;
    for (const path of paths) {
      conn.restoreSaved(`${path}.${name}`);
    }
    this.closeMenu();
  };
  onShowHide = (e: CheckboxChangeEvent) => {
    if (!this.can(e.target.checked ? 'showProps' : 'hideProps')) return;
    const {conn, paths, name} = this.props;
    for (const path of paths) {
      if (e.target.checked) {
        conn.showProps(path, [name]);
      } else {
        conn.hideProps(path, [name]);
      }
    }
  };
  onBindChange = (str: string) => {
    if (!this.can('bind')) return;
    const {conn, paths, name} = this.props;
    if (str === '') {
      str = undefined;
    }
    for (const key of paths) {
      conn.setBinding(`${key}.${name}`, str);
    }
  };
  onUnbindClick = () => {
    if (!this.can('bind')) return;
    const {conn, paths, name} = this.props;
    for (const key of paths) {
      conn.setBinding(`${key}.${name}`, null, true);
    }
  };
  onRemoveCustom = () => {
    if (!this.can('removeCustomProp')) return;
    const {conn, paths, name, baseName, group} = this.props;
    const removeField = group != null && name.endsWith('[]') ? null : (baseName ?? name);
    for (const path of paths) {
      conn.removeCustomProp(path, removeField, group);
    }
    this.closeMenu();
  };
  onCopyDescriptor = () => {
    if (!this.can('copyCustomPropDesc')) return;
    const {conn, paths, name, group, isCustom} = this.props;
    if (!isCustom || paths.length !== 1 || name.endsWith('[]')) return;
    conn.copyCustomPropDesc(paths[0], name, group);
    this.closeMenu();
  };
  onAddCustomGroupChild = (desc: PropDesc | PropGroupDesc) => {
    if (!this.can('addCustomProp')) return;
    const {conn, group, paths} = this.props;
    for (const path of paths) {
      conn.addCustomProp(path, desc, group);
    }
    this.closeMenu();
  };
  onExeCommand = (command: string) => {
    if (!this.can('executeCommand')) return;
    const {conn, paths, name, funcDesc, propDesc} = this.props;
    const commandDesc = propDesc.commands[command];
    for (const path of paths) {
      conn.executeCommand(path, command, {property: name}, requestCallbacks, commandDesc);
    }
  };

  onAddBindingBlock = (id: string, desc?: FunctionDesc, data?: any) => {
    if (!this.can('addBlock', {data: data ?? {'#is': id}})) return;
    const {onAddBindingBlock} = this.props;
    this.setState({visible: false});
    onAddBindingBlock?.(id, desc, data);
  };

  getMenu = () => {
    const {
      funcDesc,
      propDesc,
      bindingPath,
      group,
      name,
      conn,
      paths,
      valueDefined,
      isCustom,
      isTemp,
      display,
      fromBlockStage,
      funcModule,
    } = this.props;
    const {valueDenfinedOverride, isTempOverride} = this.state;
    const menuItems: React.ReactElement[] = [];
    if (!propDesc.readonly) {
      if (!bindingPath && this.can('addBlock')) {
        menuItems.push(
          <SubMenuItem
            key="addBindingBlock"
            popup={
              // <Menu.Item className='ticl-e-type-submenu'>
              <FunctionSelect
                onClick={stopPropagation}
                conn={conn}
                showPreset={true}
                onFunctionClick={this.onAddBindingBlock}
                funcModule={funcModule}
              />
              // </Menu.Item>
            }
          >
            {t('Create Binding Block')}
          </SubMenuItem>
        );
      }
      const canBind = this.can('bind');
      if (canBind || (bindingPath && paths.length === 1)) {
        menuItems.push(
          <div key="bindingPath" className="ticl-e-hbox">
            <span style={{flex: '0 1 100%'}}>{t('Binding Path')}:</span>
            {bindingPath && paths.length === 1 ? (
              <BindingSourceButton conn={conn} path={`${paths[0]}.${name}`} close={this.closeMenu} />
            ) : null}
          </div>,
          <div key="bindingInput" className="ticl-e-hbox">
            <BindingPathInput
              value={bindingPath || ''}
              disabled={!canBind}
              onChange={this.onBindChange}
              onUnbind={canBind ? this.onUnbindClick : undefined}
            />
          </div>
        );
      }
    }
    if (this.props.hasListener && paths.length === 1) {
      const path = `${paths[0]}.${name}`;
      menuItems.push(
        <SubMenuItem
          key="bindingTargets"
          destroyPopupOnHide
          popup={<BindingTargetsMenu key={path} path={path} conn={conn} close={this.closeMenu} />}
        >
          {t('Binding Targets')}
        </SubMenuItem>
      );
    }
    if (!propDesc.readonly) {
      // need this temporary variable to work around a compiler issue that () get removed and ?? and || can't be used together
      const resolvedValueDefined = valueDefined ?? valueDenfinedOverride;
      if ((resolvedValueDefined || bindingPath) && this.can('set')) {
        menuItems.push(
          <Button key="clear" shape="round" onClick={this.onClear}>
            {t('Clear')}
          </Button>
        );
      }

      if ((isTemp ?? isTempOverride) && this.can('restoreSaved')) {
        menuItems.push(
          <Button key="restoreSaved" shape="round" onClick={this.onRestoreSaved}>
            {t('Restore Saved Value')}
          </Button>
        );
      }
    }
    if (group != null) {
      const groupIndex = getTailingNumber(name);
      if (groupIndex > -1) {
        if (this.can('insertGroupProp')) {
          menuItems.push(
            <Button key="insertIndex" shape="round" onClick={this.onInsertIndex}>
              {t('Insert at {{n}}', {n: groupIndex})}
            </Button>
          );
        }
        if (this.can('removeGroupProp')) {
          menuItems.push(
            <Button key="deleteIndex" shape="round" onClick={this.onDeleteIndex}>
              {t('Delete at {{n}}', {n: groupIndex})}
            </Button>
          );
        }
      }
    }

    const canPin = fromBlockStage && this.can(display ? 'hideProps' : 'showProps');
    const canInline =
      fromBlockStage &&
      name !== '@b-inline' &&
      !name.endsWith('[]') &&
      !propDesc.readonly &&
      propDesc.type !== 'none' &&
      paths.length > 0 &&
      paths.every((path) => this.context.can({cmd: 'setInlineProp', path: `${path}.@b-inline`}));
    if (canPin || canInline) {
      menuItems.push(
        <div key="showHide" className="ticl-e-property-menu-flags">
          {canPin ? (
            <Checkbox onChange={this.onShowHide} checked={display}>
              {t('Pinned')}
            </Checkbox>
          ) : null}
          {canInline && this.state.visible ? (
            <InlineCheckbox key={JSON.stringify([name, paths])} conn={conn} paths={paths} name={name} />
          ) : null}
        </div>
      );
    }
    if (isCustom) {
      if (
        this.props.paths.length === 1 &&
        !name.endsWith('[]') &&
        (bindingPath || this.props.hasListener) &&
        this.can('copyCustomPropDesc')
      ) {
        menuItems.push(
          <Button key="copyDescriptor" shape="round" onClick={this.onCopyDescriptor}>
            {t('Copy Type')}
          </Button>
        );
      }
      if (this.can('removeCustomProp')) {
        menuItems.push(
          <Button key="removeFromCustom" shape="round" onClick={this.onRemoveCustom}>
            {t('Remove Property')}
          </Button>
        );
      }
      if (group != null && this.can('addCustomProp')) {
        menuItems.push(
          <SubMenuItem
            key="addCustomProp"
            popup={<AddCustomPropertyMenu conn={conn} onAddProperty={this.onAddCustomGroupChild} group={group} />}
          >
            {t('Add Child Property')}
          </SubMenuItem>
        );
      }
    }
    if (propDesc.commands) {
      const commands = Object.keys(propDesc.commands);
      if (commands.length) {
        commands.sort(smartStrCompare);
        const commandMenus: React.ReactElement[] = [];
        for (const command of commands) {
          if (propDesc.commands[command].hidden || !this.can('executeCommand', {command})) continue;
          const desc = propDesc.commands[command];
          if (desc.parameters?.length || desc.results?.length) {
            commandMenus.push(
              <SubMenuItem
                key={`cmd-${command}`}
                popup={
                  <CommandMenu
                    key={`${paths.join(',')}:${name}:${funcDesc.id}:${command}`}
                    conn={conn}
                    paths={paths}
                    command={command}
                    desc={desc}
                    property={name}
                    funcDesc={{
                      name: `${funcDesc.name}.${propDesc.name}.@commands.${command}`,
                      libraryId: funcDesc.libraryId,
                    }}
                  />
                }
              >
                <LocalizedPropCommand funcDesc={funcDesc} propBaseName={propDesc.name} command={command} />
              </SubMenuItem>
            );
            continue;
          }
          commandMenus.push(
            <MenuItem key={`cmd-${command}`} value={command} onClick={this.onExeCommand}>
              <PlayCircleFilled />
              <LocalizedPropCommand key={command} funcDesc={funcDesc} propBaseName={propDesc.name} command={command} />
            </MenuItem>
          );
        }

        if (commandMenus.length) {
          menuItems.push(
            <div key="divider" className="ticl-e-property-divider">
              {t('Execute Command')}
              <div className="ticl-e-h-line" />
            </div>
          );
          menuItems.push(...commandMenus);
        }

        // menuItems.push(
        //   <SubMenuItem key="propCommands" popup={<Menu>{commandMenus}</Menu>}>
        //     {t('Execute Command')}
        //   </SubMenuItem>
        // );
      }
    }
    return menuItems.length ? <Menu>{menuItems}</Menu> : null;
  };

  render(): any {
    const {children} = this.props;
    const {visible} = this.state;
    return (
      <Popup
        popup={visible ? this.getMenu : null}
        trigger={['contextMenu']}
        popupVisible={visible}
        onPopupVisibleChange={this.onMenuVisibleChange}
      >
        {children}
      </Popup>
    );
  }
}
