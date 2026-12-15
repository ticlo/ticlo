import fs from 'node:fs';
import {mkdir, readFile, rm, stat, writeFile} from 'node:fs/promises';
import type {IncomingMessage, ServerResponse} from 'node:http';
import path from 'node:path';

export const SHARED_TEST_PACKAGES = ['core'] as const;
export const BROWSER_TEST_PACKAGES = ['html', 'react', 'ui', 'chart', 'editor', 'designer'] as const;
export const NODE_TEST_PACKAGES = ['node', 'web-server', 'file-server', 'node-git'] as const;

export const ALL_BROWSER_TEST_PACKAGES = [...SHARED_TEST_PACKAGES, ...BROWSER_TEST_PACKAGES] as const;

export const NODE_TICLO_INCLUDES = [
  'packages/core/**/tests/**/*.ticlo',
  'packages/node/**/tests/**/*.ticlo',
  'packages/web-server/**/tests/**/*.ticlo',
  'packages/file-server/**/tests/**/*.ticlo',
  'packages/node-git/**/tests/**/*.ticlo',
  'connectors/**/tests/**/*.ticlo',
  'packages/**/tests/**/*.node.ticlo',
];

export const NODE_TICLO_EXCLUDES = ['**/tests/**/#*.ticlo', '**/tests/**/*.browser.ticlo'];

export const BROWSER_TICLO_INCLUDES = [
  'packages/core/**/tests/**/*.ticlo',
  'packages/html/**/tests/**/*.ticlo',
  'packages/react/**/tests/**/*.ticlo',
  'packages/ui/**/tests/**/*.ticlo',
  'packages/chart/**/tests/**/*.ticlo',
  'packages/editor/**/tests/**/*.ticlo',
  'packages/designer/**/tests/**/*.ticlo',
  'packages/**/tests/**/*.browser.ticlo',
];

export const BROWSER_TICLO_EXCLUDES = ['**/tests/**/#*.ticlo', '**/tests/**/*.node.ticlo'];

export type TicloTestTarget = 'node' | 'browser';

export interface DiscoveredTicloTest {
  testPath: string;
  virtualPath: string;
  relFile: string;
  absFile: string;
  pkg: string;
  env: 'shared' | 'node' | 'browser';
}

const SHARED_SET = new Set<string>(SHARED_TEST_PACKAGES);
const BROWSER_SET = new Set<string>(BROWSER_TEST_PACKAGES);
const NODE_SET = new Set<string>(NODE_TEST_PACKAGES);

function toPosix(p: string): string {
  return p.replaceAll('\\', '/');
}

