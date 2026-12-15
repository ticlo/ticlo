import './browser-logging.ts';
import {registerOAuth} from '@ticlo/oauth/browser';
import './styles.ts';
import '@ticlo/designer/style/index.css';
import './AppHeader.scss';
import React, {StrictMode, useContext} from 'react';
import {App as AntdApp, Switch} from 'antd';
import {ContainerFilled, EditOutlined} from '@ant-design/icons';
import {Block, Root, Flow, Logger, PropDispatcher} from '@ticlo/core';
import {ClientConnection} from '@ticlo/core/connect/ClientConnection.ts';
import {makeLocalConnection} from '@ticlo/core/connect/LocalConnection.ts';
import {
  DesignerApp,
  DesignerLayoutContextType,
  DesignerNavigationTree,
  DesignerNodeTree,
  DesignerStage,
  type DesignerLayoutContext,
} from '@ticlo/designer';
import {initEditor, PropertyList, FileManager} from '@ticlo/editor';
import {TicloCurrentFlowConsumer, TicloCurrentFlowContext} from '@ticlo/editor/component/LayoutContext.ts';
import {getDockPopupContainer} from '@ticlo/editor/component/TicloApp.tsx';
import {EditPolicyProvider} from '@ticlo/editor/component/EditPolicyContext.tsx';
import {BlockStagePane} from '@ticlo/editor/dock/block/BlockStagePane.tsx';
import {createStageTab} from '@ticlo/editor/dock/block/BlockStageTabButton.tsx';
import {FunctionSelect} from '@ticlo/editor/function-selector/FunctionSelect.tsx';
import {t} from '@ticlo/editor/component/LocalizedLabel.tsx';
import {RemoteStorage, StaticStorage} from '@ticlo/remote-storage';
import type {FileEntry, ProjectFiles} from '@ticlo/core/storage/FileAccess.ts';
import {requestCallbacks} from '@ticlo/editor/util/RequestCallbacks.ts';
import {DockLayout, type LayoutBase, type TabDefinitions, type TabData} from 'rc-dock';
import {sideColumns, stageGroup, toolGroup, createLayoutActions, stageReadonly} from './AppLayout.ts';
import {antdLocales, initAppI18n} from './AppI18n.tsx';
import {AppHeader, AppTheme, appHeaderHeight} from './AppHeader.tsx';
import {FileMenuHeader} from './FileMenu.tsx';
import {createRoot} from 'react-dom/client';
import i18next from 'i18next';
import '@ticlo/react';
import '@ticlo/ui';
import '@ticlo/chart';
import '@ticlo/chart/style/index.css';
import '@ticlo/test';
import './sample-blocks.ts';
import {StageConnectionContext, connectStageTab} from './StageConnection.tsx';
import {EditorWindows} from './EditorWindows.ts';
import {fileFlowPath, pageFlowPath} from './flow-path.ts';
import {reloadDiscardedFileFlow, resetProjectFlows, unloadDeletedFileFlows} from './file-flow-lifecycle.ts';
import {useLibrarySelection} from './useLibrarySelection.ts';
import type {LibrarySelectionOptions} from '@ticlo/editor/library/LibrarySelectDialog.tsx';
import {createModuleAutoLoad} from './module-auto-load.ts';
import {initialUrlParams} from './url-state.ts';
import {startStaticDesigner, usesDesignerStage} from './designer-flow.ts';
import {recentHostKey, recordRecentFlow} from './recent-flows.ts';

const FileVersionContext = React.createContext(0);
const strictMode = initialUrlParams().has('strictMode');

function DesignerProperties({conn}: {conn: ClientConnection}) {
  const {activeStage: stage} = useContext(TicloCurrentFlowContext);
  return (
    <PropertyList
      conn={stage?.conn ?? conn}
      paths={stage?.selection.paths ?? []}
      fromBlockStage={stage?.kind === 'dataflow'}
      funcModule={stage?.funcModule ?? stage?.basePath}
      style={{width: '100%', height: '100%', padding: 8}}
    />
  );
}

