import {fileURLToPath} from 'node:url';
import {defineConfig} from 'vitest/config';
import {NODE_TICLO_EXCLUDES, NODE_TICLO_INCLUDES} from './tool/ticlo-tests.ts';
import {ticloVitestPlugin} from './tool/vitest-ticlo-plugin.ts';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  plugins: [ticloVitestPlugin('node', rootDir)],
  resolve: {tsconfigPaths: true},
  test: {
    globals: true,
    setupFiles: 'packages/node/vitest.setup.ts',
    include: NODE_TICLO_INCLUDES,
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.{idea,git,cache,output,temp}/**',
      ...NODE_TICLO_EXCLUDES,
    ],
    coverage: {
      provider: 'v8',
      reporter: ['lcov'],
      reportsDirectory: './coverage/ticlo-node',
      exclude: ['**/*.ticlo', '**/node_modules/**', '**/dist/**', '**/__spec__/**', 'tool/**'],
    },
  },
});
