import './browser-logging.ts';
import {registerOAuth} from '@ticlo/oauth/browser';
import './styles.ts';
import '@ticlo/designer/style/index.css';
import './AppHeader.scss';
import React, {StrictMode, useContext, useSyncExternalStore} from 'react';
import {App as AntdApp, Button, Space, Switch, Tag} from 'antd';
import {
  ContainerFilled,
  EditOutlined,
  ExperimentOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
} from '@ant-design/icons';
import {Block, Root, Flow, FlowFolder, Logger, PropDispatcher} from '@ticlo/core';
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
import '@ticlo/test/browser';
import {FlowTestCase} from '@ticlo/test';
import {TestViewer} from '@ticlo/test/browser';
import './sample-blocks.ts';
import {StageConnectionContext, connectStageTab} from './StageConnection.tsx';
import {EditorWindows} from './EditorWindows.ts';
import {fileFlowPath, pageFlowPath} from './flow-path.ts';
import {reloadDiscardedFileFlow, resetProjectFlows, unloadDeletedFileFlows} from './file-flow-lifecycle.ts';
import {useLibrarySelection} from './useLibrarySelection.ts';
import type {LibrarySelectionOptions} from '@ticlo/editor/library/LibrarySelectDialog.tsx';
import {createModuleAutoLoad} from './module-auto-load.ts';
import {initialUrlParams} from './url-state.ts';
import {usesDesignerStage} from './designer-flow.ts';
import {recentHostKey, recordRecentFlow} from './recent-flows.ts';
import {BrowserTestController, formatDisplayPath} from './unit-tests-controller.ts';
import {createUnitTestStorage} from './unit-tests-storage.ts';

const UNIT_TESTS_LIBRARY = 'unit-tests';
const FileVersionContext = React.createContext(0);
const strictMode = initialUrlParams().has('strictMode');

