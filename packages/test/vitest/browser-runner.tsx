import React from 'react';
import {createRoot, type Root as ReactDomRoot} from 'react-dom/client';
import {App as AntdApp} from 'antd';
import {decode, Root, type BlockProperty, type DataMap} from '@ticlo/core';
import '@ticlo/html';
import '@ticlo/react';
import '@ticlo/react/style/index.css';
import '@ticlo/ui';
import '@ticlo/chart';
import '@ticlo/chart/style/index.css';
import '/css/antd.css';
import '../index.ts';
import '../browser.ts';
import {FlowTestCase} from '../FlowTestCase.ts';
import {TestViewer} from '../browser/TestViewer.tsx';
import {waitForReactFlush} from '../browser/target.ts';
import {formatTicloFailure} from './formatFailure.ts';

export interface BrowserTicloTestInput {
  name: string;
  file: string;
  raw: string;
  timeoutMs?: number;
}

const FLOW_KEY = '__ticlo_vitest_case__';
let runQueue: Promise<void> = Promise.resolve();

async function runSequentially<T>(fn: () => Promise<T>): Promise<T> {
  const prev = runQueue;
  let release!: () => void;
  runQueue = new Promise<void>((resolve) => {
    release = resolve;
  });
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

export async function runBrowserTicloTest({name, file, raw, timeoutMs = 5000}: BrowserTicloTestInput): Promise<void> {
  return runSequentially(async () => {
    const container = document.createElement('div');
    container.style.position = 'relative';
    container.style.width = '1000px';
    container.style.height = '700px';
    container.style.overflow = 'auto';
    document.body.append(container);

    const root = Root.instance;
    let reactRoot: ReactDomRoot | null = null;
    let testCase: FlowTestCase | null = null;

    try {
      root.deleteValue(FLOW_KEY);
      const data = decode(raw) as DataMap;
      const loader = {
        createFlow: (_path: string, prop: BlockProperty) => {
          const tc = new FlowTestCase(prop._block, prop, timeoutMs);
          tc.updateValue('#disabled', true);
          return tc;
        },
      };
      testCase = root.addFlow(FLOW_KEY, data, loader) as FlowTestCase;

      reactRoot = createRoot(container);
      reactRoot.render(
        <AntdApp>
          <TestViewer testCase={testCase} />
        </AntdApp>
      );
      await waitForReactFlush();

      const result = await testCase.runCase({timeoutMs});
      if (!result.passed) {
        throw formatTicloFailure(name, file, result);
      }
    } finally {
      testCase?.stop();
      reactRoot?.unmount();
      container.remove();
      root.deleteValue(FLOW_KEY);
    }
  });
}
