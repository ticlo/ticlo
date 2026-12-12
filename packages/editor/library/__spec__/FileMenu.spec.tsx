import React from 'react';
import {App as AntdApp} from 'antd';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {userEvent} from 'vitest/browser';
import {Root} from '@ticlo/core';
import {MemoryFlowStorage} from '@ticlo/core/block/MemoryFlowStorage.ts';
import type {ClientConn} from '@ticlo/core/connect/ClientConn.ts';
import {makeLocalConnection} from '@ticlo/core/connect/LocalConnection.ts';
import type {ProjectFiles} from '@ticlo/core/storage/FileAccess.ts';
import {shouldHappen} from '@ticlo/core/util/test-util.ts';
import {EditPolicyProvider} from '../../component/EditPolicyContext.tsx';
import {loadTemplate, removeLastTemplate} from '../../util/test-util.ts';
import {initEditor} from '../../index.ts';
import {AppTheme} from '../../../../app/AppHeader.tsx';
import {FileMenuHeader} from '../../../../app/FileMenu.tsx';
import {loadLibrarySelection} from '../../../../app/useLibrarySelection.ts';
import {recentHostKey, recentStorageKey, recordRecentFlow} from '../../../../app/recent-flows.ts';

let root: Root;
let storage: MemoryFlowStorage;
let client: ReturnType<typeof makeLocalConnection>[1];
const usedHostKeys: string[] = [];

function testHost(url: string) {
  const key = recentHostKey(url);
  usedHostKeys.push(key);
  return key;
}

beforeEach(async () => {
  await initEditor();
  root = new Root();
  storage = new MemoryFlowStorage();
  await storage.saveLibraryMetadata('main', {});
  await storage.saveLibraryMetadata('other', {});
  await storage.saveFlow(null, {'#is': ''}, '+main.saved');
  await storage.saveFlow(null, {'#is': ''}, '+main.second');
  await storage.saveFlow(null, {'#is': ''}, '+other.ext');
  await root.setStorage(storage);
  await root.start({main: {}});
  [, client] = makeLocalConnection(root, false);
});

afterEach(async () => {
  removeLastTemplate();
  for (const key of usedHostKeys.splice(0)) {
    localStorage.removeItem(recentStorageKey(key));
  }
  client.destroy();
  await root.stop({discardChanges: true});
  root.destroy();
});

function mount(host: string, conn: ClientConn = client) {
  const onOpen = vi.fn();
  const projectFiles = {
    getCapabilities: () => ({write: true, persistent: true}),
    listProjects: async () => [{id: 'main'}, {id: 'other'}],
  } as unknown as ProjectFiles;
  const select = vi.fn((name, options) => loadLibrarySelection(client, 'main', name, options));
  const setDefault = vi.fn(async (_name: string) => {});
  const [, element] = loadTemplate(
    <AppTheme locale={undefined}>
      <AntdApp>
        <EditPolicyProvider conn={conn}>
          <FileMenuHeader
            language="en"
            onLanguageChange={() => {}}
            root={root}
            conn={conn}
            files={{storage: projectFiles, project: 'main'}}
            host={host}
            onOpen={onOpen}
            onLibraryChange={select}
            onLibraryUnload={(name) => conn.unloadLibrary(name)}
            onSetDefaultLibrary={setDefault}
          />
        </EditPolicyProvider>
      </AntdApp>
    </AppTheme>,
    'editor'
  );
  return {element, onOpen};
}

function isVisible(el: HTMLElement) {
  if (!el.isConnected) return false;
  if (el.closest('.ant-dropdown-hidden, .ant-dropdown-menu-hidden, .ant-dropdown-menu-submenu-hidden')) return false;
  return el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
}

async function openFileMenu(element: HTMLElement) {
  const button = await shouldHappen(() =>
    [...element.querySelectorAll('button')].find((btn) => btn.textContent === 'File')
  );
  await userEvent.hover(button);
  return await shouldHappen(
    () =>
      [...document.querySelectorAll<HTMLElement>('.ant-dropdown-menu-submenu-title')].find(
        (item) => item.textContent?.includes('Open Recent') && isVisible(item)
      ),
    2000
  );
}

async function closeFileMenu(element: HTMLElement) {
  for (const target of document.querySelectorAll<HTMLElement>(
    '.ant-dropdown-menu-submenu-popup, .ant-dropdown-menu-submenu-title'
  )) {
    target.dispatchEvent(new MouseEvent('mouseout', {bubbles: true, relatedTarget: element}));
    target.dispatchEvent(new MouseEvent('mouseleave', {bubbles: false, relatedTarget: element}));
  }
  await userEvent.hover(element, {position: {x: 500, y: 500}});
  await shouldHappen(() => {
    const titles = [...document.querySelectorAll<HTMLElement>('.ant-dropdown-menu-submenu-title')].filter((item) =>
      item.textContent?.includes('Open Recent')
    );
    const popups = [...document.querySelectorAll<HTMLElement>('.ant-dropdown-menu-submenu-popup')];
    return titles.every((el) => !isVisible(el)) && popups.every((el) => !isVisible(el));
  }, 2000);
}

