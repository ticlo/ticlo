import {defineConfig} from 'vitest/config';

export default defineConfig({
  resolve: {tsconfigPaths: true},
  test: {
    globals: true,
    setupFiles: 'packages/node/vitest.setup.ts',
    include: [
      ...(process.env.TICLO_OAUTH_BROWSER ? ['packages/web-server/__spec__/OAuth.browser.e2e.ts'] : []),
      'app/**/*.spec.ts',
      'packages/core/**/*.spec.ts',
      'packages/node/**/*.spec.ts',
      'packages/test/**/*.spec.ts',
      'packages/web-server/**/*.spec.ts',
      'packages/file-server/**/*.spec.ts',
      'packages/remote-storage/**/*.spec.ts',
      'tool/**/*.spec.ts',
      'packages/editor/**/*.node.test.ts',
      'connectors/**/*.node.test.ts',
    ],
    coverage: {
      provider: 'v8',
      reporter: ['lcov'],
      reportsDirectory: './coverage/node',
    },
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/cypress/**',
      '**/.{idea,git,cache,output,temp}/**',
      'packages/editor/**/*.spec.ts',
      'packages/editor/**/*.spec.tsx',
      'bin/**',
      'example/**',
    ],
  },
});
