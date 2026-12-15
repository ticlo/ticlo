import {Block, Flow, type FlowStorage, type Root, type StartOptions} from '@ticlo/core';
import {Library} from '@ticlo/core/block/Library.ts';
import {StorageError, type ProjectFiles} from '@ticlo/core/storage/FileAccess.ts';
import {metaKey} from '@ticlo/react/comp/Component.tsx';
import {BROWSER_LOCAL_LIBRARY} from '@ticlo/remote-storage';
import {isValidElement} from 'react';
import type {pageFlowPath} from './flow-path.ts';
import {designerData} from './sample-data/designer.ts';

export const STATIC_EXAMPLES_LIBRARY = 'examples';

export function isReactComponent(value: unknown): boolean {
  if (isValidElement(value)) return true;
  if (!(value instanceof Block)) return false;
  const id = value.getValue('#is');
  if (typeof id !== 'string' || !id) return false;
  const factory = Library.getFunctions(id, value._flow)?.listen(id, null)?.getValue();
  if (!factory) return false;
  if (factory.getMeta(metaKey)) return true;
  const tags = factory.desc?.tags;
  return Boolean(tags?.includes('react-comp') || tags?.includes('react-svg'));
}

export function usesDesignerStage(flow: unknown): boolean {
  if (!(flow instanceof Flow)) return false;
  const type = flow.getValue('#is');
  const main = flow.getValue('#main');
  if (type === 'flow:editor' || type === 'flow:worker') {
    return isReactComponent(main);
  }
  if (type !== 'flow:main' && type !== 'flow:test-case') return false;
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
