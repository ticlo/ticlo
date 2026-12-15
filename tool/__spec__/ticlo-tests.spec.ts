import fs from 'node:fs';
import {EventEmitter} from 'node:events';
import {mkdtemp, mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type {IncomingMessage, ServerResponse} from 'node:http';
import {afterEach, describe, expect, it} from 'vitest';
import {
  classifyTicloTestFile,
  createDevUnitTestsMiddleware,
  discoverTicloTests,
  extractBrowserUnitTests,
  matchesTicloTarget,
  virtualPathToDiskPath,
} from '../ticlo-tests.ts';

function invokeMiddleware(
  middleware: ReturnType<typeof createDevUnitTestsMiddleware>,
  method: string,
  url: string,
  body?: string
): Promise<{status: number; headers: Record<string, string>; body: string; passedNext: boolean}> {
  return new Promise((resolve) => {
    const req = new EventEmitter() as IncomingMessage & EventEmitter;
    req.method = method;
    req.url = url;
    req.headers = {};

    let status = 200;
    let resHeaders: Record<string, string> = {};
    const chunks: Buffer[] = [];
    let passedNext = false;

    const res = {
      writeHead(code: number, headers?: Record<string, string>) {
        status = code;
        if (headers) {
          resHeaders = headers;
        }
        return this;
      },
      end(chunk?: unknown) {
        if (chunk !== undefined && chunk !== null) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        }
        resolve({status, headers: resHeaders, body: Buffer.concat(chunks).toString('utf8'), passedNext});
      },
    } as unknown as ServerResponse;

    void middleware(req, res, () => {
      passedNext = true;
      resolve({status: 0, headers: {}, body: '', passedNext: true});
    });

    queueMicrotask(() => {
      if (body !== undefined) {
        req.emit('data', Buffer.from(body));
      }
      req.emit('end');
    });
  });
}

