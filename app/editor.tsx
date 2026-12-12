import './browser-logging.ts';
import './styles.ts';
import './AppHeader.scss';
import * as React from 'react';
import {App as AntdApp} from 'antd';
import {Block, DataMap, decode, encodeSorted, FunctionDesc, Flow, Root} from '@ticlo/core';
import {makeLocalConnection} from '@ticlo/core/connect/LocalConnection.ts';
import {data} from './sample-data/data.ts';
import reactData from './sample-data/react.ts';
import {initEditor, PropertyList, BlockStage, NodeTree, FileManager} from '@ticlo/editor';
import {DockLayout, type LayoutBase, type TabDefinitions} from 'rc-dock';
import {leftSideColumns, stageGroup, toolGroup, createLayoutActions} from './AppLayout.ts';
import {antdLocales, initAppI18n} from './AppI18n.tsx';
import {AppTheme, appHeaderHeight} from './AppHeader.tsx';
import {ClientConnection, type CompletedRequest} from '@ticlo/core/connect/ClientConnection.ts';
import {globalFunctions} from '@ticlo/core';
import {FunctionTree} from '@ticlo/editor/function-selector/FunctionTree.tsx';

import './sample-blocks.ts';
import {Logger} from '@ticlo/core/util/Logger.ts';
import {WorkerFunctionGen} from '@ticlo/core/worker/WorkerFunctionGen.ts';
import {BlockStagePane} from '@ticlo/editor/dock/block/BlockStagePane.tsx';
import {getDockPopupContainer, TicloApp} from '@ticlo/editor/component/TicloApp.tsx';
import {
  TicloCurrentFlowConsumer,
  TicloLayoutContext,
  type TicloFilesAccess,
} from '@ticlo/editor/component/LayoutContext.ts';
import {PropDispatcher} from '@ticlo/core/block/Dispatcher.ts';
import {PropertyListPane} from '@ticlo/editor/dock/property/PropertyListPane.tsx';
import {WsBrowserConnection} from '@ticlo/html/connect/WsBrowserConnection.ts';
import {FrameClientConnection} from '@ticlo/html/connect/FrameClientConnection.ts';
import {NodeTreePane} from '@ticlo/editor/dock/node-tree/NodeTreePane.tsx';

import '@ticlo/test';
import {FunctionSelect} from '@ticlo/editor/function-selector/FunctionSelect.tsx';

import i18next from 'i18next';

import {LocalizedLabel, t} from '@ticlo/editor/component/LocalizedLabel.tsx';
import {FlowTestCase} from '@ticlo/test/FlowTestCase.ts';
import {createRoot} from 'react-dom/client';
import {MixedBrowserConnection} from '@ticlo/html/connect/MixedBrowserConnection.ts';
import {Library} from '@ticlo/core/block/Library.ts';
import {initialUrlParams} from './url-state.ts';
import {requestCallbacks} from '@ticlo/editor/util/RequestCallbacks.ts';
import {flowRefFromPath} from '@ticlo/core/block/FlowRuntime.ts';
import {flowStoragePath} from '@ticlo/core/util/FlowStoragePath.ts';
import {libraryPath, libraryPrefix} from '@ticlo/core/util/LibraryMetadata.ts';
import {type FileAccess, type FileEntry, StorageError} from '@ticlo/core/storage/FileAccess.ts';
import {fileFlowPath} from './flow-path.ts';
import {editorHostUrls} from './editor-host.ts';
import {RemoteStorage, ScopedFileServerFiles, StaticStorage} from '@ticlo/remote-storage';
import {LibraryMenuHeader, type LibraryFiles} from './LibraryMenu.tsx';
import {useLibrarySelection} from './useLibrarySelection.ts';
import type {LibrarySelectionOptions} from '@ticlo/editor/library/LibrarySelectDialog.tsx';
import {EditPolicyProvider} from '@ticlo/editor/component/EditPolicyContext.tsx';

const layoutGroups = {
  main: stageGroup,
  tool: toolGroup,
};

