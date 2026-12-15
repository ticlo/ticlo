import fs from 'node:fs';
import path from 'node:path';
import type {Plugin} from 'vite';
import {classifyTicloTestFile, matchesTicloTarget, type TicloTestTarget} from './ticlo-tests.ts';

export function ticloVitestPlugin(target: TicloTestTarget, rootDir: string): Plugin {
  const runnerFile =
    target === 'node'
      ? path.resolve(rootDir, 'packages/test/vitest/node-runner.ts').replaceAll('\\', '/')
      : path.resolve(rootDir, 'packages/test/vitest/browser-runner.tsx').replaceAll('\\', '/');
  const runnerFn = target === 'node' ? 'runNodeTicloTest' : 'runBrowserTicloTest';

  return {
    name: `ticlo-vitest-${target}`,
    enforce: 'pre',
    load(id) {
      const qIndex = id.indexOf('?');
      const cleanId = qIndex >= 0 ? id.slice(0, qIndex) : id;
      const query = qIndex >= 0 ? id.slice(qIndex + 1) : '';
      if (!cleanId.endsWith('.ticlo')) return null;
      if (/(?:^|&)(?:raw|url)(?:=|&|$)/.test(query)) return null;

      const relFile = path.relative(rootDir, cleanId).replaceAll('\\', '/');
      const classified = classifyTicloTestFile(relFile, rootDir);
      if (!classified || !matchesTicloTarget(classified, target)) return null;

      const raw = fs.readFileSync(cleanId, 'utf8');
      return [
        `import {test} from 'vitest';`,
        `import {${runnerFn}} from ${JSON.stringify(runnerFile)};`,
        `const raw = ${JSON.stringify(raw)};`,
        `test(${JSON.stringify(classified.testPath)}, async () => {`,
        `  await ${runnerFn}({name: ${JSON.stringify(classified.testPath)}, file: ${JSON.stringify(classified.relFile)}, raw});`,
        `});`,
      ].join('\n');
    },
  };
}
