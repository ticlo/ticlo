import React, {useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, ReactNode} from 'react';
import {splitPathName, type ClientConn} from '@ticlo/core/editor.ts';
import {ConfigProvider, theme} from 'antd';
import {DragLayerContext, WindowClassContext} from 'rc-dock';
import {
  TicloCurrentFlowContext,
  TicloDefaultLibraryContext,
  TicloI18NContext,
  TicloLayoutContext,
  TicloLayoutContextType,
  TicloStage,
  TicloStageCommand,
} from './LayoutContext.ts';

export interface TicloAppProps<Context extends TicloLayoutContext = TicloLayoutContext> {
  value: Context;
  defaultLibrary?: string;
  children?: ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

function useTicloContext(value: TicloLayoutContext) {
  const [registry, setRegistry] = useState(() => ({
    stages: new Map<string, TicloStage>(),
    activeId: null as string | null,
    currentPath: null as string | null,
  }));
  const registryRef = useRef(registry);
  const valueRef = useRef(value);
  valueRef.current = value;
  // Update the ref synchronously so focus and commands in the same event use the same stage.
  const updateRegistry = useCallback((update: (previous: typeof registry) => typeof registry) => {
    const next = update(registryRef.current);
    if (next === registryRef.current) return;
    registryRef.current = next;
    setRegistry(next);
  }, []);

  const registerStage = useCallback(
    (stage: TicloStage) => {
      updateRegistry((previous) => {
        if (previous.stages.get(stage.id) === stage) return previous;
        return {
          ...previous,
          stages: new Map(previous.stages).set(stage.id, stage),
          currentPath: previous.activeId === stage.id ? stage.basePath : previous.currentPath,
        };
      });
    },
    [updateRegistry]
  );

  const unregisterStage = useCallback(
    (id: string) => {
      updateRegistry((previous) => {
        if (!previous.stages.has(id)) return previous;
        const stages = new Map(previous.stages);
        stages.delete(id);
        return previous.activeId === id ? {stages, activeId: null, currentPath: null} : {...previous, stages};
      });
    },
    [updateRegistry]
  );

  const activateStage = useCallback(
    (id: string) => {
      const stage = registryRef.current.stages.get(id);
      updateRegistry((previous) =>
        previous.activeId === id ? previous : {...previous, activeId: id, currentPath: stage?.basePath ?? null}
      );
      if (stage) valueRef.current.onFlowFocus?.(stage.basePath);
    },
    [updateRegistry]
  );

  const runStageCommand = useCallback((...command: TicloStageCommand) => {
    const {stages, activeId} = registryRef.current;
    const stage = stages.get(activeId);
    if (command[0] === 'paste') return stage?.paste?.(command[1]) ?? false;
    return stage?.[command[0]]?.() ?? false;
  }, []);

  const activeStage = registry.stages.get(registry.activeId) ?? null;
  // Background stage snapshots stay in registryRef without notifying active-stage consumers.
  const currentFlow = useMemo(
    () => ({
      currentPath: registry.currentPath,
      activeStage,
      activateStage,
      runStageCommand,
      onFlowFocus: (path: string) => {
        updateRegistry((previous) => {
          if (previous.currentPath === path) return previous;
          const stage = [...previous.stages.values()].findLast((stage) => stage.basePath === path);
          return {...previous, currentPath: path, activeId: stage?.id ?? null};
        });
        valueRef.current.onFlowFocus?.(path);
      },
      onFlowClosed: (path: string) => {
        updateRegistry((previous) =>
          previous.currentPath === path ? {...previous, activeId: null, currentPath: null} : previous
        );
        valueRef.current.onFlowClosed?.(path);
      },
      registerStage,
      unregisterStage,
    }),
    [registry.currentPath, activeStage, activateStage, runStageCommand, updateRegistry, registerStage, unregisterStage]
  );

  const [destination, setDestination] = useState<{
    basePath: string;
    kind: string;
    path: string;
    conn: ClientConn;
  } | null>(null);

  const openParentLayer = useCallback((path: string, conn: ClientConn) => {
    const [parent, name] = splitPathName(path);
    const layer = name.startsWith('#-') ? splitPathName(parent)[0] : parent;
    const basePath = !layer || name.startsWith('~') ? path : layer;
    if (!valueRef.current.editFlow) return;
    setDestination({path, conn, kind: 'dataflow', basePath});
    valueRef.current.editFlow(basePath, undefined);
  }, []);

  const revealBlock = useCallback(
    (path: string, conn: ClientConn) => {
      setDestination(null);
      const {activeId, stages} = registryRef.current;
      const stage = stages.get(activeId);
      if (stage?.conn?.getBaseConn() === conn.getBaseConn() && stage.revealBlock?.(path)) return;
      const view = valueRef.current.getBlockView?.(path);
      if (view && (view.kind !== stage?.kind || view.basePath !== stage?.basePath)) {
        setDestination({path, conn, kind: view.kind, basePath: view.basePath});
        view.open();
      } else {
        openParentLayer(path, conn);
      }
    },
    [openParentLayer]
  );

  const matchesDestination = (stage: TicloStage) =>
    destination &&
    stage?.kind === destination.kind &&
    stage.basePath === destination.basePath &&
    stage.conn?.getBaseConn() === destination.conn.getBaseConn();
  // A destination tab may already be showing in another dock panel.
  const destinationStage =
    destination &&
    (matchesDestination(activeStage) ? activeStage : [...registry.stages.values()].find(matchesDestination));
  useEffect(() => {
    if (!destinationStage) return;
    const frame = requestAnimationFrame(() => {
      setDestination(null);
      activateStage(destinationStage.id);
      if (!destinationStage.revealBlock?.(destination.path) && destination.kind !== 'dataflow')
        openParentLayer(destination.path, destination.conn);
    });
    return () => cancelAnimationFrame(frame);
  }, [destination, destinationStage, activateStage, openParentLayer]);

  const wrappedLayoutContext: TicloLayoutContext = useMemo(
    () => ({
      ...value,
      ...currentFlow,
      revealBlock,
      editFlow: value.editFlow
        ? (path: string, onSave: () => void) => {
            value.editFlow(path, onSave);
            currentFlow.onFlowFocus(path);
          }
        : undefined,
      editWorker: value.editWorker
        ? (path: string, onSave: () => void) => {
            value.editWorker(path, onSave);
            currentFlow.onFlowFocus(path);
          }
        : undefined,
    }),
    [value, currentFlow, revealBlock]
  );

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      const isEditable =
        event.target instanceof HTMLElement &&
        event.target.closest('input, textarea, [contenteditable="true"], [contenteditable="plaintext-only"]') != null;
      const key = event.key.toLowerCase();
      let handled = false;

      switch (key) {
        case 's': {
          if (event.ctrlKey || event.metaKey) {
            handled = runStageCommand('save');
          }
          break;
        }
        case 'c': {
          if (!isEditable && (event.ctrlKey || event.metaKey)) {
            handled = runStageCommand('copy');
          }
          break;
        }
        case 'z': {
          if (!isEditable && (event.ctrlKey || event.metaKey) && event.shiftKey) {
            handled = runStageCommand('redo');
          } else if (!isEditable && (event.ctrlKey || event.metaKey)) {
            handled = runStageCommand('undo');
          }
          break;
        }
        case 'y': {
          if (!isEditable && (event.ctrlKey || event.metaKey)) {
            handled = runStageCommand('redo');
          }
          break;
        }
        case 'delete': {
          if (!isEditable) {
            handled = runStageCommand('deleteSelection');
          }
          break;
        }
      }

      if (handled) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    [runStageCommand]
  );

