import type {Dirent} from 'node:fs';
import {copyFile, mkdir, readdir, readFile, realpath, stat, writeFile} from 'node:fs/promises';
import type {IncomingMessage, ServerResponse} from 'node:http';
import path from 'node:path';
import {lookUpMimeType} from '../packages/file-server/mimeTypes.ts';

interface StaticEntry {
  name: string;
  isDirectory: boolean;
}

interface LinkedRoot {
  linkPrefix: string;
  targetRoot: string;
}

async function staticEntries(directory: string): Promise<StaticEntry[]> {
  const entries = await readdir(directory, {withFileTypes: true});
  const result: StaticEntry[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.') && entry.name !== '.proj') continue;
    if (entry.isDirectory()) {
      result.push({name: entry.name, isDirectory: true});
    } else if (entry.isFile()) {
      result.push({name: entry.name, isDirectory: false});
    } else if (entry.isSymbolicLink() && !entry.name.startsWith('.')) {
      try {
        const info = await stat(path.join(directory, entry.name));
        if (info.isDirectory() || info.isFile()) {
          result.push({name: entry.name, isDirectory: info.isDirectory()});
        }
      } catch {
        // Ignore broken symlinks.
      }
    }
  }
  return result;
}

function directoryIndex(entries: StaticEntry[]) {
  return JSON.stringify(
    entries
      .filter(({name}) => name !== '.proj')
      .map((entry) => (entry.isDirectory ? `${entry.name}/` : entry.name))
      .sort()
  );
}

async function collectLinkedRoots(root: string): Promise<LinkedRoot[]> {
  const linked: LinkedRoot[] = [];
  const scanDirs = [root, path.join(root, 'proj')];
  for (const dir of scanDirs) {
    let entries: Dirent[];
    try {
      entries = await readdir(dir, {withFileTypes: true});
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isSymbolicLink() || entry.name.startsWith('.')) continue;
      const linkPrefix = path.join(dir, entry.name);
      try {
        const targetRoot = await realpath(linkPrefix);
        const info = await stat(targetRoot);
        if (info.isDirectory()) {
          linked.push({linkPrefix, targetRoot});
        }
      } catch {
        // Ignore broken symlinks.
      }
    }
  }
  return linked;
}

function isAllowedRealpath(entry: string, real: string, linkedRoots: LinkedRoot[]): boolean {
  if (real === entry) return true;
  for (const {linkPrefix, targetRoot} of linkedRoots) {
    if (entry === linkPrefix || entry.startsWith(linkPrefix + path.sep)) {
      const expected = path.join(targetRoot, path.relative(linkPrefix, entry));
      if (real === expected) return true;
    }
  }
  return false;
}

export async function copyStaticStorage(source: string, destination: string) {
  const entries = await staticEntries(source);
  await mkdir(destination, {recursive: true});
  await writeFile(path.join(destination, '.list.json'), directoryIndex(entries));
  for (const entry of entries) {
    const from = path.join(source, entry.name);
    const to = path.join(destination, entry.name);
    if (entry.isDirectory) await copyStaticStorage(from, to);
    else await copyFile(from, to);
  }
}

export async function serveStaticStorage(directory: string, generateIndexes = false) {
  const root = await realpath(directory);
  const linkedRoots = await collectLinkedRoots(root);
  return async (req: IncomingMessage, res: ServerResponse) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, {Allow: 'GET, HEAD'}).end();
      return;
    }
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      const file = path.resolve(root, `.${pathname}`);
      const relative = path.relative(root, file);
      const parts = relative.split(path.sep);
      const name = parts.pop();
      if (
        path.isAbsolute(relative) ||
        parts.some((part) => part.startsWith('.')) ||
        (name.startsWith('.') && name !== '.list.json' && name !== '.proj')
      ) {
        res.writeHead(404).end();
        return;
      }
      const isIndex = name === '.list.json';
      const indexDirectory = isIndex && generateIndexes ? path.dirname(file) : undefined;
      const entry = indexDirectory ?? file;
      const real = await realpath(entry);
      if (!isAllowedRealpath(entry, real, linkedRoots)) {
        res.writeHead(404).end();
        return;
      }
      const data = indexDirectory ? directoryIndex(await staticEntries(indexDirectory)) : await readFile(entry);
      const contentType =
        isIndex || name === '.proj' || name.endsWith('.ticlo') ? 'application/json' : lookUpMimeType(file);
      res.writeHead(200, {'Content-Type': contentType, 'Cache-Control': 'no-store'});
      res.end(req.method === 'HEAD' ? undefined : data);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      const missing = code === 'ENOENT' || code === 'EISDIR' || code === 'ENOTDIR';
      res.writeHead(error instanceof URIError ? 400 : missing ? 404 : 500).end();
    }
  };
}
