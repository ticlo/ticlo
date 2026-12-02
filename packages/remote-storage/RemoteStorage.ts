import {
  StorageError,
  assertWritable,
  filePath,
  projectId,
  type FileEntry,
  type FileReadResult,
  type FileRequest,
  type FileWriteOptions,
  type GitCommit,
  type GitInfo,
  type ProjectGit,
  type ProjectMetadata,
} from '@ticlo/core/storage/FileAccess.ts';
import {FilesWithBackups} from './FilesWithBackups.ts';
import {buildProjectFileUrl, fetchFileResult} from '@ticlo/core/storage/FilePath.ts';
import {BrowserStorage, isBrowserLocalPath} from './BrowserStorage.ts';
import {BROWSER_LOCAL_LIBRARY} from './LocalProjectFiles.ts';
import {LocalFileBackups} from './LocalFileBackups.ts';

export interface RemoteStorageOptions {
  baseURL: string;
  credentials?: RequestCredentials;
  headers?: HeadersInit;
  fetch?: typeof fetch;
}
export class RemoteFiles extends FilesWithBackups {
  constructor(
    private readonly options: RemoteStorageOptions,
    prefix: () => Promise<string>,
    backups: LocalFileBackups,
    changed: (path: string) => void,
    backupScope: () => Promise<string>
  ) {
    super(prefix, backups, changed, backupScope);
  }
  getCapabilities(_path: string) {
    return {write: true, persistent: true};
  }
  async request(
    operation: string,
    params: Record<string, string> = {},
    body?: BodyInit,
    options: FileWriteOptions = {}
  ) {
    options.signal?.throwIfAborted();
    const query = new URLSearchParams({op: operation, ...params});
    const headers = new Headers(this.options.headers);
    if (options.existsBehavior === 'fail') query.set('exists', 'fail');
    if (options.revision === null) headers.set('If-None-Match', '*');
    else if (options.revision !== undefined) headers.set('If-Match', options.revision);
    const write = ![
      'get',
      'list',
      'info',
      'listProj',
      'readProj',
      'user',
      'gitInfo',
      'gitHistory',
      'gitBranches',
    ].includes(operation);
    if (body !== undefined)
      headers.set(
        'Content-Type',
        ['gitCommit', 'updateProj'].includes(operation) ? 'application/json' : 'application/octet-stream'
      );
    const response = await (this.options.fetch ?? fetch)(`${this.options.baseURL.replace(/\/$/, '')}?${query}`, {
      method: write ? 'POST' : 'GET',
      body,
      headers,
      credentials: this.options.credentials,
      signal: options.signal,
    });
    if (!response.ok) {
      const message = await response.text();
      throw new StorageError(
        message || `HTTP ${response.status}`,
        response.status === 404
          ? 'not-found'
          : response.status === 409 || response.status === 412
            ? 'conflict'
            : response.status === 401 || response.status === 403
              ? 'permission-denied'
              : 'io'
      );
    }
    return response;
  }
  protected readSource(fullPath: string, options?: FileRequest) {
    return this.request('get', {path: fullPath}, undefined, options);
  }
  protected async sourceInfo(fullPath: string, path: string, options?: FileRequest): Promise<FileEntry> {
    const response = await this.request('info', {path: fullPath}, undefined, options);
    return {...(await response.json()), path};
  }
  protected async listSource(prefix: string, path: string, options?: FileRequest): Promise<FileEntry[]> {
    if (!path && (prefix === 'proj' || prefix === 'serv')) {
      const projects: {id: string}[] = await (
        await this.request('listProj', prefix === 'serv' ? {scope: 'serv'} : {}, undefined, options)
      ).json();
      return projects.map((project) => ({name: project.id, path: project.id, type: 'folder'}));
    }
    const fullPath = path ? `${prefix}/${path}` : prefix;
    const remote: FileEntry[] = await (await this.request('list', {path: fullPath}, undefined, options)).json();
    return remote.map((entry) => ({...entry, path: entry.path.slice(prefix.length + 1)}));
  }
  protected writeSource(fullPath: string, bytes: ArrayBuffer, options?: FileWriteOptions) {
    return this.request('upload', {path: fullPath}, bytes, options);
  }
  protected override revision(response: Response) {
    const revision = response.headers.get('ETag');
    if (!revision) throw new StorageError('Missing ETag in file response', 'io');
    return revision;
  }
  async createDirectory(path: string, options?: FileRequest) {
    assertWritable(this, path);
    await this.request('mkdir', {path: await this.path(path)}, undefined, options);
  }
  async deleteFile(path: string, options?: FileWriteOptions) {
    assertWritable(this, path);
    await this.request('delete', {path: await this.path(path)}, undefined, options);
  }
}

