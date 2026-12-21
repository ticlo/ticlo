import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseSync} from '@babel/core';
import {describe, expect, it} from 'vitest';
import {formatIcon, validateIconString} from '../icon-format.ts';
import {
  applyIconEditsToSource,
  formatTsStringLiteral,
  saveIconUpdates,
  scanAssets,
  scanIconCatalog,
} from '../source-icons.ts';
import type {IconAssets} from '../types.ts';

const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));

function assertValidTs(source: string, filename: string) {
  const ast = parseSync(source, {
    filename,
    configFile: false,
    babelrc: false,
    parserOpts: {sourceType: 'module', plugins: ['typescript', 'jsx']},
  });
  expect(ast).toBeTruthy();
}

describe('icon-format', () => {
  const assets: IconAssets = {
    svgIcons: ['clock', 'scissors'],
    antdIcons: ['table', 'filter'],
  };

  it('formats backgrounds and text layers with omitted default sizes', () => {
    expect(
      formatIcon({type: 'svg', value: 'clock'}, [
        {text: 'ui', position: 'b', fontSize: 9, offsetY: 0},
        {text: '!', position: '', fontSize: 18, offsetY: -2},
      ])
    ).toBe('svg:clock  b:ui  -2:!');

    expect(
      formatIcon(undefined, [
        {text: 'A', position: 'tl', fontSize: 13, offsetY: 0},
        {text: 'B', position: 'br', fontSize: 10.5, offsetY: 2},
      ])
    ).toBe('tl13:A  br10.5+2:B');

    expect(formatIcon({type: 'path', value: 'M12 12H84V84H12Z'}, [])).toBe('path:M12 12H84V84H12Z');
  });

  it('validates expressions and reports missing assets and duplicates', () => {
    expect(validateIconString('svg:clock  b9:ui', assets)).toEqual([]);
    expect(validateIconString('antd:table', assets)).toEqual([]);
    expect(validateIconString('path:M0 0L10 10  -2:x', assets)).toEqual([]);
    expect(validateIconString('17^:x', assets)).toEqual(['Invalid expression: "17^:x"']);
    expect(validateIconString('missing-colon', assets)).toHaveLength(1);
    expect(validateIconString('svg:does-not-exist', assets)).toEqual([
      'Missing SVG asset: icons/functions/*/does-not-exist.svg',
    ]);
    expect(validateIconString('antd:unregistered', assets)).toEqual(['Unregistered Antd icon: antd:unregistered']);
    expect(validateIconString('svg:clock  antd:table', assets)).toEqual([
      'Multiple backgrounds supplied; only the first valid one is used: "antd:table"',
    ]);
    expect(validateIconString('lr:bad', assets)).toEqual(['Invalid expression: "lr:bad"']);
  });
});

