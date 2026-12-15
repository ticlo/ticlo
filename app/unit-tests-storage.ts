import type {BlockProperty, DataMap} from '@ticlo/core';
import type {Flow, FlowLoader} from '@ticlo/core/block/Flow.ts';
import type {FlowStorage} from '@ticlo/core/block/Storage.ts';
import {FlowState} from '@ticlo/core/block/Flow.ts';
import {
  StorageError,
  filePath,
  type FileEntry,
  type FileRequest,
  type FileWriteOptions,
} from '@ticlo/core/storage/FileAccess.ts';
import {buildProjectFileUrl} from '@ticlo/core/storage/FilePath.ts';
import {FlowTestCase, FlowTestGroup} from '@ticlo/test';
import {BrowserStorage} from '@ticlo/remote-storage/BrowserStorage.ts';
import {FilesWithBackups} from '@ticlo/remote-storage/FilesWithBackups.ts';
import {LocalFileBackups} from '@ticlo/remote-storage/LocalFileBackups.ts';
import {StaticStorage} from '@ticlo/remote-storage';
import type {BrowserTestController} from './unit-tests-controller.ts';

function isUnitTestProjectPath(path: string): boolean {
  return path === 'unit-tests' || path.startsWith('unit-tests/');
}

class DevUnitTestFiles extends FilesWithBackups {
  constructor(
    private readonly baseURL: string,
    prefix: string,
    private readonly writableUnitTests: boolean,
    private readonly fileBackups: LocalFileBackups,
    private readonly onFileChanged: (path: string) => void
  ) {
    super(
      async () => prefix,
      fileBackups,
      onFileChanged,
      async () => `dev-unit-tests:${baseURL}`
    );
  }

  getCapabilities(path: string) {
    if (this.writableUnitTests && isUnitTestProjectPath(path)) {
      return {write: true, persistent: true};
    }
    return {write: false, persistent: false};
  }

  private url(fullPath: string) {
    filePath(fullPath, true);
    return `${this.baseURL.replace(/\/$/, '')}/${fullPath.split('/').map(encodeURIComponent).join('/')}`;
  }

  protected async readSource(fullPath: string, options: FileRequest = {}) {
    const response = await fetch(this.url(fullPath), {signal: options.signal});
    if (!response.ok) {
      throw new StorageError(`HTTP ${response.status}`, response.status === 404 ? 'not-found' : 'io');
    }
    return response;
  }

  protected async listSource(prefix: string, path: string, options?: FileRequest): Promise<FileEntry[]> {
    const data: unknown = await (
      await this.readSource(`${prefix}/${path ? path + '/' : ''}.list.json`, options)
    ).json();
    if (!Array.isArray(data)) throw new StorageError('Invalid directory index', 'io');
    return data.map((item: unknown) => {
      if (typeof item !== 'string') throw new StorageError('Invalid directory entry', 'io');
      const folder = item.endsWith('/');
      const name = folder ? item.slice(0, -1) : item;
      filePath(name);
      if (name.includes('/')) throw new StorageError('Invalid directory entry', 'invalid-path');
      return {name, path: path ? `${path}/${name}` : name, type: folder ? 'folder' : 'file'};
    });
  }

  protected async sourceInfo(_fullPath: string, path: string, options?: FileRequest): Promise<FileEntry> {
    filePath(path, true);
    if (!path) {
      await this.listFiles('', options);
      return {path: '', name: '', type: 'folder'};
    }
    const parent = path.slice(0, path.lastIndexOf('/') + 1).replace(/\/$/, '');
    const entry = (await this.listFiles(parent, options)).find((item) => item.path === path);
    if (!entry) throw new StorageError('File not found', 'not-found');
    return entry;
  }

  protected async writeSource(fullPath: string, bytes: ArrayBuffer, options?: FileWriteOptions): Promise<Response> {
    if (!this.writableUnitTests || !fullPath.startsWith('proj/unit-tests/')) {
      throw new StorageError('Static files are read-only', 'readonly');
    }
    const response = await fetch(this.url(fullPath), {
      method: 'PUT',
      headers: {'Content-Type': 'application/json'},
      body: bytes,
      signal: options?.signal,
    });
    if (!response.ok) {
      throw new StorageError(`HTTP ${response.status}`, response.status === 404 ? 'not-found' : 'io');
    }
    return response;
  }