function DesignerFiles({
  root,
  storage,
  project,
  onOpen,
  onFilesDeleted,
  onFileDiscarded,
  onProjectReset,
}: {
  root: Root;
  storage: ProjectFiles;
  project: string;
  onOpen: (path: string) => void;
  onFilesDeleted: (paths: string[]) => Promise<void>;
  onFileDiscarded: (path: string) => Promise<void>;
  onProjectReset: () => Promise<void>;
}) {
  const version = useContext(FileVersionContext);
  const open = async (entry: FileEntry) => {
    const target = fileFlowPath(project, entry.path);
    if (!target) throw new Error('This file is not a loadable flow.');
    await root.loadFlow(target.ref);
    onOpen(target.path);
  };
  return (
    <FileManager
      key={version}
      storage={storage}
      project={project}
      onOpen={open}
      onFilesDeleted={onFilesDeleted}
      onFileDiscarded={onFileDiscarded}
      onProjectReset={onProjectReset}
    />
  );
}

function DesignerHeader({
  language,
  onLanguageChange,
  openEditor,
  root,
  conn,
  files,
  host,
  onFilesChange,
  onLibraryChange,
  onLibraryUnload,
  onSetDefaultLibrary,
  onOpen,
}: {
  language: string;
  onLanguageChange: (language: string) => void;
  openEditor: (path?: string) => void;
  root: Root;
  conn: ClientConnection;
  files?: {storage: ProjectFiles; project: string};
  host?: string;
  onFilesChange: () => void;
  onLibraryChange: (name: string, options: LibrarySelectionOptions) => Promise<void>;
  onLibraryUnload: (name: string) => Promise<void>;
  onSetDefaultLibrary: (name: string) => Promise<void>;
  onOpen: (path: string) => void;
}) {
  const layout = useContext(DesignerLayoutContextType);
  const {currentPath} = useContext(TicloCurrentFlowContext);
  const {designMode, setDesignMode} = layout;
  const viewItems = [
    {
      key: 'open-editor',
      icon: <EditOutlined />,
      label: t('Open Editor'),
      onClick: () => openEditor(currentPath ?? undefined),
    },
  ];
  const content = (
    <Switch checked={designMode} onChange={setDesignMode} checkedChildren="Design" unCheckedChildren="Preview" />
  );
  if (files) {
    return (
      <FileMenuHeader
        language={language}
        onLanguageChange={onLanguageChange}
        root={root}
        conn={conn}
        files={files}
        host={host}
        newPage
        onChange={onFilesChange}
        onLibraryChange={onLibraryChange}
        onLibraryUnload={onLibraryUnload}
        onSetDefaultLibrary={onSetDefaultLibrary}
        onOpen={onOpen}
        viewItems={viewItems}
      >
        {content}
      </FileMenuHeader>
    );
  }
  return (
    <AppHeader language={language} onLanguageChange={onLanguageChange} viewItems={viewItems}>
      {content}
    </AppHeader>
  );
}

const layoutGroups = {
  main: stageGroup,
  tool: toolGroup,
};

interface Props {
  root: Root;
  conn: ClientConnection;
  initialFlow?: string;
  files?: {storage: ProjectFiles; project: string};
  host: string;
  onLibraryChange: (name: string, options: LibrarySelectionOptions) => Promise<void>;
  onLibraryUnload: (name: string) => Promise<void>;
  onSetDefaultLibrary: (name: string) => Promise<void>;
}

interface State {
  modal?: React.ReactElement;
  fileVersion: number;
}