/** The server selects the current user; local project operations never contact it. */
export class RemoteStorage extends BrowserStorage implements ProjectGit {
  private readonly projectFiles: RemoteFiles;
  private readonly baseURL: string;
  private readonly customFetch?: typeof fetch;
  constructor(options: RemoteStorageOptions) {
    const backups = new LocalFileBackups();
    let getUserId: () => Promise<string>;
    const baseURL = options.baseURL.replace(/\/$/, '');
    const backupScope = async () => (typeof indexedDB === 'undefined' ? baseURL : `${baseURL}:${await getUserId()}`);
    const projects = new RemoteFiles(
      options,
      async () => 'proj',
      backups,
      (path) => this.fileChanged(path),
      backupScope
    );
    let user: Promise<string>;
    let knownUser: string;
    const userKey = `ticlo-file-user:${baseURL}`;
    getUserId = async () => {
      if (knownUser) return knownUser;
      try {
        user ??= projects
          .request('user')
          .then((response) => response.json())
          .then((info: {id: string}) => {
            filePath(info.id);
            if (info.id.includes('/')) throw new StorageError('Invalid user ID', 'invalid-path');
            return info.id;
          });
        knownUser = await user;
        try {
          localStorage.setItem(userKey, knownUser);
        } catch {}
        return knownUser;
      } catch (error) {
        user = undefined;
        if (error instanceof StorageError && error.code !== 'io') throw error;
        try {
          const cached = localStorage.getItem(userKey);
          if (cached) return cached;
        } catch {}
        throw error;
      }
    };
    const files = new RemoteFiles(
      options,
      async () => `usr/${await getUserId()}`,
      backups,
      (path) => this.fileChanged(path),
      backupScope
    );
    super(projects, files, backups);
    this.projectFiles = projects;
    this.baseURL = baseURL;
    this.customFetch = options.fetch;
  }

  protected override resolveProjectFileUrl(storagePath: string) {
    return buildProjectFileUrl(this.baseURL, storagePath);
  }

  protected override readUrlFile(url: string, options?: FileRequest): Promise<FileReadResult> {
    return fetchFileResult(url, {...options, fetch: this.customFetch});
  }

  async readProject(id: string, options?: FileRequest): Promise<ProjectMetadata> {
    projectId(id);
    if (id === BROWSER_LOCAL_LIBRARY) return super.readProject(id, options);
    return (await this.projectFiles.request('readProj', {id}, undefined, options)).json();
  }
  async createProject(id: string, metadata: Record<string, unknown> = {}): Promise<ProjectMetadata> {
    projectId(id);
    if (id === BROWSER_LOCAL_LIBRARY) return super.createProject(id, metadata);
    try {
      await this.getFileInfo(id);
    } catch (error) {
      if (!(error instanceof StorageError) || error.code !== 'not-found') throw error;
      const created = await (await this.projectFiles.request('createProj', {name: id})).json();
      const value = Object.keys(metadata).length ? await this.updateProject(created.id, metadata) : created;
      this.fileChanged(created.id);
      return value;
    }
    throw new StorageError('Project already exists', 'conflict');
  }
  async updateProject(id: string, metadata: Record<string, unknown>): Promise<ProjectMetadata> {
    projectId(id);
    if (id === BROWSER_LOCAL_LIBRARY) return super.updateProject(id, metadata);
    const previous = await this.readProject(id);
    const value = await (
      await this.projectFiles.request('updateProj', {id}, JSON.stringify({...previous, ...metadata, id}))
    ).json();
    this.fileChanged(`${id}/.proj`);
    return value;
  }
  async deleteProject(id: string) {
    projectId(id);
    if (id === BROWSER_LOCAL_LIBRARY) return super.deleteProject(id);
    await this.projectFiles.request('deleteProj', {id});
    this.fileChanged(id);
  }

