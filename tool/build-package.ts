import fs from 'fs';
import {normalize} from 'path';
import shelljs from 'shelljs';
import * as glob from 'glob';
import {buildPackageCss} from './package-styles.ts';

const dirHistory = new Set<string>();
const temporaryPaths: string[] = [];
const workspaceVersions = new Map<string, string>();

for (const manifestPath of glob.sync('{packages,connectors}/*/package.json', {posix: true})) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  workspaceVersions.set(manifest.name, manifest.version);
}

function resolveWorkspaceDependencies(manifest: any) {
  for (const sectionName of ['dependencies', 'optionalDependencies', 'peerDependencies', 'devDependencies']) {
    const section = manifest[sectionName];
    if (!section) {
      continue;
    }
    for (const [name, specifier] of Object.entries(section)) {
      if (typeof specifier !== 'string' || !specifier.startsWith('workspace:')) {
        continue;
      }
      const version = workspaceVersions.get(name);
      if (!version) {
        throw new Error(`unable to resolve workspace dependency ${name}`);
      }
      const range = specifier.substring('workspace:'.length);
      section[name] = range === '*' ? version : range === '^' || range === '~' ? `${range}${version}` : range;
    }
  }
}

/** Rewrite source entry fields to compiled JS and declaration outputs for published packages. */
function resolvePublishedEntryPoints(manifest: Record<string, any>) {
  for (const field of ['main', 'module']) {
    if (typeof manifest[field] === 'string') {
      manifest[field] = manifest[field].replace(/\.tsx?$/, '.js');
    }
  }
  if (typeof manifest.types === 'string') {
    manifest.types = manifest.types.replace(/\.tsx?$/, '.d.ts');
  }
  function rewriteExports(exports: unknown, types = false): unknown {
    if (typeof exports === 'string') return exports.replace(/\.tsx?$/, types ? '.d.ts' : '.js');
    if (Array.isArray(exports)) return exports.map((value) => rewriteExports(value, types));
    if (exports && typeof exports === 'object') {
      return Object.fromEntries(
        Object.entries(exports).map(([key, value]) => [key, rewriteExports(value, key === 'types')])
      );
    }
    return exports;
  }
  if (manifest.exports) manifest.exports = rewriteExports(manifest.exports);
}

function makeDir(path: string) {
  if (path.lastIndexOf('.') > path.length - 5) {
    // when there is extension, use parent folder
    path = path.substring(0, path.lastIndexOf('/'));
  }
  if (dirHistory.has(path)) {
    return;
  }
  dirHistory.add(path);
  shelljs.mkdir('-p', path);
}

async function buildPackage(fromDir: string) {
  const name = fromDir.split('/').at(-1);
  console.log(`building ${fromDir}`);
  // Build packages in dependency order so later packages can use earlier output.
  const targetDir = `./build/${name}`;
  console.log(targetDir);
  shelljs.rm('-rf', targetDir);
  makeDir(targetDir);
  fs.copyFileSync('./LICENSE', `${targetDir}/LICENSE`);
  // copy tsconfig
  shelljs.cp('./tool/package-tsconfig.json', targetDir);
  shelljs.mv(`${targetDir}/package-tsconfig.json`, `${targetDir}/tsconfig.json`);

  // copy+analyze+convert ts files

  const srcFiles: string[] = glob.sync(`${fromDir}/**/*.{ts,tsx}`, {
    posix: true,
    nodir: true,
    ignore: ['**/node_modules/**'],
  });
  const sourceFiles: string[] = [`${targetDir}/tsconfig.json`]; // files to be deleted after compiling
  for (const tsFile of srcFiles) {
    if (!tsFile.includes('/__spec__/') && !tsFile.includes('/tests/')) {
      // TypeScript rewrites relative imports; workspace package imports need
      // JavaScript extensions too because published packages contain no sources.
      const data = fs
        .readFileSync(tsFile, {encoding: 'utf8'})
        .replace(/(['"])(@ticlo\/[^'"\s]+)\.tsx?\1/g, '$1$2.js$1');

      // copy file to build
      const newFile = tsFile.replace(fromDir, targetDir);
      sourceFiles.push(newFile);
      makeDir(newFile);
      fs.writeFileSync(newFile, data);
    }
  }

  // update package.json
  const packageJson: any = JSON.parse(fs.readFileSync(`${fromDir}/package.json`, {encoding: 'utf8'}));
  resolveWorkspaceDependencies(packageJson);
  resolvePublishedEntryPoints(packageJson);
  fs.writeFileSync(`${targetDir}/package.json`, JSON.stringify(packageJson, null, 2));

  buildPackageCss(fromDir, targetDir);

  // pnpm keeps dependencies under each workspace package. Make them available
  // while compiling the copied sources, then remove the temporary link.
  const nodeModulesPath = `${targetDir}/node_modules`;
  if (fs.existsSync(`${fromDir}/node_modules`)) {
    shelljs.ln('-s', normalize(`../../${fromDir}/node_modules`), nodeModulesPath);
    temporaryPaths.push(nodeModulesPath);
  }

  // run tsc
  shelljs.pushd('-q', targetDir);
  console.log(`compiling ${targetDir}`);
  const result = shelljs.exec(normalize('../../node_modules/.bin/tsgo'));
  shelljs.popd('-q');

  // delete ts files
  shelljs.rm(sourceFiles);
  if (result.code !== 0) {
    throw new Error(`failed to compile ${fromDir}`);
  }
}

async function main() {
  makeDir('build');
  try {
    await buildPackage('packages/core');

    await buildPackage('packages/node-git');

    await buildPackage('packages/file-server');

    await buildPackage('packages/html');
    await buildPackage('packages/remote-storage');

    // await buildPackage('packages/editor');
    // shelljs.cp('./dist/*.css', './build/editor');
    //
    await buildPackage('packages/react');
    await buildPackage('packages/ui');
    await buildPackage('packages/chart');
    for (const manifestPath of glob.sync('connectors/*/package.json', {posix: true})) {
      await buildPackage(manifestPath.slice(0, -'/package.json'.length));
    }
    //
    // await buildPackage('packages/node');
    //
    // await buildPackage('packages/express');
  } finally {
    shelljs.rm(temporaryPaths);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