class App extends React.PureComponent<Props, State> {
  state: State = {fileVersion: 0};
  moduleAutoLoad = createModuleAutoLoad(this.props.root);
  get conn() {
    return this.props.conn;
  }
  defaultDockLayout: LayoutBase;
  tabs: TabDefinitions;
  constructor(props: Props) {
    super(props);
    const {conn, initialFlow} = props;
    const initialTab = initialFlow ? this.createFlowTab(initialFlow) : undefined;
    this.tabs = {
      Navigation: {
        group: 'tool',
        title: t('Navigation'),
        cached: true,
        content: (
          <DesignerNavigationTree
            conn={conn}
            basePaths={['']}
            hideRoot={true}
            onSelect={this.onSelect}
            showMenu={true}
            moduleAutoLoad={this.moduleAutoLoad}
            showStoredFlows
          />
        ),
      },
      Functions: {
        group: 'tool',
        title: t('Functions'),
        cached: true,
        content: (
          <TicloCurrentFlowConsumer>
            {({currentPath, activeStage}) => {
              return (
                <FunctionSelect
                  conn={conn}
                  funcModule={currentPath ? `${currentPath}.#module` : undefined}
                  tags={activeStage?.functionTreeTags}
                />
              );
            }}
          </TicloCurrentFlowConsumer>
        ),
      },
      Properties: {
        group: 'tool',
        title: t('Properties'),
        cached: true,
        content: <DesignerProperties conn={conn} />,
      },
      Outline: {
        group: 'tool',
        title: 'Outline',
        cached: true,
        content: <DesignerNodeTree />,
      },
    };
    if (props.files) {
      this.tabs = {
        ...this.tabs,
        Files: {
          group: 'tool',
          title: t('Files'),
          cached: true,
          content: (
            <DesignerFiles
              root={props.root}
              {...props.files}
              onOpen={this.openFlow}
              onFilesDeleted={this.onFilesDeleted}
              onFileDiscarded={this.onFileDiscarded}
              onProjectReset={this.onProjectReset}
            />
          ),
        },
      };
    }
    this.defaultDockLayout = {
      dockbox: {
        mode: 'horizontal',
        children: [
          {
            id: 'left',
            mode: 'vertical',
            size: 200,
            children: [
              {
                size: 400,
                tabs: [...(props.files ? [{id: 'Files'}] : []), {id: 'Navigation'}],
              },
              {
                size: 300,
                tabs: [{id: 'Functions'}],
              },
            ],
          },
          {
            size: 800,
            tabs: initialTab ? [initialTab] : [],
            id: 'main',
            panelLock: {panelStyle: 'main'},
          },
          {
            id: 'right',
            mode: 'vertical',
            size: 280,
            children: [
              {
                size: 400,
                tabs: [{id: 'Properties'}],
              },
              {
                size: 300,
                tabs: [{id: 'Outline'}],
              },
            ],
          },
        ],
      },
    };
  }

  lng: string = 'en';
  lngConfig = antdLocales['en'];
  switchLan = (language: string) => {
    this.lng = language;
    this.lngConfig = antdLocales[this.lng];
    // force a reload of the context
    this.ticloContext = {...this.ticloContext, language: this.lng};
    i18next.changeLanguage(this.lng, this.forceUpdateImmediate);
  };

  forceUpdateLambda = () => this.forceUpdate();
  forceUpdateImmediate = () => {
    this.props.conn.callImmediate(this.forceUpdateLambda);
  };
  onFilesChange = () => this.setState(({fileVersion}) => ({fileVersion: fileVersion + 1}));
  onFilesDeleted = (paths: string[]) => unloadDeletedFileFlows(this.props.root, this.props.files.project, paths);
  onFileDiscarded = (path: string) => reloadDiscardedFileFlow(this.props.root, this.props.files.project, path);
  onProjectReset = () => resetProjectFlows(this.props.root, this.props.files.storage, this.props.files.project);

  layout: DockLayout;
  getLayout = (layout: DockLayout) => {
    this.layout = layout;
  };

  recordRecent = (path: string) => recordRecentFlow(this.props.host, this.props.root, path);

  openFlow = (path: string, onSave?: () => void) => {
    this.recordRecent(path);
    return this.showTab(this.createFlowTab(path, onSave));
  };
  editFlow = (path: string, onSave?: () => void) => {
    this.recordRecent(path);
    return this.showTab(this.createDataflowTab(path, onSave));
  };