  const onPaste = useCallback(
    (event: React.ClipboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      const isEditable =
        event.target instanceof HTMLElement &&
        event.target.closest('input, textarea, [contenteditable="true"], [contenteditable="plaintext-only"]') != null;
      if (!isEditable && runStageCommand('paste', event)) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    [runStageCommand]
  );

  return {currentFlow, wrappedLayoutContext, onKeyDown, onPaste};
}

export function getDockPopupContainer(trigger: HTMLElement) {
  return trigger.closest<HTMLElement>('.ant-app') ?? trigger.ownerDocument.body;
}

export function TicloApp<Context extends TicloLayoutContext>({
  value,
  defaultLibrary = '#root',
  children,
  className = 'ticl-e-app',
  style,
}: TicloAppProps<Context>) {
  const {currentFlow, wrappedLayoutContext, onKeyDown, onPaste} = useTicloContext(value);
  const cssVar = useContext(ConfigProvider.ConfigContext).theme?.cssVar;
  const themeClass = typeof cssVar === 'object' ? cssVar.key : 'css-var-root';
  const {token} = theme.useToken();
  // DragDropDiv only needs the current theme when a drag starts. Keep its context stable.
  const dragTheme = useRef<{themeClass: string; fontFamily: string}>(null);
  useLayoutEffect(() => {
    dragTheme.current = {themeClass, fontFamily: token.fontFamily};
  }, [themeClass, token.fontFamily]);
  const initDragLayer = useCallback((layer: HTMLDivElement) => {
    const {themeClass, fontFamily} = dragTheme.current;
    layer.classList.add(themeClass);
    layer.style.fontFamily = fontFamily;
    layer.style.color = 'var(--ant-color-text)';
  }, []);
  const rootStyle: React.CSSProperties = useMemo(
    () => ({
      position: 'relative',
      width: '100%',
      height: '100%',
      ...style,
    }),
    [style]
  );

  return (
    <DragLayerContext.Provider value={initDragLayer}>
      <TicloI18NContext.Provider value={value}>
        <TicloCurrentFlowContext.Provider value={currentFlow}>
          <TicloLayoutContextType.Provider value={wrappedLayoutContext}>
            <div className={className} style={rootStyle} onKeyDown={onKeyDown} onPaste={onPaste}>
              <TicloDefaultLibraryContext.Provider value={defaultLibrary}>
                <WindowClassContext.Provider value={`ant-app ${themeClass}`}>{children}</WindowClassContext.Provider>
              </TicloDefaultLibraryContext.Provider>
            </div>
          </TicloLayoutContextType.Provider>
        </TicloCurrentFlowContext.Provider>
      </TicloI18NContext.Provider>
    </DragLayerContext.Provider>
  );
}