describe('scanIconCatalog', () => {
  const assets = scanAssets(repoRoot);
  const catalog = scanIconCatalog(repoRoot);
  const byId = new Map<string, typeof catalog.entries>();
  for (const entry of catalog.entries) {
    const list = byId.get(entry.id) ?? [];
    list.push(entry);
    byId.set(entry.id, list);
  }

  it('discovers SVG and Antd icon assets', () => {
    expect(assets.svgIcons).toContain('clock');
    expect(assets.antdIcons).toContain('table');
    expect(assets.antdIcons).toContain('ant-design');
    expect(catalog.entries.length).toBeGreaterThan(250);
  });

  it('discovers standard addFactory entries and categories', () => {
    const table = byId.get('ui:table')?.[0];
    expect(table).toMatchObject({
      kind: 'function',
      libraryId: 'ui',
      file: 'packages/ui/components/Table.tsx',
      icon: 'svg:table',
      resolvedColor: '1677ff',
      editable: true,
    });

    const mathCat = byId.get('math:')?.[0];
    expect(mathCat).toMatchObject({
      kind: 'category',
      file: 'packages/core/functions/Categories.ts',
      color: '4af',
      editable: true,
    });

    const uiCat = byId.get('ui:')?.[0];
    expect(uiCat).toMatchObject({
      kind: 'category',
      icon: 'antd:ant-design',
      color: '1677ff',
    });

    const svgCat = byId.get('react:svg:')?.[0];
    expect(svgCat).toMatchObject({
      kind: 'category',
      libraryId: 'react',
      color: '5ce',
    });
  });

  it('discovers spread descriptors with inherited category and color', () => {
    const add = byId.get('add')?.[0];
    expect(add).toMatchObject({
      file: 'packages/core/functions/math/Arithmetic.ts',
      category: 'math',
      resolvedColor: '4af',
      editable: true,
    });
    const multiply = byId.get('multiply')?.[0];
    expect(multiply).toMatchObject({
      file: 'packages/core/functions/math/Arithmetic.ts',
      category: 'math',
      resolvedColor: '4af',
      editable: true,
    });
  });

  it('discovers identifier descriptors, helper calls, and dynamic read-only helpers', () => {
    expect(byId.get('react:input')?.[0]).toMatchObject({
      file: 'packages/react/elements/InputElement.tsx',
      editable: true,
      hasIconProp: true,
    });
    expect(byId.get('react:img')?.[0]).toMatchObject({
      file: 'packages/react/elements/ImgElement.tsx',
      editable: true,
    });
    expect(byId.get('react:jsx')?.[0]).toMatchObject({
      file: 'packages/react/jsx/JsxComponent.tsx',
      editable: true,
    });
    expect(byId.get('react:div')?.[0]).toMatchObject({
      file: 'packages/react/elements/CommonElements.tsx',
      editable: true,
    });
    expect(byId.get('react:button')?.[0]).toMatchObject({
      file: 'packages/react/elements/CommonElements.tsx',
      icon: '13-1:btn',
      editable: true,
    });
    expect(byId.get('react:svg')?.[0]).toMatchObject({
      file: 'packages/react/elements/SvgElements.tsx',
      editable: true,
    });
    expect(byId.get('react:rect')?.[0]).toMatchObject({
      file: 'packages/react/elements/SvgElements.tsx',
      category: 'react:svg',
      resolvedColor: '5ce',
      editable: true,
    });
    expect(byId.get('react:horizontal')?.[0]).toMatchObject({
      file: 'packages/react/layout/Layout.tsx',
      icon: 'svg:layout-vertical-fill',
      editable: true,
    });
    expect(byId.get('react:absolute')?.[0]).toMatchObject({
      file: 'packages/react/layout/Layout.tsx',
      icon: expect.any(String),
      editable: true,
    });
  });

  it('discovers addUniqueFactory, addEditorDescriptor, clientDescriptors, and inherited icons', () => {
    const oauthEntries = byId.get('auth:oauth') ?? [];
    expect(oauthEntries.map((e) => e.file).sort()).toEqual(['connectors/oauth/browser.ts', 'connectors/oauth/node.ts']);

    expect(byId.get('note')?.[0]).toMatchObject({
      file: 'packages/editor/block/view/NoteView.tsx',
      icon: 'svg:align-left',
      editable: true,
    });

    expect(byId.get('flow:inputs')?.[0]).toMatchObject({
      kind: 'client',
      file: 'packages/core/connect/ClientDescriptors.ts',
      icon: 'svg:circle-down',
      editable: true,
    });

    expect(byId.get('test:assert')?.[0]).toMatchObject({
      hasIconProp: true,
      icon: 'svg:circle-check',
      resolvedIcon: 'svg:circle-check',
      resolvedColor: 'fa1',
      editable: true,
    });

    expect(byId.get('mqtt:client')?.[0]).toMatchObject({
      hasIconProp: false,
      inheritedIcon: true,
      resolvedIcon: '13:MQ',
      editable: true,
    });
  });
});

