import {
  StorageError,
  filePath,
  type FileEntry,
  type FileRequest,
  type FileWriteOptions,
} from '@ticlo/core/storage/FileAccess.ts';
import {buildProjectFileUrl} from '@ticlo/core/storage/FilePath.ts';
import {LocalFileBackups} from './LocalFileBackups.ts';
import {FilesWithBackups} from './FilesWithBackups.ts';
import {BrowserStorage} from './BrowserStorage.ts';

class StaticFiles extends FilesWithBackups {
  constructor(
    private readonly baseURL: string,
    prefix: string,
    backups: LocalFileBackups,
    changed: (path: string) => void
  ) {
    super(
      async () => prefix,
      backups,
      changed,
      async () => `static:${baseURL}`
    );
  }
  getCapabilities(_path: string) {
    return {write: false, persistent: false};
  }
  private url(path: string) {
    filePath(path, true);
    return `${this.baseURL.replace(/\/$/, '')}/${path.split('/').map(encodeURIComponent).join('/')}`;
  }
  protected async readSource(path: string, options: FileRequest = {}) {
    const response = await fetch(this.url(path), {signal: options.signal});
    if (!response.ok) throw new StorageError(`HTTP ${response.status}`, response.status === 404 ? 'not-found' : 'io');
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
    const entry = (await this.listFiles(parent, options)).find((entry) => entry.path === path);
    if (!entry) throw new StorageError('File not found', 'not-found');
    return entry;
  }
  protected async writeSource(): Promise<never> {
    throw new StorageError('Static files are read-only', 'readonly');
  }
  async createDirectory(_path: string, _options?: FileRequest): Promise<never> {
    throw new StorageError('Static files are read-only', 'readonly');
  }
  async deleteFile(_path: string, _options?: FileWriteOptions): Promise<never> {
    throw new StorageError('Static files are read-only', 'readonly');
  }
}

/** Static projects and the guest user are read-only. BrowserLocal is persisted in IndexedDB. */
export class StaticStorage extends BrowserStorage {
  private readonly baseURL: string;
  constructor(baseURL: string) {
    const normalized = (typeof document === 'undefined' ? baseURL : new URL(baseURL, document.baseURI).href).replace(
      /\/$/,
      ''
    );
    const backups = new LocalFileBackups();
    const changed = (path: string) => this.fileChanged(path);
    super(
      new StaticFiles(normalized, 'proj', backups, changed),
      new StaticFiles(normalized, 'usr/guest', backups, changed),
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