async function openRecentSubmenu(element: HTMLElement) {
  const title = await openFileMenu(element);
  const submenu = title.closest('.ant-dropdown-menu-submenu');
  if (submenu?.classList.contains('ant-dropdown-menu-submenu-disabled')) {
    return [];
  }
  title.dispatchEvent(new MouseEvent('mouseover', {bubbles: true}));
  title.dispatchEvent(new MouseEvent('mouseenter', {bubbles: true}));
  const list = await shouldHappen(() => {
    const popups = [...document.querySelectorAll<HTMLElement>('.ant-dropdown-menu-submenu-popup')];
    const visible = popups.find((popup) => isVisible(popup));
    const menu = visible?.querySelector<HTMLElement>('ul.ant-dropdown-menu');
    return menu && menu.querySelectorAll('.ant-dropdown-menu-item').length > 0 ? menu : null;
  }, 2000);
  return [...list.querySelectorAll('.ant-dropdown-menu-item')] as HTMLElement[];
}

it('disables Open Recent when there are no recent flows for open libraries', async () => {
  const host = testHost('http://localhost:9001');
  const {element} = mount(host);
  const title = await openFileMenu(element);
  expect(title.closest('.ant-dropdown-menu-submenu')?.classList.contains('ant-dropdown-menu-submenu-disabled')).toBe(
    true
  );
});

it('shows only .ticlo-backed flows for open libraries in MRU order and isolates by host', async () => {
  const hostA = testHost('http://localhost:9002');
  const hostB = testHost('http://localhost:9003');

  const flow = await root.loadFlow({library: 'main', kind: 'flow', name: 'saved'});
  flow.createBlock('childBlock');
  await root.loadFlow({library: 'main', kind: 'flow', name: 'second'});
  await root.enableLibrary('other');
  await root.loadFlow({library: 'other', kind: 'flow', name: 'ext'});

  recordRecentFlow(hostA, root, '+main.saved');
  recordRecentFlow(hostA, root, '#global');
  recordRecentFlow(hostA, root, '+main.saved.childBlock');
  recordRecentFlow(hostA, root, '+other.ext');
  recordRecentFlow(hostA, root, '+main.second');

  const {element} = mount(hostA);
  let items = await openRecentSubmenu(element);
  expect(items.map((item) => item.textContent)).toEqual(['+main.second', '+other.ext', '+main.saved']);
  await closeFileMenu(element);

  await root.unloadLibrary('other');
  items = await openRecentSubmenu(element);
  expect(items.map((item) => item.textContent)).toEqual(['+main.second', '+main.saved']);
  await closeFileMenu(element);

  await root.enableLibrary('other');
  items = await openRecentSubmenu(element);
  expect(items.map((item) => item.textContent)).toEqual(['+main.second', '+other.ext', '+main.saved']);
  await closeFileMenu(element);

  removeLastTemplate();
  const otherMount = mount(hostB);
  const titleB = await openFileMenu(otherMount.element);
  expect(titleB.closest('.ant-dropdown-menu-submenu')?.classList.contains('ant-dropdown-menu-submenu-disabled')).toBe(
    true
  );
});

it('loads an unloaded recent flow on click and respects readonly loadFlow policy', async () => {
  const host = testHost('http://localhost:9004');
  await root.loadFlow({library: 'main', kind: 'flow', name: 'saved'});
  await root.loadFlow({library: 'main', kind: 'flow', name: 'second'});
  recordRecentFlow(host, root, '+main.saved');
  recordRecentFlow(host, root, '+main.second');
  await root.unloadFlow({library: 'main', kind: 'flow', name: 'saved'});
  expect(root.getFlowState({library: 'main', kind: 'flow', name: 'saved'})).toBe('unloaded');

  const {element, onOpen} = mount(host);
  let items = await openRecentSubmenu(element);
  items.find((item) => item.textContent === '+main.saved').click();

  await shouldHappen(() => root.getFlowState({library: 'main', kind: 'flow', name: 'saved'}) === 'enabled');
  expect(onOpen).toHaveBeenCalledWith('+main.saved');

  removeLastTemplate();
  await root.unloadFlow({library: 'main', kind: 'flow', name: 'second'});
  const readonlyConn = client.withPolicy({readonly: true});
  const readonlyMount = mount(host, readonlyConn);
  items = await openRecentSubmenu(readonlyMount.element);
  items.find((item) => item.textContent === '+main.second').click();
  await shouldHappen(() =>
    document.querySelector('.ant-message-error')?.textContent?.includes('Opening this flow is not permitted.')
  );
  expect(root.getFlowState({library: 'main', kind: 'flow', name: 'second'})).toBe('unloaded');
  expect(readonlyMount.onOpen).not.toHaveBeenCalled();

  items = await openRecentSubmenu(readonlyMount.element);
  items.find((item) => item.textContent === '+main.saved').click();
  await shouldHappen(() => readonlyMount.onOpen.mock.calls.length === 1);
  expect(readonlyMount.onOpen).toHaveBeenCalledWith('+main.saved');
});