export function classifyTicloTestFile(relFileInput: string, rootDir = ''): DiscoveredTicloTest | null {
  const relFile = toPosix(relFileInput).replace(/^\.\//, '');
  if (!relFile.endsWith('.ticlo')) return null;

  const parts = relFile.split('/');
  if (parts.length < 4) return null;
  const rootFolder = parts[0];
  if (rootFolder !== 'packages' && rootFolder !== 'connectors') return null;

  const pkg = parts[1];
  const fileName = parts[parts.length - 1];
  if (fileName.startsWith('#')) return null;

  // Locate '/tests/' directory segment
  const testsIndex = parts.indexOf('tests', 2);
  if (testsIndex < 2 || testsIndex >= parts.length - 1) return null;

  // Reject hidden/ignored directories
  for (let i = 2; i < parts.length - 1; ++i) {
    const seg = parts[i];
    if (seg === 'node_modules' || seg === 'i18n' || seg.startsWith('__') || seg.startsWith('.')) {
      return null;
    }
  }

  let env: 'shared' | 'node' | 'browser';
  if (fileName.endsWith('.node.ticlo')) {
    env = 'node';
  } else if (fileName.endsWith('.browser.ticlo')) {
    env = 'browser';
  } else if (rootFolder === 'connectors' || NODE_SET.has(pkg)) {
    env = 'node';
  } else if (SHARED_SET.has(pkg)) {
    env = 'shared';
  } else if (BROWSER_SET.has(pkg)) {
    env = 'browser';
  } else {
    return null;
  }

  const virtualFileName = fileName.endsWith('.node.ticlo')
    ? `${fileName.slice(0, -'.node.ticlo'.length)}.ticlo`
    : fileName.endsWith('.browser.ticlo')
      ? `${fileName.slice(0, -'.browser.ticlo'.length)}.ticlo`
      : fileName;
  const virtualParts = [pkg, ...parts.slice(2, testsIndex), ...parts.slice(testsIndex + 1, -1), virtualFileName];
  const virtualPath = virtualParts.join('/');
  const testPath = virtualPath.slice(0, -'.ticlo'.length).replaceAll('/', '.');

  return {
    testPath,
    virtualPath,
    relFile,
    absFile: rootDir ? path.resolve(rootDir, relFile) : relFile,
    pkg,
    env,
  };
}

export function matchesTicloTarget(test: DiscoveredTicloTest, target: TicloTestTarget): boolean {
  if (test.env === 'shared') return true;
  return test.env === target;
}

export function discoverTicloTests(rootDir: string, target: TicloTestTarget): DiscoveredTicloTest[] {
  const results: DiscoveredTicloTest[] = [];
  const scanRoots = ['packages', 'connectors'];

  const walk = (absDir: string, relDir: string) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(absDir, {withFileTypes: true});
    } catch {
      return;
    }
    for (const entry of entries) {
      if (
        entry.name === 'node_modules' ||
        entry.name === 'i18n' ||
        entry.name.startsWith('__') ||
        entry.name.startsWith('.')
      ) {
        continue;
      }
      const nextAbs = path.join(absDir, entry.name);
      const nextRel = relDir ? `${relDir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(nextAbs, nextRel);
      } else if (entry.isFile() && entry.name.endsWith('.ticlo')) {
        const classified = classifyTicloTestFile(nextRel, rootDir);
        if (classified && matchesTicloTarget(classified, target)) {
          results.push(classified);
        }
      }
    }
  };

  for (const base of scanRoots) {
    walk(path.join(rootDir, base), base);
  }
  results.sort((a, b) => a.virtualPath.localeCompare(b.virtualPath));
  return results;
}

export function validateVirtualPath(virtualRelPath: string): string[] {
  const normalized = toPosix(virtualRelPath).replace(/^\/+|\/+$/g, '');
  if (!normalized) return [];
  const parts = normalized.split('/');
  for (const part of parts) {
    if (!part || part === '.' || part === '..' || part.includes('\0')) {
      throw new Error(`Invalid virtual test path: ${virtualRelPath}`);
    }
  }
  return parts;
}

/**
 * Maps a virtual path under +unit-tests (e.g. `ui/button-basic.ticlo` or `core/functions/math/add.ticlo`)
 * to its repository source path under `<root>/packages/<pkg>/.../tests/...`.
 */
export function virtualPathToDiskPath(rootDir: string, virtualRelPath: string, isFolder = false): string {
  const parts = validateVirtualPath(virtualRelPath);
  if (parts.length === 0) {
    throw new Error(`Invalid virtual test path: ${virtualRelPath}`);
  }
  const pkg = parts[0];
  let pkgDir = path.join(rootDir, 'packages', pkg);
  if (!fs.existsSync(pkgDir)) {
    const connDir = path.join(rootDir, 'connectors', pkg);
    if (fs.existsSync(connDir)) {
      pkgDir = connDir;
    } else {
      throw new Error(`Unknown test package: ${pkg}`);
    }
  }

  const rest = parts.slice(1);
  if (rest.length === 0) {
    return path.join(pkgDir, 'tests');
  }

  const maxSourceSegments = isFolder ? rest.length : rest.length - 1;
  let splitIndex = 0;
  for (let i = 1; i <= maxSourceSegments; ++i) {
    const seg = rest[i - 1];
    if (seg === 'tests' || seg.startsWith('.') || seg.startsWith('__') || seg === 'node_modules') {
      break;
    }
    const candidate = path.join(pkgDir, ...rest.slice(0, i));
    if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
      splitIndex = i;
    } else {
      break;
    }
  }

  const diskPath = path.join(pkgDir, ...rest.slice(0, splitIndex), 'tests', ...rest.slice(splitIndex));
  if (!isFolder && diskPath.endsWith('.ticlo') && !fs.existsSync(diskPath)) {
    const browserVariant = `${diskPath.slice(0, -'.ticlo'.length)}.browser.ticlo`;
    if (fs.existsSync(browserVariant)) {
      return browserVariant;
    }
  }
  return diskPath;
}

async function writeStaticIndexes(dir: string) {
  const entries = fs.readdirSync(dir, {withFileTypes: true});
  const names: string[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    if (entry.isDirectory()) {
      names.push(`${entry.name}/`);
      await writeStaticIndexes(path.join(dir, entry.name));
    } else if (entry.isFile()) {
      names.push(entry.name);
    }
  }
  names.sort();
  await writeFile(path.join(dir, '.list.json'), JSON.stringify(names));
}

export async function extractBrowserUnitTests(rootDir: string, targetDir: string): Promise<number> {
  const tests = discoverTicloTests(rootDir, 'browser');
  await rm(targetDir, {recursive: true, force: true});
  await mkdir(targetDir, {recursive: true});

  for (const item of tests) {
    const dest = path.join(targetDir, item.virtualPath);
    await mkdir(path.dirname(dest), {recursive: true});
    const content = await readFile(item.absFile);
    await writeFile(dest, content);
  }
  await writeFile(path.join(targetDir, '.proj'), JSON.stringify({id: 'unit-tests', name: 'Unit Tests'}));
  await writeStaticIndexes(targetDir);
  return tests.length;
}

function readRequestBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function listVirtualDirectory(rootDir: string, relDir: string): string[] | null {
  const tests = discoverTicloTests(rootDir, 'browser');
  const entries = new Set<string>();

  if (!relDir) {
    for (const pkg of ALL_BROWSER_TEST_PACKAGES) {
      if (fs.existsSync(path.join(rootDir, 'packages', pkg))) {
        entries.add(`${pkg}/`);
      }
    }
    for (const t of tests) {
      entries.add(`${t.pkg}/`);
    }
    return [...entries].sort();
  }

  const prefix = `${relDir}/`;
  let foundAny = false;
  for (const t of tests) {
    if (t.virtualPath.startsWith(prefix)) {
      foundAny = true;
      const tail = t.virtualPath.slice(prefix.length);
      const slash = tail.indexOf('/');
      if (slash >= 0) {
        entries.add(`${tail.slice(0, slash)}/`);
      } else {
        entries.add(tail);
      }
    }
  }

  // Also expose empty package root or newly created test subdirs on disk
  try {
    const parts = validateVirtualPath(relDir);
    const pkg = parts[0];
    if (parts.length === 1 && (SHARED_SET.has(pkg) || BROWSER_SET.has(pkg))) {
      foundAny = fs.existsSync(path.join(rootDir, 'packages', pkg));
      // Include subpackages that have a tests/ directory (even if currently empty)
      const scanEmptyTests = (absDir: string, relSub: string) => {
        for (const entry of fs.readdirSync(absDir, {withFileTypes: true})) {
          if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name === 'node_modules') continue;
          if (entry.name === 'tests') {
            if (relSub) {
              const firstSeg = relSub.split('/')[0];
              entries.add(`${firstSeg}/`);
            } else {
              for (const child of fs.readdirSync(path.join(absDir, 'tests'), {withFileTypes: true})) {
                if (child.isDirectory() && !child.name.startsWith('.')) entries.add(`${child.name}/`);
              }
            }
          } else {
            scanEmptyTests(path.join(absDir, entry.name), relSub ? `${relSub}/${entry.name}` : entry.name);
          }
        }
      };
      if (foundAny) {
        scanEmptyTests(path.join(rootDir, 'packages', pkg), '');
      }
    } else {
      const diskDir = virtualPathToDiskPath(rootDir, relDir, true);
      if (fs.existsSync(diskDir) && fs.statSync(diskDir).isDirectory()) {
        foundAny = true;
        for (const child of fs.readdirSync(diskDir, {withFileTypes: true})) {
          if (child.name.startsWith('.') || child.name.startsWith('#')) continue;
          if (child.isDirectory()) entries.add(`${child.name}/`);
          else if (child.isFile() && child.name.endsWith('.ticlo') && !child.name.endsWith('.node.ticlo')) {
            entries.add(
              child.name.endsWith('.browser.ticlo')
                ? `${child.name.slice(0, -'.browser.ticlo'.length)}.ticlo`
                : child.name
            );
          }
        }
      }
    }
  } catch {
    // Ignore invalid dir probes
  }

  return foundAny ? [...entries].sort() : null;
}

function resolveWritableDiskPath(
  rootDir: string,
  relPath: string,
  isFolder: boolean
): {diskPath: string} | {error: string} {
  if (!isFolder && !relPath.includes('/')) {
    return {error: `Invalid unit-tests path: ${relPath}`};
  }
  if (relPath.split('/').some((seg) => !seg || seg.startsWith('#'))) {
    return {error: `Reserved path segment in unit-tests: ${relPath}`};
  }
  try {
    return {diskPath: virtualPathToDiskPath(rootDir, relPath, isFolder)};
  } catch (error) {
    return {error: error instanceof Error ? error.message : String(error)};
  }
}

export function createDevUnitTestsMiddleware(rootDir: string, staticStorageDir: string) {
  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      const pathname = decodeURIComponent(url.pathname);

      // Merge unit-tests/ into /proj/.list.json
      if (pathname === '/proj/.list.json' && (req.method === 'GET' || req.method === 'HEAD')) {
        const projDir = path.join(staticStorageDir, 'proj');
        const names = new Set<string>(['unit-tests/']);
        if (fs.existsSync(projDir)) {
          for (const entry of fs.readdirSync(projDir, {withFileTypes: true})) {
            if (entry.name.startsWith('.')) continue;
            if (entry.isDirectory() || entry.isSymbolicLink()) {
              names.add(`${entry.name}/`);
            } else if (entry.isFile()) {
              names.add(entry.name);
            }
          }
        }
        const body = JSON.stringify([...names].sort());
        res.writeHead(200, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'});
        res.end(req.method === 'HEAD' ? undefined : body);
        return;
      }

      if (pathname !== '/proj/unit-tests' && !pathname.startsWith('/proj/unit-tests/')) {
        next();
        return;
      }

      const relPath = pathname.slice('/proj/unit-tests'.length).replace(/^\/+/, '');

      if (req.method === 'GET' || req.method === 'HEAD') {
        if (relPath === '.proj') {
          const body = JSON.stringify({id: 'unit-tests', name: 'Unit Tests'});
          res.writeHead(200, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'});
          res.end(req.method === 'HEAD' ? undefined : body);
          return;
        }
        if (relPath === '.list.json' || relPath.endsWith('/.list.json')) {
          const relDir = relPath === '.list.json' ? '' : relPath.slice(0, -'/.list.json'.length);
          const list = listVirtualDirectory(rootDir, relDir);
          if (!list) {
            res.writeHead(404).end();
            return;
          }
          const body = JSON.stringify(list);
          res.writeHead(200, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'});
          res.end(req.method === 'HEAD' ? undefined : body);
          return;
        }
        if (
          !relPath.endsWith('.ticlo') ||
          !relPath.includes('/') ||
          relPath.split('/').some((seg) => seg.startsWith('#'))
        ) {
          res.writeHead(404).end();
          return;
        }
        try {
          const diskFile = virtualPathToDiskPath(rootDir, relPath, false);
          const data = await readFile(diskFile);
          const info = await stat(diskFile);
          res.writeHead(200, {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
            'ETag': `"${info.size}-${Math.trunc(info.mtimeMs)}"`,
          });
          res.end(req.method === 'HEAD' ? undefined : data);
        } catch {
          res.writeHead(404).end();
        }
        return;
      }

      if (req.method === 'PUT') {
        if (!relPath.endsWith('.ticlo')) {
          res.writeHead(400).end('Only .ticlo files can be written under unit-tests');
          return;
        }
        const resolved = resolveWritableDiskPath(rootDir, relPath, false);
        if ('error' in resolved) {
          res.writeHead(400).end(resolved.error);
          return;
        }
        const body = await readRequestBody(req);
        await mkdir(path.dirname(resolved.diskPath), {recursive: true});
        await writeFile(resolved.diskPath, body);
        const info = await stat(resolved.diskPath);
        res.writeHead(200, {ETag: `"${info.size}-${Math.trunc(info.mtimeMs)}"`});
        res.end();
        return;
      }

      if (req.method === 'POST') {
        if (url.searchParams.get('mkdir') === '1') {
          const resolved = resolveWritableDiskPath(rootDir, relPath, true);
          if ('error' in resolved) {
            res.writeHead(400).end(resolved.error);
            return;
          }
          await mkdir(resolved.diskPath, {recursive: true});
          res.writeHead(200).end();
          return;
        }
        res.writeHead(400).end();
        return;
      }

      if (req.method === 'DELETE') {
        const isTiclo = relPath.endsWith('.ticlo');
        const resolved = resolveWritableDiskPath(rootDir, relPath, !isTiclo);
        if ('error' in resolved) {
          res.writeHead(400).end(resolved.error);
          return;
        }
        await rm(resolved.diskPath, {recursive: !isTiclo, force: true});
        res.writeHead(200).end();
        return;
      }

      res.writeHead(405).end();
    } catch (error) {
      res.writeHead(500).end(error instanceof Error ? error.message : String(error));
    }
  };
}