describe('ticlo-tests tooling', () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (tempDirs.length > 0) {
      await rm(tempDirs.pop()!, {recursive: true, force: true});
    }
  });

  it('classifies shared, node, browser, and variant .ticlo files accurately', () => {
    const shared = classifyTicloTestFile('packages/core/functions/math/tests/arithmetic.ticlo', '/repo');
    expect(shared).toMatchObject({
      testPath: 'core.functions.math.arithmetic',
      virtualPath: 'core/functions/math/arithmetic.ticlo',
      pkg: 'core',
      env: 'shared',
    });
    expect(matchesTicloTarget(shared!, 'node')).toBe(true);
    expect(matchesTicloTarget(shared!, 'browser')).toBe(true);

    const nodeOnly = classifyTicloTestFile('packages/core/functions/date/tests/modify-date-local.node.ticlo', '/repo');
    expect(nodeOnly).toMatchObject({
      testPath: 'core.functions.date.modify-date-local',
      virtualPath: 'core/functions/date/modify-date-local.ticlo',
      env: 'node',
    });
    expect(matchesTicloTarget(nodeOnly!, 'node')).toBe(true);
    expect(matchesTicloTarget(nodeOnly!, 'browser')).toBe(false);

    const browserOnly = classifyTicloTestFile('packages/ui/tests/button-basic.ticlo', '/repo');
    expect(browserOnly).toMatchObject({
      testPath: 'ui.button-basic',
      virtualPath: 'ui/button-basic.ticlo',
      env: 'browser',
    });
    expect(matchesTicloTarget(browserOnly!, 'node')).toBe(false);
    expect(matchesTicloTarget(browserOnly!, 'browser')).toBe(true);

    const browserVariant = classifyTicloTestFile('packages/core/tests/dom-only.browser.ticlo', '/repo');
    expect(browserVariant).toMatchObject({
      testPath: 'core.dom-only',
      virtualPath: 'core/dom-only.ticlo',
      env: 'browser',
    });

    expect(classifyTicloTestFile('packages/core/tests/#shared.ticlo', '/repo')).toBeNull();
    expect(classifyTicloTestFile('packages/web-server/tests/basic.ticlo', '/repo')?.env).toBe('node');
  });

  it('maps virtual paths to source disk paths and handles nested folders and .browser.ticlo', async () => {
    const tmp = await mkdtemp(path.join(os.tmpdir(), 'ticlo-tests-map-'));
    tempDirs.push(tmp);
    await mkdir(path.join(tmp, 'packages/core/functions/math/tests/nested'), {recursive: true});
    await mkdir(path.join(tmp, 'packages/ui/tests'), {recursive: true});
    await writeFile(path.join(tmp, 'packages/ui/tests/modal.browser.ticlo'), '{}');

    expect(virtualPathToDiskPath(tmp, 'core/functions/math/nested/sub.ticlo')).toBe(
      path.join(tmp, 'packages/core/functions/math/tests/nested/sub.ticlo')
    );
    expect(virtualPathToDiskPath(tmp, 'ui/button-basic.ticlo')).toBe(
      path.join(tmp, 'packages/ui/tests/button-basic.ticlo')
    );
    expect(virtualPathToDiskPath(tmp, 'ui/modal.ticlo')).toBe(path.join(tmp, 'packages/ui/tests/modal.browser.ticlo'));
    expect(() => virtualPathToDiskPath(tmp, '../escape.ticlo')).toThrow();
    expect(() => virtualPathToDiskPath(tmp, 'unknown-pkg/a.ticlo')).toThrow();
  });

  it('extracts browser tests with .proj and .list.json while excluding node-only tests', async () => {
    const repo = await mkdtemp(path.join(os.tmpdir(), 'ticlo-tests-extract-'));
    tempDirs.push(repo);
    await mkdir(path.join(repo, 'packages/core/functions/date/tests'), {recursive: true});
    await mkdir(path.join(repo, 'packages/web-server/tests'), {recursive: true});
    await mkdir(path.join(repo, 'packages/ui/tests'), {recursive: true});

    await writeFile(path.join(repo, 'packages/core/functions/date/tests/parse-date.ticlo'), '{"#is":""}');
    await writeFile(path.join(repo, 'packages/core/functions/date/tests/modify-date-local.node.ticlo'), '{"#is":""}');
    await writeFile(path.join(repo, 'packages/web-server/tests/basic.ticlo'), '{"#is":""}');
    await writeFile(path.join(repo, 'packages/ui/tests/button.ticlo'), '{"#is":""}');

    const discovered = discoverTicloTests(repo, 'browser');
    expect(discovered.map((d) => d.virtualPath)).toEqual(['core/functions/date/parse-date.ticlo', 'ui/button.ticlo']);

    const outDir = path.join(repo, 'out/unit-tests');
    const count = await extractBrowserUnitTests(repo, outDir);
    expect(count).toBe(2);
    expect(JSON.parse(await readFile(path.join(outDir, '.proj'), 'utf8'))).toEqual({
      id: 'unit-tests',
      name: 'Unit Tests',
    });
    expect(JSON.parse(await readFile(path.join(outDir, '.list.json'), 'utf8'))).toEqual(['core/', 'ui/']);
    expect(fs.existsSync(path.join(outDir, 'core/functions/date/parse-date.ticlo'))).toBe(true);
    expect(fs.existsSync(path.join(outDir, 'core/functions/date/modify-date-local.ticlo'))).toBe(false);
    expect(fs.existsSync(path.join(outDir, 'web-server'))).toBe(false);
  });

  it('serves virtual directory listings and CRUD operations via dev middleware', async () => {
    const repo = await mkdtemp(path.join(os.tmpdir(), 'ticlo-tests-dev-'));
    tempDirs.push(repo);
    const staticProj = path.join(repo, 'static/proj');
    await mkdir(path.join(staticProj, 'examples'), {recursive: true});
    await mkdir(path.join(repo, 'packages/ui/tests'), {recursive: true});
    await writeFile(path.join(repo, 'packages/ui/tests/sample.ticlo'), '{"#is":"","v":1}');

    const middleware = createDevUnitTestsMiddleware(repo, path.join(repo, 'static'));

    const projList = await invokeMiddleware(middleware, 'GET', '/proj/.list.json');
    expect(projList.status).toBe(200);
    expect(JSON.parse(projList.body)).toEqual(['examples/', 'unit-tests/']);

    const unitList = await invokeMiddleware(middleware, 'GET', '/proj/unit-tests/ui/.list.json');
    expect(unitList.status).toBe(200);
    expect(JSON.parse(unitList.body)).toEqual(['sample.ticlo']);

    const readRes = await invokeMiddleware(middleware, 'GET', '/proj/unit-tests/ui/sample.ticlo');
    expect(readRes.status).toBe(200);
    expect(JSON.parse(readRes.body)).toEqual({'#is': '', 'v': 1});

    const mkdirRes = await invokeMiddleware(middleware, 'POST', '/proj/unit-tests/ui/sub?mkdir=1');
    expect(mkdirRes.status).toBe(200);
    expect(fs.existsSync(path.join(repo, 'packages/ui/tests/sub'))).toBe(true);

    const putRes = await invokeMiddleware(
      middleware,
      'PUT',
      '/proj/unit-tests/ui/sub/created.ticlo',
      '{"#is":"","v":2}'
    );
    expect(putRes.status).toBe(200);
    expect(await readFile(path.join(repo, 'packages/ui/tests/sub/created.ticlo'), 'utf8')).toBe('{"#is":"","v":2}');

    const delRes = await invokeMiddleware(middleware, 'DELETE', '/proj/unit-tests/ui/sub/created.ticlo');
    expect(delRes.status).toBe(200);
    expect(fs.existsSync(path.join(repo, 'packages/ui/tests/sub/created.ticlo'))).toBe(false);

    // Non-package, reserved, and unknown GET probes must return 404 (never 500)
    expect((await invokeMiddleware(middleware, 'GET', '/proj/unit-tests/%23context.ticlo')).status).toBe(404);
    expect((await invokeMiddleware(middleware, 'GET', '/proj/unit-tests/ticlo.json')).status).toBe(404);
    expect((await invokeMiddleware(middleware, 'GET', '/proj/unit-tests/%23modules/foo.ticlo')).status).toBe(404);
    expect((await invokeMiddleware(middleware, 'GET', '/proj/unit-tests/unknown/foo.ticlo')).status).toBe(404);
    expect((await invokeMiddleware(middleware, 'PUT', '/proj/unit-tests/%23context.ticlo', '{}')).status).toBe(400);
  });

  it('walks real workspace unit-tests tree through dev middleware without 500 errors', async () => {
    const repoRoot = process.cwd();
    const middleware = createDevUnitTestsMiddleware(repoRoot, path.join(repoRoot, 'app/static-storage'));

    const projList = await invokeMiddleware(middleware, 'GET', '/proj/.list.json');
    expect(projList.status).toBe(200);
    expect(JSON.parse(projList.body)).toContain('unit-tests/');

    expect((await invokeMiddleware(middleware, 'GET', '/proj/unit-tests/.proj')).status).toBe(200);
    expect((await invokeMiddleware(middleware, 'GET', '/proj/unit-tests/ticlo.json')).status).toBe(404);
    expect((await invokeMiddleware(middleware, 'GET', '/proj/unit-tests/%23context.ticlo')).status).toBe(404);

    let ticloCount = 0;
    const walkVirtualDir = async (relDir: string) => {
      const listUrl = relDir ? `/proj/unit-tests/${relDir}/.list.json` : '/proj/unit-tests/.list.json';
      const res = await invokeMiddleware(middleware, 'GET', listUrl);
      expect(res.status).toBe(200);
      const entries = JSON.parse(res.body) as string[];
      for (const entry of entries) {
        if (entry.endsWith('/')) {
          const childDir = relDir ? `${relDir}/${entry.slice(0, -1)}` : entry.slice(0, -1);
          await walkVirtualDir(childDir);
        } else if (entry.endsWith('.ticlo')) {
          const fileRel = relDir ? `${relDir}/${entry}` : entry;
          const fileRes = await invokeMiddleware(middleware, 'GET', `/proj/unit-tests/${fileRel}`);
          expect(fileRes.status).toBe(200);
          ticloCount++;
        }
      }
    };
    await walkVirtualDir('');
    expect(ticloCount).toBe(discoverTicloTests(repoRoot, 'browser').length);
  });
});