interface Props {
  conn: ClientConnection;
  initialFlow?: string;
  files?: {storage: FileAccess & LibraryFiles; project: string};
  project: string;
  onLibraryChange: (name: string, options: LibrarySelectionOptions) => Promise<void>;
  onLibraryUnload: (name: string) => Promise<void>;
  onSetDefaultLibrary: (name: string) => Promise<void>;
}

const EditorFilesContext = React.createContext<Props['files']>(undefined);

interface State {
  modal?: React.ReactElement;
}

WorkerFunctionGen.registerType({'#is': ''}, {name: 'class1'}, '+WorkerEditor');

class App extends React.PureComponent<Props, State> {
  state: State = {};
  private onFlowRequestCompleted = (request: CompletedRequest) => {
    const {files} = this.props;
    if (!files) return;
    const {cmd} = request;
    if (
      cmd !== 'applyFlowChange' &&
      cmd !== 'addFlow' &&
      cmd !== 'addFlowFolder' &&
      cmd !== 'setAutoLoadFlow' &&
      cmd !== 'deleteBlock' &&
      !(cmd === 'deleteFunction' && typeof request.funcId === 'string' && request.funcId.startsWith('+')) &&
      !((cmd === 'enableFlow' || cmd === 'disableFlow') && request.persist)
    )
      return;
    if (cmd === 'applyFlowChange') {
      // A worker editor can save a function into a different flow than its own path.
      files.storage.notifyFileChange?.(files.project);
      return;
    }
    const path = cmd === 'deleteFunction' ? request.funcId : request.path;
    if (typeof path !== 'string') return;
    if (path === `+${files.project}`) {
      files.storage.notifyFileChange?.(files.project);
      return;
    }
    try {
      if (flowRefFromPath(path).library === files.project) files.storage.notifyFileChange?.(files.project);
    } catch {
      // Some valid block operations use a library root rather than a flow path.
    }
  };

  componentDidMount() {
    this.props.conn.completedRequests().listen(this.onFlowRequestCompleted);
  }