  /// implements TicloLayoutContext
  ticloContext: DesignerLayoutContext = {
    language: this.lng,
    editFlow: this.editFlow,
    editWorker: this.openFlow,
    designFlow: this.openFlow,
    getBlockView: (path) => {
      const block = this.props.root.queryValue(path);
      if (!(block instanceof Block) || block.getName().startsWith('#-')) return;
      const flow = block._flow;
      const basePath = flow.getFullPath();
      const mainPath = `${basePath}.#main`;
      if ((path === mainPath || path.startsWith(`${mainPath}.`)) && usesDesignerStage(flow)) {
        return {basePath, kind: 'designer', open: () => this.openFlow(basePath)};
      }
    },

    ...createLayoutActions(
      () => this.layout,
      () => this.conn
    ),
    getSelectedPaths: () => this.selectedPaths,
    getFiles: () => this.props.files,
    showModal: (modal: React.ReactElement) => this.setState({modal}),
  };

  selectedPaths: PropDispatcher<string[]> = new PropDispatcher();

  onSelect = (paths: string[], handled: boolean = false) => {
    if (!handled) {
      this.selectedPaths.updateValue(paths);
    }
  };

  private createFlowTab(path: string, onSave?: () => void) {
    if (onSave === undefined && !stageReadonly(this.props.root, path)) {
      onSave = () => this.conn.applyFlowChange(path, undefined, requestCallbacks);
    }
    return usesDesignerStage(this.props.root.queryValue(path))
      ? this.createDesignerTab(path, onSave)
      : this.createDataflowTab(path, onSave);
  }

  private showTab(tab: TabData, replace?: string) {
    if (this.layout.updateTab(tab.id, null, true)) {
      const previous = replace && (this.layout.find(replace) as TabData | undefined);
      if (previous) this.layout.dockMove(previous, null, 'remove');
    } else if (!replace || !this.layout.updateTab(replace, tab, true)) {
      this.layout.dockMove(tab, 'main', 'middle');
    }
    return tab.id;
  }

  private createDataflowTab(path: string, onSave?: () => void): TabData {
    return connectStageTab(
      BlockStagePane.createDockTab(path, this.conn, this.onSelect, onSave, {defaultShowPropertyList: false}),
      stageReadonly(this.props.root, path)
    );
  }

  private createDesignerTab(path: string, onSave?: () => void): TabData {
    const readonly = stageReadonly(this.props.root, path);
    const id = `designer:${path}`;
    return connectStageTab(
      createStageTab(
        {id, path, conn: this.conn, icon: <ContainerFilled />, onSave},
        <DesignerStage
          root={this.props.root}
          conn={this.conn}
          basePath={path}
          stageId={id}
          onSave={onSave}
          onOpenDataflow={() => this.showTab(this.createDataflowTab(path, onSave), id)}
        />
      ),
      readonly
    );
  }

  editorWindows = new EditorWindows(this.props.root, {
    fileHost: initialUrlParams().get('host') || undefined,
    staticStorage: !initialUrlParams().get('host'),
    project: this.props.files.project,
  });
  openEditor = (path?: string) =>
    this.editorWindows.open(path && this.props.root.queryValue(path) instanceof Flow ? path : undefined);
  closeEditors = () => this.editorWindows.close();
  componentDidMount() {
    window.addEventListener('beforeunload', this.closeEditors);
    if (this.props.initialFlow) this.recordRecent(this.props.initialFlow);
  }
  componentWillUnmount() {
    window.removeEventListener('beforeunload', this.closeEditors);
    this.closeEditors();
  }