describe('applyIconEditsToSource and saveIconUpdates', () => {
  it('escapes TypeScript string literals safely', () => {
    expect(formatTsStringLiteral("a'b\\c\nd  🞥")).toBe("'a\\'b\\\\c\\nd  🞥'");
  });

  it('replaces existing icons and batch-updates Arithmetic.ts without offset corruption', () => {
    const rel = 'packages/core/functions/math/Arithmetic.ts';
    const src = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    const {nextSource} = applyIconEditsToSource(rel, src, [
      {entryId: `${rel}::function::add`, icon: '20:+'},
      {entryId: `${rel}::function::multiply`, icon: "20:'*\\"},
    ]);
    assertValidTs(nextSource, rel);
    expect(nextSource).toContain("icon: '20:+'");
    expect(nextSource).toContain("icon: '20:\\'*\\\\'");
  });

  it('inserts icon property into multi-line and single-line descriptors', () => {
    const multilineRel = 'connectors/mqtt/ClientFunction.ts';
    const multilineSrc = fs.readFileSync(path.join(repoRoot, multilineRel), 'utf8');
    const multiRes = applyIconEditsToSource(multilineRel, multilineSrc, [
      {entryId: `${multilineRel}::function::mqtt:client`, icon: 'svg:server'},
    ]);
    assertValidTs(multiRes.nextSource, multilineRel);
    expect(multiRes.nextSource).toMatch(/name:\s*'client',\r?\n\s+icon:\s*'svg:server',/);

    const singleRel = 'packages/core/fake/Single.ts';
    const singleSrc = `globalFunctions.addFactory(null, {name: 'solo', properties: []}, 'demo');\n`;
    const singleRes = applyIconEditsToSource(singleRel, singleSrc, [
      {entryId: `${singleRel}::function::demo:solo`, icon: '12:SO'},
    ]);
    assertValidTs(singleRes.nextSource, singleRel);
    expect(singleRes.nextSource).toBe(
      `globalFunctions.addFactory(null, {name: 'solo', icon: '12:SO', properties: []}, 'demo');\n`
    );
  });

  it('updates createElementDesc, registerSvgElement, identifier descriptors, and clientDescriptors', () => {
    const commonRel = 'packages/react/elements/CommonElements.tsx';
    const commonSrc = fs.readFileSync(path.join(repoRoot, commonRel), 'utf8');
    const commonRes = applyIconEditsToSource(commonRel, commonSrc, [
      {entryId: `${commonRel}::function::react:div`, icon: '12:DV'},
      {entryId: `${commonRel}::function::react:button`, icon: '12:BT'},
    ]);
    assertValidTs(commonRes.nextSource, commonRel);
    expect(commonRes.nextSource).toContain("createElementDesc('div', '12:DV')");
    expect(commonRes.nextSource).toContain("createElementDesc('button', '12:BT')");

    const svgRel = 'packages/react/elements/SvgElements.tsx';
    const svgSrc = fs.readFileSync(path.join(repoRoot, svgRel), 'utf8');
    const svgRes = applyIconEditsToSource(svgRel, svgSrc, [{entryId: `${svgRel}::function::react:rect`, icon: '20:■'}]);
    assertValidTs(svgRes.nextSource, svgRel);
    expect(svgRes.nextSource).toContain("icon: '20:■'");

    const inputRel = 'packages/react/elements/InputElement.tsx';
    const inputSrc = fs.readFileSync(path.join(repoRoot, inputRel), 'utf8');
    const inputRes = applyIconEditsToSource(inputRel, inputSrc, [
      {entryId: `${inputRel}::function::react:input`, icon: '12:IN'},
    ]);
    assertValidTs(inputRes.nextSource, inputRel);
    expect(inputRes.nextSource).toContain("icon: '12:IN'");

    const clientRel = 'packages/core/connect/ClientDescriptors.ts';
    const clientSrc = fs.readFileSync(path.join(repoRoot, clientRel), 'utf8');
    const clientRes = applyIconEditsToSource(clientRel, clientSrc, [
      {entryId: `${clientRel}::client::flow:inputs`, icon: 'svg:play'},
    ]);
    assertValidTs(clientRes.nextSource, clientRel);
    expect(clientRes.nextSource).toContain("icon: 'svg:play'");
  });

  it('updates multi-arg helper icons and rejects read-only computed icons', () => {
    const layoutRel = 'packages/react/layout/Layout.tsx';
    const layoutSrc = fs.readFileSync(path.join(repoRoot, layoutRel), 'utf8');
    const layoutRes = applyIconEditsToSource(layoutRel, layoutSrc, [
      {entryId: `${layoutRel}::function::react:horizontal`, icon: 'svg:bars'},
    ]);
    assertValidTs(layoutRes.nextSource, layoutRel);
    expect(layoutRes.nextSource).toContain("createLayout('horizontal', 'svg:bars')");

    const computedRel = 'packages/react/layout/Computed.tsx';
    const computedSrc =
      'function makeItem(name: string) { globalFunctions.addFactory(null, {name, icon: `14-1:-${name[0].toUpperCase()}-`}, "demo"); }\n' +
      "makeItem('box');\n";
    expect(() =>
      applyIconEditsToSource(computedRel, computedSrc, [{entryId: `${computedRel}::function::demo:box`, icon: '12:B'}])
    ).toThrow(/read-only/i);
  });

  it('saves updates to a temporary repo copy without touching tracked files', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticlo-icon-manager-'));
    try {
      const targetRel = 'packages/demo/Demo.ts';
      const targetAbs = path.join(tmpDir, targetRel);
      fs.mkdirSync(path.dirname(targetAbs), {recursive: true});
      fs.writeFileSync(
        targetAbs,
        `globalFunctions.addCategory({id: 'demo', name: 'Demo', icon: '12:DM', color: '4af'});\n` +
          `globalFunctions.addFactory(null, {\n  name: 'alpha',\n  properties: [],\n}, 'demo');\n`,
        'utf8'
      );
      fs.mkdirSync(path.join(tmpDir, 'icons/functions/fontawesome'), {recursive: true});
      fs.writeFileSync(path.join(tmpDir, 'icons/functions/fontawesome/clock.svg'), '<svg/>', 'utf8');

      const res = saveIconUpdates(tmpDir, [
        {entryId: `${targetRel}::category::demo:`, icon: 'svg:clock'},
        {entryId: `${targetRel}::function::demo:alpha`, icon: '14:α'},
      ]);

      expect(res.filesModified).toEqual([targetRel]);
      expect(res.updated).toHaveLength(2);
      const saved = fs.readFileSync(targetAbs, 'utf8');
      assertValidTs(saved, targetRel);
      expect(saved).toContain("icon: 'svg:clock'");
      expect(saved).toContain("  icon: '14:α',");

      expect(() => saveIconUpdates(tmpDir, [{entryId: 'unknown::id', icon: '12:X'}])).toThrow(/Unknown icon entry/);
    } finally {
      fs.rmSync(tmpDir, {recursive: true, force: true});
    }
  });
});