  supportsGit(project: string) {
    return project !== BROWSER_LOCAL_LIBRARY;
  }
  private async gitRequest(
    operation: string,
    project: string,
    body?: string,
    options?: FileRequest,
    params: Record<string, string> = {}
  ) {
    try {
      return await this.projectFiles.request(operation, {id: project, ...params}, body, options);
    } catch (error) {
      if (error instanceof StorageError && /Operation requires POST|Unsupported op: git/.test(error.message)) {
        throw new StorageError('This file server does not support Git', 'io', {cause: error});
      }
      throw error;
    }
  }
  async getGitInfo(project: string, options?: FileRequest): Promise<GitInfo> {
    const info: GitInfo = await (await this.gitRequest('gitInfo', project, undefined, options)).json();
    if (info.initialized && !info.hasUncommittedChanges && (await this.projectFiles.hasProjectBackups(project))) {
      return {...info, hasUncommittedChanges: true};
    }
    return info;
  }
  async initGit(project: string, options?: FileRequest): Promise<GitInfo> {
    return (await this.gitRequest('gitInit', project, undefined, options)).json();
  }
  async commitGit(project: string, message: string, options?: FileRequest): Promise<GitCommit> {
    return (await this.gitRequest('gitCommit', project, JSON.stringify({message}), options)).json();
  }
  async getGitBranches(project: string, options?: FileRequest): Promise<string[]> {
    return (await this.gitRequest('gitBranches', project, undefined, options)).json();
  }
  async deleteGitBranch(project: string, branch: string, options?: FileRequest): Promise<void> {
    await this.gitRequest('gitDeleteBranch', project, undefined, options, {branch});
  }
  async getGitHistory(project: string, options?: FileRequest & {branch?: string}): Promise<GitCommit[]> {
    return (
      await this.gitRequest('gitHistory', project, undefined, options, options?.branch ? {branch: options.branch} : {})
    ).json();
  }
  async resetGitToCommit(project: string, commit: string, options?: FileRequest): Promise<{backupBranch: string}> {
    projectId(project);
    if (!this.supportsGit(project)) throw new StorageError('Git is not available for local files', 'readonly');
    const result = await (
      await this.projectFiles.request('gitReset', {id: project, commit}, undefined, options)
    ).json();
    await this.projectFiles.discardProjectBackups(project);
    this.fileChanged(project);
    return result;
  }
  async createProjectFromCommit(project: string, name: string, commit: string, options?: FileRequest) {
    projectId(project);
    if (!this.supportsGit(project)) throw new StorageError('Git is not available for local files', 'readonly');
    projectId(name);
    const created = await (
      await this.projectFiles.request('createProj', {name, template: project, commit}, undefined, options)
    ).json();
    this.fileChanged(created.id);
    return created as ProjectMetadata;
  }
  async restoreGitFile(path: string, options?: FileRequest): Promise<void> {
    filePath(path);
    if (isBrowserLocalPath(path)) throw new StorageError('Git is not available for local files', 'readonly');
    await this.projectFiles.request('gitRestore', {path: `proj/${path}`}, undefined, options);
    this.fileChanged(path);
  }
}