  render() {
    const conn = this.conn;
    const {modal} = this.state;
    const appContent = (
      <AntdApp style={{height: '100%', backgroundColor: 'var(--ant-color-bg-layout)'}}>
        <StageConnectionContext.Provider value={conn}>
          <EditPolicyProvider conn={conn}>
            <FileVersionContext.Provider value={this.state.fileVersion}>
              <DesignerApp value={this.ticloContext} defaultLibrary={this.props.files?.project}>
                <DesignerHeader
                  language={this.lng}
                  onLanguageChange={this.switchLan}
                  openEditor={this.openEditor}
                  root={this.props.root}
                  conn={conn}
                  files={this.props.files}
                  host={this.props.host}
                  onFilesChange={this.onFilesChange}
                  onLibraryChange={this.props.onLibraryChange}
                  onLibraryUnload={this.props.onLibraryUnload}
                  onSetDefaultLibrary={this.props.onSetDefaultLibrary}
                  onOpen={this.openFlow}
                />
                <DockLayout
                  getPopupContainer={getDockPopupContainer}
                  defaultLayout={this.defaultDockLayout}
                  tabs={this.tabs}
                  sideColumns={sideColumns}
                  ref={this.getLayout}
                  groups={layoutGroups}
                  style={{position: 'absolute', left: 0, top: appHeaderHeight + 4, right: 0, bottom: 4}}
                />
                {modal}
              </DesignerApp>
            </FileVersionContext.Provider>
          </EditPolicyProvider>
        </StageConnectionContext.Provider>
      </AntdApp>
    );

    return (
      <AppTheme locale={this.lngConfig}>{strictMode ? <StrictMode>{appContent}</StrictMode> : appContent}</AppTheme>
    );
  }
}

function DesignerWorkspace({
  root,
  conn,
  initialFlow,
  files,
  host,
}: {
  root: Root;
  conn: ClientConnection;
  initialFlow?: string;
  files: {storage: ProjectFiles; project: string};
  host: string;
}) {
  const selection = useLibrarySelection(conn, files.project, initialFlow);
  return (
    <App
      key={selection.project}
      root={root}
      conn={conn}
      initialFlow={selection.initialFlow}
      files={{...files, project: selection.project}}
      host={host}
      onLibraryChange={selection.selectLibrary}
      onLibraryUnload={selection.unloadLibrary}
      onSetDefaultLibrary={selection.setDefaultLibrary}
    />
  );
}

(async () => {
  registerOAuth();
  await initEditor();

  await initAppI18n();

  const params = initialUrlParams();
  const host = params.get('host');
  const selected = pageFlowPath(params);
  const root = Root.instance;
  let initialFlow: string;
  let files: Props['files'];
  if (host) {
    const storage = new RemoteStorage({baseURL: host});
    const requestedLib = params.get('defaultLib') || undefined;
    const project = selected?.ref.library ?? requestedLib ?? '#root';
    files = {storage, project};
    await root.setStorage(storage);
    await root.start(
      selected
        ? {[project]: {flows: [selected.ref.name]}}
        : params.has('flow')
          ? {[project]: {flows: params.getAll('flow')}}
          : requestedLib
            ? {[project]: {}}
            : undefined
    );
    if (selected) initialFlow = selected.path;
    else {
      const firstFlow = (await root.listFlows(project)).find(({state}) => state !== 'unloaded');
      if (firstFlow) initialFlow = project === '#root' ? firstFlow.name : `+${project}.${firstFlow.name}`;
    }
  } else {
    const storage = new StaticStorage(new URL('./storage', location.href).href);
    const started = await startStaticDesigner(root, storage, params, selected);
    files = {storage, project: started.project};
    initialFlow = started.initialFlow;
  }

  const [server, client] = makeLocalConnection(
    root,
    true,
    {
      maxMessageSize: Infinity,
      maxValueSize: Infinity,
    },
    false
  );
  createRoot(document.getElementById('app')).render(
    <DesignerWorkspace root={root} conn={client} initialFlow={initialFlow} files={files} host={recentHostKey(host)} />
  );
})().catch((error) => {
  console.error(error);
  document.getElementById('app').textContent = `Failed to load designer: ${error.message}`;
});

(window as any).Logger = Logger;
