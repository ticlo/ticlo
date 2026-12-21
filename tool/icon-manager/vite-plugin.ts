import fs from 'node:fs';
import type {IncomingMessage, ServerResponse} from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import type {Plugin} from 'vite';
import {buildIcons} from '../icon-styles.ts';
import {saveIconUpdates, scanAssets, scanIconCatalog} from './source-icons.ts';
import {saveUploadedSvg} from './svg-upload.ts';
import {type SaveIconUpdate, type UploadSvgResponse} from './types.ts';

const iconManagerDir = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const MAX_BODY_BYTES = 1024 * 1024;

function sendJson(res: ServerResponse, statusCode: number, data: unknown) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

function readJsonBody(req: IncomingMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

export function iconManagerPlugin(): Plugin {
  return {
    name: 'ticlo-icon-manager',
    apply: 'serve',

    config() {
      return {
        resolve: {
          alias: {
            '/__icon-manager': iconManagerDir,
          },
        },
      };
    },

    configureServer(server) {
      server.httpServer?.once('listening', () => {
        const addr = server.httpServer?.address();
        const port = typeof addr === 'object' && addr ? addr.port : server.config.server.port;
        console.log(`Icon Manager: http://localhost:${port}/icon-manager.html`);
      });

      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url ?? '/';
        const qIndex = rawUrl.indexOf('?');
        const pathname = qIndex >= 0 ? rawUrl.slice(0, qIndex) : rawUrl;
        const method = req.method ?? 'GET';

        if (
          method === 'GET' &&
          (pathname === '/icon-manager' || pathname === '/icon-manager/' || pathname === '/icon-manager.html')
        ) {
          try {
            const htmlPath = path.join(iconManagerDir, 'index.html');
            const html = fs.readFileSync(htmlPath, 'utf8');
            const transformed = await server.transformIndexHtml(rawUrl, html);
            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.end(transformed);
          } catch (error) {
            next(error);
          }
          return;
        }

        if (method === 'GET' && pathname === '/__icon-manager/icons.css') {
          try {
            const cssPath = path.join(repoRoot, 'css/icons.css');
            if (!fs.existsSync(cssPath)) {
              buildIcons();
            }
            const css = fs.readFileSync(cssPath, 'utf8');
            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/css; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            res.end(css);
          } catch (error) {
            sendJson(res, 500, {error: error instanceof Error ? error.message : String(error)});
          }
          return;
        }

        if (method === 'GET' && pathname === '/__icon-manager/api/catalog') {
          try {
            const catalog = scanIconCatalog(repoRoot);
            sendJson(res, 200, catalog);
          } catch (error) {
            sendJson(res, 500, {error: error instanceof Error ? error.message : String(error)});
          }
          return;
        }

        if (method === 'POST' && pathname === '/__icon-manager/api/save') {
          try {
            const body = await readJsonBody(req);
            const updates: SaveIconUpdate[] = Array.isArray(body?.updates)
              ? body.updates
              : typeof body?.entryId === 'string' && typeof body?.icon === 'string'
                ? [{entryId: body.entryId, icon: body.icon}]
                : [];
            if (updates.length === 0) {
              sendJson(res, 400, {error: 'Expected {updates: [{entryId, icon}, ...]} or {entryId, icon}'});
              return;
            }
            const result = saveIconUpdates(repoRoot, updates);
            sendJson(res, 200, result);
          } catch (error) {
            sendJson(res, 400, {error: error instanceof Error ? error.message : String(error)});
          }
          return;
        }

        if (method === 'POST' && pathname === '/__icon-manager/api/upload-svg') {
          try {
            const body = await readJsonBody(req);
            const saved = saveUploadedSvg(repoRoot, body);
            buildIcons();
            const catalog = scanIconCatalog(repoRoot);
            const response: UploadSvgResponse = {
              name: saved.name,
              file: saved.file,
              svg: saved.svg,
              rebuiltAt: Date.now(),
              catalog,
            };
            sendJson(res, 200, response);
          } catch (error) {
            const statusCode =
              typeof error === 'object' && error !== null && 'statusCode' in error && error.statusCode === 409
                ? 409
                : 400;
            sendJson(res, statusCode, {error: error instanceof Error ? error.message : String(error)});
          }
          return;
        }

        if (method === 'POST' && pathname === '/__icon-manager/api/rebuild-icons') {
          try {
            buildIcons();
            const assets = scanAssets(repoRoot);
            sendJson(res, 200, {assets, rebuiltAt: Date.now()});
          } catch (error) {
            sendJson(res, 500, {error: error instanceof Error ? error.message : String(error)});
          }
          return;
        }

        next();
      });
    },
  };
}
