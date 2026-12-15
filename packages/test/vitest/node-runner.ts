import type {AddressInfo} from 'node:net';
import {decode, Root, type BlockProperty, type DataMap} from '@ticlo/core';
import {FlowTestCase} from '../FlowTestCase.ts';
import '../index.ts';
import '@ticlo/node';
import {formatTicloFailure} from './formatFailure.ts';

export interface NodeTicloTestInput {
  name: string;
  file: string;
  raw: string;
  timeoutMs?: number;
}

const FLOW_KEY = '__ticlo_vitest_case__';

export async function runNodeTicloTest({name, file, raw, timeoutMs = 5000}: NodeTicloTestInput): Promise<void> {
  const root = Root.instance;
  let closeServer: (() => Promise<void>) | undefined;
  let testCase: FlowTestCase | null = null;
  let needsWebServer = false;

  try {
    root.deleteValue(FLOW_KEY);
    needsWebServer =
      file.startsWith('packages/web-server/') || raw.includes('^web-server') || raw.includes('^local-client');

    if (needsWebServer) {
      const [{serve}, {createTicloApp}] = await Promise.all([
        import('@hono/node-server'),
        import('@ticlo/web-server/server.ts'),
      ]);
      const {app} = await createTicloApp({root, enableEditor: false});
      const server = serve({fetch: app.fetch, port: 0, hostname: '127.0.0.1'});
      await new Promise<void>((resolve, reject) => {
        server.once('listening', () => resolve());
        server.once('error', reject);
      });
      closeServer = () =>
        new Promise<void>((resolve) => {
          server.close(() => resolve());
        });
      const port = (server.address() as AddressInfo).port;
      const clientBlock = root._globalRoot.createBlock('^local-client');
      clientBlock._load({'#is': 'http:client', 'url': `http://127.0.0.1:${port}/api/`});
    }

    const data = decode(raw) as DataMap;
    const loader = {
      createFlow: (_path: string, prop: BlockProperty) => {
        const tc = new FlowTestCase(prop._block, prop, timeoutMs);
        tc.updateValue('#disabled', true);
        return tc;
      },
    };
    testCase = root.addFlow(FLOW_KEY, data, loader) as FlowTestCase;

    const result = await testCase.runCase({timeoutMs});
    if (!result.passed) {
      throw formatTicloFailure(name, file, result);
    }
  } finally {
    testCase?.stop();
    root.deleteValue(FLOW_KEY);
    if (needsWebServer) {
      root._globalRoot.deleteValue('^local-client');
    }
    if (closeServer) {
      await closeServer();
    }
  }
}
