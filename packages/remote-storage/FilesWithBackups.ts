import {
  FileAccessBase,
  StorageError,
  filePath,
  fileBytes,
  type FileEntry,
  type FilePayload,
  type FileReadResult,
  type FileRequest,
  type FileWriteOptions,
} from '@ticlo/core/storage/FileAccess.ts';
import {Logger} from '@ticlo/core/util/Logger.ts';
import {LocalFileBackups, type LocalFileBackup} from './LocalFileBackups.ts';

/** Overlays failed editor saves on the source files until a successful save or explicit discard. */
export abstract class FilesWithBackups extends FileAccessBase {
  private readonly listCache = new Map<string, FileEntry[]>();
  constructor(
    private readonly prefix: () => Promise<string>,
    private readonly backups: LocalFileBackups,
    private readonly changed: (path: string) => void,
    private readonly backupScope: () => Promise<string>
  ) {
    super();
  }
  protected async path(path: string) {
    filePath(path, true);
    return [await this.prefix(), path].filter(Boolean).join('/');
  }
  protected abstract readSource(fullPath: string, options?: FileRequest): Promise<Response>;
  protected abstract sourceInfo(fullPath: string, path: string, options?: FileRequest): Promise<FileEntry>;
  protected abstract listSource(prefix: string, path: string, options?: FileRequest): Promise<FileEntry[]>;
  protected abstract writeSource(fullPath: string, bytes: ArrayBuffer, options?: FileWriteOptions): Promise<Response>;
  protected revision(response: Response) {
    return response.headers.get('ETag') ?? undefined;
  }
  async getFile(path: string, options?: FileRequest): Promise<FileReadResult> {
    options?.signal?.throwIfAborted();
    const fullPath = await this.path(path);
    const backup = await this.backups.get(await this.backupScope(), fullPath);
    options?.signal?.throwIfAborted();
    if (backup) return {data: backup.data, revision: backup.revision, localBackup: true};
    const response = await this.readSource(fullPath, options);
    return {
      data: await response.arrayBuffer(),
      revision: this.revision(response),
      contentType: response.headers.get('Content-Type') ?? undefined,
    };
  }
  async getFileInfo(path: string, options?: FileRequest): Promise<FileEntry> {
    options?.signal?.throwIfAborted();
    const fullPath = await this.path(path);
    const scope = await this.backupScope();
    const backup = await this.backups.get(scope, fullPath);
    options?.signal?.throwIfAborted();
    if (backup) return this.backupEntry(backup, path);
    try {
      return await this.sourceInfo(fullPath, path, options);
    } catch (error) {
      options?.signal?.throwIfAborted();
      if ((await this.backups.list(scope)).some((item) => item.path.startsWith(`${fullPath}/`)))
        return {path, name: path.split('/').pop() ?? '', type: 'folder'};
      throw error;
    }
  }
  async listFiles(path: string, options?: FileRequest): Promise<FileEntry[]> {
    options?.signal?.throwIfAborted();
    filePath(path, true);
    const prefix = await this.prefix();
    const fullPath = path ? `${prefix}/${path}` : prefix;
    const backups = (await this.backups.list(await this.backupScope())).filter((backup) =>
      backup.path.startsWith(`${fullPath}/`)
    );
    options?.signal?.throwIfAborted();
    let entries: FileEntry[];
    try {
      entries = await this.listSource(prefix, path, options);
      this.listCache.set(path, entries);
    } catch (error) {
      options?.signal?.throwIfAborted();
      if (!backups.length) throw error;
      entries = this.listCache.get(path) ?? [];
    }
    if (!backups.length) return [...entries];
    const merged = new Map(entries.map((entry) => [entry.path, entry]));
    for (const backup of backups) {
      const relative = backup.path.slice(prefix.length + 1);
      const child = relative.slice(path ? path.length + 1 : 0).split('/')[0];
      const childPath = path ? `${path}/${child}` : child;
      if (relative === childPath)
        merged.set(childPath, {...merged.get(childPath), ...this.backupEntry(backup, childPath), gitStatus: undefined});
      else if (!merged.has(childPath)) merged.set(childPath, {path: childPath, name: child, type: 'folder'});
    }
    return [...merged.values()];
  }
  private backupEntry(backup: LocalFileBackup, path: string): FileEntry {
    return {
      path,
      name: path.split('/').pop() ?? '',
      type: 'file',
      size: backup.data.byteLength,
      modified: backup.modified,
      localBackup: true,
    };
  }
  async uploadFile(path: string, data: FilePayload, options?: FileWriteOptions) {
    filePath(path);
    options?.signal?.throwIfAborted();
    const bytes = await fileBytes(data);
    const fullPath = await this.path(path);
    const scope = options?.backupOnFailure ? await this.backupScope() : undefined;
    let response: Response;
    try {
      response = await this.writeSource(fullPath, bytes, options);
    } catch (error) {
      if (scope && !options?.signal?.aborted) {
        const reason = error instanceof StorageError ? error.code : 'io';
        try {
          const stored = await this.backups.put({
            scope,
            path: fullPath,
            data: bytes,
            revision: options.revision ?? undefined,
            modified: Date.now(),
          });
          if (stored) Logger.warn(() => `Remote save failed for ${path} (${reason}); local backup stored`);
          else Logger.error(() => `Remote save failed for ${path} (${reason}); local backup unavailable`);
        } catch (backupError) {
          Logger.error(() => `Remote save and local backup failed for ${path} (${reason})`);
          throw new StorageError('Remote save failed and the local backup could not be stored', 'io', {
            cause: new AggregateError([error, backupError]),
          });
        }
        this.changed(path);
      }
      throw error;
    }
    const revision = this.revision(response);
    if (scope && (await this.backups.delete(scope, fullPath, Logger.isEnabled(Logger.INFO)))) {
      Logger.info(() => `Remote save recovered for ${path}; local backup cleared`);
    }
    return {revision};
  }
  async discardLocalBackup(path: string) {
    await this.backups.delete(await this.backupScope(), await this.path(path));
    this.changed(path);
  }
  async discardProjectBackups(project: string) {
    const scope = await this.backupScope();
    const prefix = await this.path(project);
    for (const backup of await this.backups.list(scope)) {
      if (backup.path.startsWith(`${prefix}/`)) await this.backups.delete(scope, backup.path);
    }
  }
  async hasProjectBackups(project: string) {
    const prefix = `${await this.path(project)}/`;
    return this.backups.hasPrefix(await this.backupScope(), prefix);
  }
}
