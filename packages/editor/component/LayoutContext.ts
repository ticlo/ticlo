import React, {createContext} from 'react';
import {PropDesc, PropDispatcher, voidFunction, type ClientConn, type FileAccess, type ProjectFiles} from '@ticlo/core';
import type {ValueEditorProps} from '../property/value/ValueEditorBase.ts';

export interface TicloFilesAccess {
  storage: FileAccess & Partial<Pick<ProjectFiles, 'listProjects'>>;
  frontendStorage?: FileAccess & Partial<Pick<ProjectFiles, 'listProjects'>>;
  project: string;
}

export interface TicloStageCommands {
  save(): boolean;
  copy(): boolean;
  paste(event: React.ClipboardEvent): boolean;
  undo(): boolean;
  redo(): boolean;
  deleteSelection(): boolean;
}

export type TicloStageCommand =
  | [command: Exclude<keyof TicloStageCommands, 'paste'>]
  | [command: 'paste', event: React.ClipboardEvent];

export interface TicloSelection {
  paths: string[];
}

export interface TicloStage<Selection extends TicloSelection = TicloSelection> extends Partial<TicloStageCommands> {
  id: string;
  basePath: string;
  kind: string;
  conn?: ClientConn;
  funcModule?: string;
  functionTreeTags?: readonly string[];
  nodeTreeTags?: readonly string[];
  selection: Selection;
  select: (paths: string[]) => void;
  /** Select and scroll to a block shown on this canvas. */
  revealBlock?(path: string): boolean;
}

export interface TicloCurrentFlow<Stage extends TicloStage = TicloStage> {
  currentPath?: string | null;
  activeStage: Stage | null;
  activateStage: (id: string) => void;
  runStageCommand: (...command: TicloStageCommand) => boolean;
  onFlowFocus: (path: string) => void;
  onFlowClosed: (path: string) => void;
  registerStage: (stage: Stage) => void;
  unregisterStage: (id: string) => void;
}

export interface TicloLayoutContext<Stage extends TicloStage = TicloStage> extends Partial<TicloCurrentFlow<Stage>> {
  editFlow?(path: string, onSave: () => void): void;
  editWorker?(path: string, onSave: () => void): void;

  revealBlock?(path: string, conn: ClientConn): void;
  /** An alternate view that may render this block, such as a design page. */
  getBlockView?(path: string): {basePath: string; kind: string; open(): void} | undefined;

  editProperty?(paths: string[], propDesc: PropDesc, defaultValue?: any, mime?: string, readonly?: boolean): void;
  editValue?(value: unknown, desc: PropDesc, onChange?: (value: unknown) => void): void;
  editSchedule?(path: string, scheduleName?: string, index?: number, unbound?: boolean): void;
  editTable?(props: ValueEditorProps): void;
  manageDatabase?(conn: ClientConn, path: string): void;
  manageHistory?(conn: ClientConn, path: string): void;
  manageLiveSource?(conn: ClientConn, path: string): void;

  showObjectTree?(path: string, value: any, element: HTMLElement, source: any): void;
  closeObjectTree?(path: string, source: any): void;

  showModal?(model: React.ReactElement): void;

  getSelectedPaths?(): PropDispatcher<string[]>;
  getFiles?(): TicloFilesAccess | undefined;

  language?: string;
}

export const TicloCurrentFlowContext = createContext<TicloCurrentFlow>({
  activeStage: null,
  activateStage: voidFunction,
  runStageCommand: () => false,
  onFlowFocus: voidFunction,
  onFlowClosed: voidFunction,
  registerStage: voidFunction,
  unregisterStage: voidFunction,
});
export const TicloCurrentFlowConsumer = TicloCurrentFlowContext.Consumer;

export const TicloLayoutContextType = createContext<TicloLayoutContext>({
  activateStage: voidFunction,
  runStageCommand: () => false,
  onFlowFocus: voidFunction,
  onFlowClosed: voidFunction,
  registerStage: voidFunction,
  unregisterStage: voidFunction,
});
export const TicloLayoutContextConsumer = TicloLayoutContextType.Consumer;

export const TicloDefaultLibraryContext = createContext('#root');

// App-provided values change with language, independently of stage snapshots.
export const TicloI18NContext = createContext<TicloLayoutContext>({});
export const TicloI18NConsumer = TicloI18NContext.Consumer;