function UnitTestProperties({conn}: {conn: ClientConnection}) {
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

function UnitTestFiles({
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

function TestViewerPane({
  controller,
  onOpenFlow,
}: {
  controller: BrowserTestController;
  onOpenFlow: (path: string) => void;
}) {
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const statusColor =
    snapshot.status === 'passed'
      ? 'success'
      : snapshot.status === 'failed'
        ? 'error'
        : snapshot.status === 'running'
          ? 'processing'
          : 'default';

  const activeTitle = snapshot.activePath ? formatDisplayPath(snapshot.activePath) : 'None';

  return (
    <div style={{display: 'flex', flexDirection: 'column', width: '100%', height: '100%'}}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          padding: '6px 10px',
          borderBottom: '1px solid var(--ant-color-border-secondary, #f0f0f0)',
          flexShrink: 0,
        }}
      >
        <Space size={6} style={{minWidth: 0}}>
          <Tag color={statusColor}>{snapshot.status}</Tag>
          <span
            title={snapshot.activePath ?? undefined}
            style={{fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 240}}
          >
            {activeTitle}
          </span>
        </Space>
        <Space size={4}>
          {snapshot.activeCase && (
            <>
              <Button
                size="small"
                icon={<PlayCircleOutlined />}
                disabled={snapshot.running}
                onClick={() => void controller.runCase(snapshot.activeCase!)}
              >
                Run
              </Button>
              <Button size="small" onClick={() => onOpenFlow(snapshot.activeCase!.getFullPath())}>
                Open Flow
              </Button>
            </>
          )}
          <Button
            size="small"
            icon={<PauseCircleOutlined />}
            disabled={!snapshot.running}
            onClick={() => controller.stop()}
          >
            Stop
          </Button>
        </Space>
      </div>
      {snapshot.failures.length > 0 && (
        <div
          style={{
            maxHeight: 130,
            overflow: 'auto',
            padding: '6px 10px',
            backgroundColor: 'var(--ant-color-error-bg, #fff2f0)',
            borderBottom: '1px solid var(--ant-color-error-border, #ffccc7)',
            fontSize: 12,
            flexShrink: 0,
          }}
        >
          {snapshot.failures.map((item) => (
            <div key={item.flowPath} style={{marginBottom: 4}}>
              <a onClick={() => onOpenFlow(item.flowPath)} style={{fontWeight: 600, cursor: 'pointer'}}>
                {item.displayPath}
              </a>
              {item.failures.map((failure, index) => (
                <div key={`${failure.blockPath}-${index}`} style={{paddingLeft: 10, color: '#cf1322'}}>
                  [{failure.blockPath}] {failure.message}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
      <div style={{flex: 1, minHeight: 0, position: 'relative'}}>
        <TestViewer testCase={snapshot.activeCase} runKey={snapshot.runKey} />
      </div>
    </div>
  );
}

function UnitTestsHeader({
  language,
  onLanguageChange,
  openEditor,
  showTestViewer,
  root,
  conn,
  controller,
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
  showTestViewer: () => void;
  root: Root;
  conn: ClientConnection;
  controller: BrowserTestController;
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
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const {designMode, setDesignMode} = layout;
  const currentBlock = currentPath ? root.queryValue(currentPath) : null;
  const currentTestCase = currentBlock instanceof FlowTestCase ? currentBlock : null;

  const viewItems = [
    {
      key: 'test-viewer',
      icon: <ExperimentOutlined />,
      label: 'Test Viewer',
      onClick: showTestViewer,
    },
    {
      key: 'open-editor',
      icon: <EditOutlined />,
      label: t('Open Editor'),
      onClick: () => openEditor(currentPath ?? undefined),
    },
  ];

  const {passed, failed, total} = snapshot.progress;
  const summaryColor =
    failed > 0 ? 'error' : total > 0 && passed === total && !snapshot.running ? 'success' : 'default';
  const summaryText =
    total > 0
      ? failed > 0
        ? `${passed}/${total} passed, ${failed} failed`
        : `${passed}/${total} passed`
      : snapshot.running
        ? 'Running...'
        : 'Ready';

  const content = (
    <Space size={6}>
      <Button
        size="small"
        type="primary"
        icon={<PlayCircleOutlined />}
        disabled={snapshot.running}
        onClick={() => {
          showTestViewer();
          const folder = root.getValue(`+${UNIT_TESTS_LIBRARY}`);
          if (folder instanceof FlowFolder) {
            controller.runGroup(folder);
          }
        }}
      >
        Run All
      </Button>
      <Button
        size="small"
        icon={<PlayCircleOutlined />}
        disabled={snapshot.running || !currentTestCase}
        onClick={() => {
          if (currentTestCase) {
            showTestViewer();
            void controller.runCase(currentTestCase);
          }
        }}
      >
        Run Current
      </Button>
      <Button
        size="small"
        icon={<PauseCircleOutlined />}
        disabled={!snapshot.running}
        onClick={() => controller.stop()}
      >
        Stop
      </Button>
      <Tag color={summaryColor} style={{marginInlineEnd: 0}}>
        {summaryText}
      </Tag>
      <Button size="small" icon={<ExperimentOutlined />} onClick={showTestViewer}>
        Test Viewer
      </Button>
      <Switch checked={designMode} onChange={setDesignMode} checkedChildren="Design" unCheckedChildren="Preview" />
    </Space>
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
  controller: BrowserTestController;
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

class UnitTestsApp extends React.PureComponent<Props, State> {
  state: State = {fileVersion: 0};
  moduleAutoLoad = createModuleAutoLoad(this.props.root);
  get conn() {
    return this.props.conn;
  }
  defaultDockLayout: LayoutBase;
  tabs: TabDefinitions;
  constructor(props: Props) {
    super(props);
    const {conn, initialFlow, controller} = props;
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
        content: <UnitTestProperties conn={conn} />,
      },
      Outline: {
        group: 'tool',
        title: 'Outline',
        cached: true,
        content: <DesignerNodeTree />,
      },
      TestViewer: {
        group: 'tool',
        title: 'Test Viewer',
        cached: true,
        closable: true,
        content: <TestViewerPane controller={controller} onOpenFlow={this.openFlow} />,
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
            <UnitTestFiles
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
            size: 220,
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
      floatbox: {
        mode: 'float',
        children: [
          {
            id: 'test-viewer-panel',
            tabs: [{id: 'TestViewer'}],
            x: 420,
            y: 48,
            w: 520,
            h: 420,
            floatAnchor: {right: 24},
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

  showTestViewer = () => {
    if (!this.layout) return;
    const existing = this.layout.find('TestViewer') as TabData | undefined;
    if (existing) {
      this.layout.dockMove(existing, null, 'front');
      this.layout.updateTab('TestViewer', null, true);
      return;
    }
    const {width} = this.layout.getLayoutSize();
    const w = 520;
    const x = Math.max(24, (width || window.innerWidth) - w - 24);
    this.layout.dockMove({tabs: [{...this.tabs.TestViewer, id: 'TestViewer'}], x, y: 48, w, h: 420}, null, 'float');
  };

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
                <UnitTestsHeader
                  language={this.lng}
                  onLanguageChange={this.switchLan}
                  openEditor={this.openEditor}
                  showTestViewer={this.showTestViewer}
                  root={this.props.root}
                  conn={conn}
                  controller={this.props.controller}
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

function UnitTestsWorkspace({
  root,
  conn,
  controller,
  initialFlow,
  files,
  host,
}: {
  root: Root;
  conn: ClientConnection;
  controller: BrowserTestController;
  initialFlow?: string;
  files: {storage: ProjectFiles; project: string};
  host: string;
}) {
  const selection = useLibrarySelection(conn, files.project, initialFlow);
  return (
    <UnitTestsApp
      key={selection.project}
      root={root}
      conn={conn}
      controller={controller}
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
  const selected = pageFlowPath(params);
  const root = Root.instance;
  const controller = new BrowserTestController();
  const storage = createUnitTestStorage(new URL('./storage', location.href).href, controller, {
    writable: import.meta.env.DEV,
  });

  await root.setStorage(storage);
  await root.start({[UNIT_TESTS_LIBRARY]: {flows: ['**']}});

  let initialFlow = selected?.path;
  if (!initialFlow) {
    const flows = (await root.listFlows(UNIT_TESTS_LIBRARY)).filter(({state}) => state !== 'unloaded');
    const preferred = flows.find((f) => f.name === 'ui.button-basic') ?? flows[0];
    if (preferred) {
      initialFlow = `+${UNIT_TESTS_LIBRARY}.${preferred.name}`;
    }
  }

  const [_server, client] = makeLocalConnection(
    root,
    true,
    {
      maxMessageSize: Infinity,
      maxValueSize: Infinity,
    },
    false
  );
  createRoot(document.getElementById('app')).render(
    <UnitTestsWorkspace
      root={root}
      conn={client}
      controller={controller}
      initialFlow={initialFlow}
      files={{storage, project: UNIT_TESTS_LIBRARY}}
      host={recentHostKey(null)}
    />
  );
})().catch((error) => {
  console.error(error);
  document.getElementById('app').textContent = `Failed to load unit tests: ${error.message}`;
});

(window as any).Logger = Logger;