  componentWillUnmount() {
    this.props.conn.completedRequests().unlisten(this.onFlowRequestCompleted);
  }
  componentDidUpdate(previous: Props) {
    if (previous.project !== this.props.project) {
      const navigation = this.tabs.Navigation;
      this.layout?.updateTab(
        'Navigation',
        {
          ...navigation,
          content: React.cloneElement(navigation.content as React.ReactElement<{expandPaths: string[]}>, {
            expandPaths: [libraryPath(this.props.project)],
          }),
        },
        false
      );
    }
  }
  defaultDockLayout: LayoutBase;
  tabs: TabDefinitions;
  constructor(props: Props) {
    super(props);
    const {conn, initialFlow} = props;
    const initialTab = initialFlow
      ? this.createBlockEditorTab(initialFlow, () => this.saveFlow(initialFlow))
      : undefined;
    this.tabs = {
      Navigation: {
        group: 'tool',
        title: t('Navigation'),
        cached: true,
        content: (
          <NodeTreePane
            conn={conn}
            basePaths={['']}
            hideRoot={true}
            onSelect={this.onSelect}
            showMenu={true}
            showStoredFlows
            expandPaths={[libraryPath(props.project)]}
          />
        ),
      },
      Functions: {
        group: 'tool',
        title: t('Functions'),
        cached: true,
        content: (
          <TicloCurrentFlowConsumer>
            {({currentPath, activeStage}) => (
              <FunctionSelect
                conn={conn}
                funcModule={currentPath ? `${currentPath}.#module` : undefined}
                tags={activeStage?.functionTreeTags}
              />
            )}
          </TicloCurrentFlowConsumer>
        ),
      },
      Properties: {
        group: 'tool',
        title: t('Properties'),
        cached: true,
        content: <PropertyListPane conn={conn} />,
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
            <EditorFilesContext.Consumer>
              {(files) =>
                files && (
                  <FileManager
                    storage={files.storage}
                    project={files.project}
                    onOpen={this.openFile}
                    onFilesDeleted={this.onFilesDeleted}
                    onFileDiscarded={this.onFileDiscarded}
                    onProjectReset={this.onProjectReset}
                  />
                )
              }
            </EditorFilesContext.Consumer>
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
                activeId: 'Navigation',
                tabs: [{id: 'Navigation'}, ...(props.files ? [{id: 'Files'}] : [])],
              },
              {
                size: 300,
                tabs: [{id: 'Functions'}, {id: 'Properties'}],
              },
            ],
          },
          {
            size: 800,
            tabs: initialTab ? [initialTab] : [],
            id: 'main',
            panelLock: {panelStyle: 'main'},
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

  layout: DockLayout;
  getLayout = (layout: DockLayout) => {
    this.layout = layout;
  };

  /// implements TicloLayoutContext
  ticloContext: TicloLayoutContext = {
    language: this.lng,
    editFlow: (path: string, onSave: () => void) => {
      if (!this.layout.updateTab(`blockEditor:${path}`, null, true)) {
        this.layout.dockMove(this.createBlockEditorTab(path, onSave), 'main', 'middle');
      }
    },

    ...createLayoutActions(
      () => this.layout,
      () => this.props.conn
    ),
    getSelectedPaths: () => this.selectedPaths,
    getFiles: () => this.props.files,
    showModal: (modal: React.ReactElement) => this.setState({modal}),
  };

  openFile = async (entry: FileEntry) => {
    const target = fileFlowPath(this.props.files.project, entry.path);
    if (!target) throw new Error('Select a .ticlo file.');
    await this.props.conn.loadFlow(target.path);
    this.ticloContext.editFlow(target.path, () => this.saveFlow(target.path));
  };

  saveFlow = (path: string) => {
    this.props.conn.applyFlowChange(path, undefined, requestCallbacks);
  };

  onFilesDeleted = async (paths: string[]) => {
    for (const file of paths) {
      const target = fileFlowPath(this.props.files.project, file);
      if (!target) continue;
      await this.props.conn.unloadFlow(target.path, {discardChanges: true});
    }
  };

  onFileDiscarded = async (file: string) => {
    const target = fileFlowPath(this.props.files.project, file);
    if (!target || (await this.props.conn.getFlowState(target.path))?.state === 'unloaded') return;
    await this.props.conn.unloadFlow(target.path, {discardChanges: true});
    await this.props.conn.loadFlow(target.path);
  };

  onProjectReset = async () => {
    const {storage, project} = this.props.files;
    const {flows} = await this.props.conn.listLoadedFlows(project);
    for (const ref of flows) {
      const path = `${libraryPrefix(project)}${ref.kind === 'module' ? ':' : ''}${ref.name}`;
      const file = `${project}/${flowStoragePath(ref.kind === 'module' ? `:${ref.name}` : ref.name)}`;
      let exists = false;
      try {
        exists = (await storage.getFileInfo(file)).gitStatus !== 'deleted';
      } catch (error) {
        if (!(error instanceof StorageError && error.code === 'not-found')) throw error;
      }
      await this.props.conn.unloadFlow(path, {discardChanges: true});
      if (exists) await this.props.conn.loadFlow(path);
    }
  };

  selectedPaths: PropDispatcher<string[]> = new PropDispatcher();

  onSelect = (paths: string[], handled: boolean = false) => {
    if (!handled) {
      this.selectedPaths.updateValue(paths);
    }
  };

  createBlockEditorTab(path: string, onSave?: () => void) {
    const {conn} = this.props;
    return BlockStagePane.createDockTab(path, conn, this.onSelect, onSave);
  }

  render() {
    const {conn} = this.props;
    const {modal} = this.state;
    return (
      <AppTheme locale={this.lngConfig}>
        <AntdApp style={{height: '100%', backgroundColor: 'var(--ant-color-bg-layout)'}}>
          <EditPolicyProvider conn={conn}>
            <TicloApp value={this.ticloContext} defaultLibrary={this.props.project}>
              <EditorFilesContext.Provider value={this.props.files}>
                <LibraryMenuHeader
                  browserSecrets={Boolean(window.opener)}
                  language={this.lng}
                  onLanguageChange={this.switchLan}
                  conn={conn}
                  project={this.props.project}
                  storage={this.props.files?.storage}
                  onLibraryChange={this.props.onLibraryChange}
                  onLibraryUnload={this.props.onLibraryUnload}
                  onSetDefaultLibrary={this.props.onSetDefaultLibrary}
                />
                <DockLayout
                  getPopupContainer={getDockPopupContainer}
                  defaultLayout={this.defaultDockLayout}
                  tabs={this.tabs}
                  sideColumns={leftSideColumns}
                  ref={this.getLayout}
                  groups={layoutGroups}
                  style={{position: 'absolute', left: 0, top: appHeaderHeight + 4, right: 4, bottom: 4}}
                />
                {modal}
              </EditorFilesContext.Provider>
            </TicloApp>
          </EditPolicyProvider>
        </AntdApp>
      </AppTheme>
    );
  }
}

function EditorWorkspace({
  conn,
  project,
  initialFlow,
  files,
}: Pick<Props, 'conn' | 'project' | 'initialFlow' | 'files'>) {
  const selection = useLibrarySelection(conn, project, initialFlow);
  return (
    <App
      conn={conn}
      project={selection.project}
      initialFlow={selection.initialFlow}
      files={files && {...files, project: selection.project}}
      onLibraryChange={selection.selectLibrary}
      onLibraryUnload={selection.unloadLibrary}
      onSetDefaultLibrary={selection.setDefaultLibrary}
    />
  );
}

(async () => {
  await initEditor();
  await initAppI18n();

  const params = initialUrlParams();
  const initialFlow = params.get('flow') || undefined;
  const project = params.get('defaultLib') || (initialFlow ? flowRefFromPath(initialFlow).library : '#root');
  const host = window.opener ? undefined : editorHostUrls(params.get('host'));
  const client = window.opener
    ? new FrameClientConnection(window.opener) // used by server-window.html
    : new MixedBrowserConnection(host.runtimeUrl);
  const fileHost = params.get('fileHost');
  let files: TicloFilesAccess | undefined = fileHost
    ? {storage: new RemoteStorage({baseURL: fileHost}), project}
    : params.get('storage') === 'static'
      ? {storage: new StaticStorage(new URL('./storage', location.href).href), project}
      : host?.fileUrl
        ? {
            storage: new ScopedFileServerFiles(host.fileUrl, 'serv'),
            frontendStorage: new ScopedFileServerFiles(host.fileUrl, 'proj'),
            project,
          }
        : undefined;
  if (files) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    const probe = <T,>(promise: Promise<T>) =>
      Promise.race([
        promise,
        new Promise<never>((_, reject) =>
          controller.signal.addEventListener('abort', () => reject(controller.signal.reason), {once: true})
        ),
      ]);
    try {
      const projects = await probe(files.storage.listProjects!({signal: controller.signal}));
      if (!Array.isArray(projects)) throw new Error('Invalid file catalog');
      if (files.frontendStorage) {
        try {
          const frontendProjects = await probe(files.frontendStorage.listProjects!({signal: controller.signal}));
          if (!Array.isArray(frontendProjects)) throw new Error('Invalid frontend file catalog');
        } catch {
          void (files.frontendStorage as ScopedFileServerFiles).close().catch(() => {});
          files = {storage: files.storage, project: files.project};
        }
      }
    } catch {
      void (files.storage as {close?: () => Promise<void>}).close?.().catch(() => {});
      void (files.frontendStorage as {close?: () => Promise<void>} | undefined)?.close?.().catch(() => {});
      files = undefined;
    } finally {
      clearTimeout(timeout);
    }
  }
  createRoot(document.getElementById('app')).render(
    <EditorWorkspace conn={client} project={project} initialFlow={initialFlow} files={files} />
  );
})();

(window as any).Logger = Logger;
