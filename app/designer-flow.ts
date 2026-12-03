import {Block, Flow, type FlowStorage, type Root, type StartOptions} from '@ticlo/core';
import {StorageError, type ProjectFiles} from '@ticlo/core/storage/FileAccess.ts';
import {BROWSER_LOCAL_LIBRARY} from '@ticlo/remote-storage';
import {isValidElement} from 'react';
import type {pageFlowPath} from './flow-path.ts';
import {designerData} from './sample-data/designer.ts';

export const STATIC_EXAMPLES_LIBRARY = 'examples';

export function usesDesignerStage(flow: unknown): boolean {
  if (!(flow instanceof Flow)) return false;
  const type = flow.getValue('#is');
  if (type !== 'flow:main' && type !== 'flow:worker') return false;
  const main = flow.getValue('#main');
  if (main instanceof Block || isValidElement(main)) return true;
  if (main != null) return false;
  return !flow.findFirst((_, value, prop) => (value instanceof Block && value._prop === prop ? true : undefined));
}

async function hasStaticLibrary(storage: Pick<ProjectFiles, 'getFileInfo'>, library: string): Promise<boolean> {
  try {
    const info = await storage.getFileInfo(library);
    return info.type === 'folder';
  } catch (error) {
    if (error instanceof StorageError && error.code === 'not-found') return false;
    throw error;
  }
}

export async function startStaticDesigner(
  root: Root,
  storage: FlowStorage & Pick<ProjectFiles, 'getFileInfo'>,
  params: URLSearchParams,
  selected: ReturnType<typeof pageFlowPath>
): Promise<{project: string; initialFlow?: string}> {
  const requestedProject = params.get('defaultLib') || undefined;
  const project = selected?.ref.library ?? requestedProject ?? BROWSER_LOCAL_LIBRARY;
  const example = `+${BROWSER_LOCAL_LIBRARY}.designer-example`;
  await root.setStorage(storage);

  const includeExamples =
    project === STATIC_EXAMPLES_LIBRARY || (await hasStaticLibrary(storage, STATIC_EXAMPLES_LIBRARY));
  const startOptions: StartOptions = {
    [BROWSER_LOCAL_LIBRARY]: {},
    ...(includeExamples ? {[STATIC_EXAMPLES_LIBRARY]: {}} : {}),
  };

  if (selected) {
    const sample =
      selected.path === example &&
      !(await root.listFlows(BROWSER_LOCAL_LIBRARY)).some(({name}) => name === 'designer-example');
    startOptions[selected.ref.library] = {flows: sample ? [] : [selected.ref.name]};
    await root.start(startOptions);
    if (sample) root.addFlow(selected.path, designerData);
    return {project, initialFlow: selected.path};
  }

  startOptions[project] = requestedProject ? {} : {flows: ['**']};
  await root.start(startOptions);
  if (project === BROWSER_LOCAL_LIBRARY && !requestedProject) {
    if (!(root.queryValue(example) instanceof Flow)) {
      root.addFlow(example, designerData);
    }
    return {project, initialFlow: params.get('flow') || example};
  }
  return {project};
}
