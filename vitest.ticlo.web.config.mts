import fs from 'node:fs';
import {execSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {defineConfig} from 'vitest/config';
import react from '@vitejs/plugin-react';
import {nodePolyfills} from 'vite-plugin-node-polyfills';
import {playwright} from '@vitest/browser-playwright';
import {buildCss} from './tool/package-styles.ts';
import {buildIcons} from './tool/icon-styles.ts';
import {BROWSER_TICLO_EXCLUDES, BROWSER_TICLO_INCLUDES} from './tool/ticlo-tests.ts';
import {ticloVitestPlugin} from './tool/vitest-ticlo-plugin.ts';

buildCss();
buildIcons();
if (!fs.existsSync('css/antd.css')) {
  fs.mkdirSync('css', {recursive: true});
  execSync('pnpm run build-antd-style', {stdio: 'inherit'});
}

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const isHeadless = process.env.HEADLESS !== 'false';
const pkgNodeModules = (pkg: string, name: string) =>
  fileURLToPath(new URL(`./packages/${pkg}/node_modules/${name}`, import.meta.url));

export default defineConfig({
  plugins: [ticloVitestPlugin('browser', rootDir), react(), nodePolyfills()],
  resolve: {
    tsconfigPaths: true,
    dedupe: ['i18next', 'jsonesc', 'luxon'],
    alias: {
      '/css': fileURLToPath(new URL('./css', import.meta.url)),
      i18next: pkgNodeModules('core', 'i18next'),
      jsonesc: pkgNodeModules('core', 'jsonesc'),
      luxon: pkgNodeModules('core', 'luxon'),
      'lodash/debounce.js': pkgNodeModules('core', 'lodash/debounce.js'),
      '@ant-design/icons': pkgNodeModules('ui', '@ant-design/icons'),
      'chart.js': pkgNodeModules('chart', 'chart.js'),
      dompurify: pkgNodeModules('react', 'dompurify'),
      marked: pkgNodeModules('react', 'marked'),
    },
  },
  optimizeDeps: {
    include: [
      'i18next',
      'jsonesc',
      'luxon',
      'url',
      'vite-plugin-node-polyfills/shims/buffer',
      'vite-plugin-node-polyfills/shims/global',
      'vite-plugin-node-polyfills/shims/process',
      'react',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      'react-dom/client',
      'antd',
      'antd/es/calendar/generateCalendar.js',
      'antd/es/date-picker/generatePicker/index.js',
      'antd/es/locale/en_US.js',
      'antd/es/locale/zh_CN.js',
      '@ant-design/icons',
      'chart.js/auto',
      'dompurify',
      'marked',
      'lodash/debounce.js',
    ],
  },
  server: {
    fs: {
      allow: ['..'],
    },
    watch: {
      ignored: ['**/node_modules/**', '**/.git/**'],
      usePolling: true,
      interval: 1000,
    },
  },
  test: {
    browser: {
      provider: playwright({
        launchOptions: {
          args: [
            '--disable-gpu',
            '--disable-dev-shm-usage',
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-web-security',
            '--disable-features=VizDisplayCompositor',
            '--disable-background-networking',
            '--disable-background-timer-throttling',
            '--disable-backgrounding-occluded-windows',
            '--disable-renderer-backgrounding',
            '--disable-field-trial-config',
            '--disable-ipc-flooding-protection',
            '--memory-pressure-off',
          ],
        },
      }),
      headless: isHeadless,
      enabled: true,
      ui: false,
      instances: [{browser: 'chromium'}],
    },
    testTimeout: 60000,
    hookTimeout: 60000,
    maxWorkers: 1,
    fileParallelism: false,
    isolate: false,
    globals: true,
    include: BROWSER_TICLO_INCLUDES,
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.{idea,git,cache,output,temp}/**',
      ...BROWSER_TICLO_EXCLUDES,
    ],
    setupFiles: ['packages/html/vitest.setup.ts'],
    coverage: {
      provider: 'istanbul',
      reporter: ['lcov'],
      reportsDirectory: './coverage/ticlo-browser',
      exclude: ['**/*.ticlo', '**/node_modules/**', '**/dist/**', '**/__spec__/**', 'tool/**'],
    },
  },
});