  async createDirectory(path: string, options?: FileRequest): Promise<void> {
    filePath(path, true);
    if (!this.writableUnitTests || !isUnitTestProjectPath(path)) {
      throw new StorageError('Static files are read-only', 'readonly');
    }
    const fullPath = await this.path(path);
    const response = await fetch(`${this.url(fullPath)}?mkdir=1`, {
      method: 'POST',
      signal: options?.signal,
    });
    if (!response.ok) {
      throw new StorageError(`HTTP ${response.status}`, 'io');
    }
    this.onFileChanged(path);
  }

  async deleteFile(path: string, options?: FileWriteOptions): Promise<void> {
    filePath(path, true);
    if (!this.writableUnitTests || !path.startsWith('unit-tests/')) {
      throw new StorageError('Static files are read-only', 'readonly');
    }
    const fullPath = await this.path(path);
    const response = await fetch(this.url(fullPath), {
      method: 'DELETE',
      signal: options?.signal,
    });
    if (!response.ok && response.status !== 404) {
      throw new StorageError(`HTTP ${response.status}`, 'io');
    }
    const scope = `dev-unit-tests:${this.baseURL}`;
    await this.fileBackups.delete(scope, fullPath);
    this.onFileChanged(path);
  }
}

export class DevUnitTestStorage extends BrowserStorage {
  private readonly baseURL: string;

  constructor(baseURL: string) {
    const normalized = (typeof document === 'undefined' ? baseURL : new URL(baseURL, document.baseURI).href).replace(
      /\/$/,
      ''
    );
    const backups = new LocalFileBackups();
    const changed = (path: string) => this.fileChanged(path);
    super(
      new DevUnitTestFiles(normalized, 'proj', true, backups, changed),
      new DevUnitTestFiles(normalized, 'usr/guest', false, backups, changed),
      backups
    );
    this.baseURL = normalized;
  }

  override canWriteFlow(_key: string) {
    return true;
  }

  protected override resolveProjectFileUrl(storagePath: string) {
    return buildProjectFileUrl(this.baseURL, storagePath);
  }
}

function isUnitTestFlowKey(key: string): boolean {
  if (!key.startsWith('+unit-tests.')) return false;
  const sub = key.slice('+unit-tests.'.length);
  if (!sub || sub.startsWith(':') || sub === '#context') return false;
  return true;
}

export function createUnitTestStorage(
  baseURL: string,
  controller: BrowserTestController,
  options?: {writable?: boolean; timeoutMs?: number}
): BrowserStorage & FlowStorage {
  const timeoutMs = options?.timeoutMs ?? 5000;
  const storage: BrowserStorage = options?.writable ? new DevUnitTestStorage(baseURL) : new StaticStorage(baseURL);
  const baseGetFlowLoader = storage.getFlowLoader.bind(storage);

  storage.getFlowLoader = (key: string, prop?: BlockProperty): FlowLoader => {
    const baseLoader = baseGetFlowLoader(key, prop);
    if (!isUnitTestFlowKey(key)) {
      return baseLoader;
    }
    return {
      ...baseLoader,
      createFlow: (_path: string, p: BlockProperty) => {
        const testCase = new FlowTestCase(
          p._block,
          p,
          timeoutMs,
          p._block instanceof FlowTestGroup ? p._block : undefined
        );
        // Never run all tests concurrently at startup
        testCase.updateValue('#disabled', true);
        testCase.onStartRequested = (tc) => {
          void controller.runCase(tc);
        };
        return testCase;
      },
      onStateChange: (flow: Flow, state: FlowState) => {
        if (flow instanceof FlowTestCase) {
          controller.onFlowStateChange(flow, state);
        }
      },
    };
  };

  const storageWithFolders = storage as BrowserStorage & FlowStorage;
  storageWithFolders.getFolderLoader = (key: string, _prop?: BlockProperty): FlowLoader => {
    if (!key.startsWith('+unit-tests')) {
      return {};
    }
    return {
      createFolder: (_path: string, p: BlockProperty) => {
        const group = new FlowTestGroup(p._block, p, timeoutMs, p._block instanceof FlowTestGroup ? p._block : null);
        group.onStartRequested = (g) => {
          controller.runGroup(g);
        };
        return group;
      },
    };
  };

  return storage;
}
