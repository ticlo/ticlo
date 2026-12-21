import fs from 'node:fs';
import path from 'node:path';
import {parseSync} from '@babel/core';
import {globSync} from 'glob';
import {validateIconString} from './icon-format.ts';
import {
  type IconAssets,
  type IconCatalogResponse,
  type IconEntry,
  type IconEntryKind,
  type SaveIconUpdate,
  type SaveIconsResponse,
} from './types.ts';

type AstNode = Record<string, any>;

interface ReplaceLiteralTarget {
  type: 'replace-literal';
  start: number;
  end: number;
}

interface InsertPropertyTarget {
  type: 'insert-property';
  objectStart: number;
  objectEnd: number;
  properties: AstNode[];
}

type EditTarget = ReplaceLiteralTarget | InsertPropertyTarget;

interface RawDescriptor {
  entryId: string;
  id: string;
  name: string;
  kind: IconEntryKind;
  libraryId?: string;
  category?: string;
  packageName: string;
  file: string;
  line: number;
  icon?: string;
  hasIconProp: boolean;
  color?: string;
  hidden: boolean;
  editable: boolean;
  readonlyReason?: string;
  editTarget?: EditTarget;
}

interface TextSplice {
  start: number;
  end: number;
  replacement: string;
}

const DESCRIPTOR_FILE_REGEX = /(addFactory|addUniqueFactory|addCategory|addEditorDescriptor|clientDescriptors)/;
const SCAN_GLOB = '{packages,connectors}/**/*.{ts,tsx}';
const SCAN_IGNORE = [
  '**/__spec__/**',
  '**/*.spec.*',
  '**/*.test.*',
  '**/node_modules/**',
  '**/dist/**',
  '**/3rd_party/**',
];

function parseTypeScript(source: string, filename: string): AstNode {
  const ast = parseSync(source, {
    filename,
    configFile: false,
    babelrc: false,
    parserOpts: {
      sourceType: 'module',
      plugins: ['typescript', 'jsx'],
    },
  });
  if (!ast) {
    throw new Error(`Failed to parse TypeScript file: ${filename}`);
  }
  return ast as AstNode;
}

function walkAst(node: AstNode | null | undefined, visitor: (n: AstNode) => void) {
  if (!node || typeof node !== 'object') return;
  visitor(node);
  for (const key of Object.keys(node)) {
    if (key === 'loc' || key === 'start' || key === 'end' || key === 'extra') continue;
    const value = node[key];
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item && typeof item.type === 'string') {
          walkAst(item, visitor);
        }
      }
    } else if (value && typeof value.type === 'string') {
      walkAst(value, visitor);
    }
  }
}

function unwrapExpr(node: AstNode | null | undefined): AstNode | null {
  let cur = node ?? null;
  while (
    cur &&
    (cur.type === 'TSAsExpression' ||
      cur.type === 'TSSatisfiesExpression' ||
      cur.type === 'TSTypeAssertion' ||
      cur.type === 'ParenthesizedExpression')
  ) {
    cur = cur.expression;
  }
  return cur;
}

function getPropertyKeyName(prop: AstNode): string | undefined {
  if (prop.type !== 'ObjectProperty' || prop.computed) return undefined;
  if (prop.key?.type === 'Identifier') return prop.key.name;
  if (prop.key?.type === 'StringLiteral') return prop.key.value;
  return undefined;
}

function getObjectProperty(obj: AstNode, key: string): AstNode | undefined {
  return obj.properties?.find((p: AstNode) => getPropertyKeyName(p) === key);
}

function getStringLiteral(node: AstNode | null | undefined): string | undefined {
  const unwrapped = unwrapExpr(node);
  if (!unwrapped) return undefined;
  if (unwrapped.type === 'StringLiteral') return unwrapped.value;
  if (unwrapped.type === 'TemplateLiteral' && unwrapped.expressions.length === 0) {
    return unwrapped.quasis[0]?.value?.cooked ?? unwrapped.quasis[0]?.value?.raw;
  }
  return undefined;
}

function getPackageName(posixFile: string): string {
  const parts = posixFile.split('/');
  if (parts.length >= 2) return `${parts[0]}/${parts[1]}`;
  return parts[0] || posixFile;
}

function normalizeCategory(cat: string | undefined): string | undefined {
  if (!cat) return undefined;
  return cat.endsWith(':') ? cat.slice(0, -1) : cat;
}

function getMemberCalleeName(node: AstNode): string | undefined {
  if (node.type !== 'CallExpression') return undefined;
  if (
    node.callee?.type === 'MemberExpression' &&
    !node.callee.computed &&
    node.callee.property?.type === 'Identifier'
  ) {
    return node.callee.property.name;
  }
  return undefined;
}

function findReturnedObject(fn: AstNode): AstNode | null {
  let result: AstNode | null = null;
  if (fn.body?.type === 'BlockStatement') {
    for (const stmt of fn.body.body) {
      if (stmt.type === 'ReturnStatement') {
        const arg = unwrapExpr(stmt.argument);
        if (arg?.type === 'ObjectExpression') {
          result = arg;
          break;
        }
      }
    }
  }
  return result;
}

function findParamIndex(fn: AstNode, name: string): number {
  return (fn.params ?? []).findIndex((p: AstNode) => p.type === 'Identifier' && p.name === name);
}

function evaluateSimpleTemplateIcon(template: AstNode, paramName: string, paramValue: string): string | undefined {
  let out = '';
  for (let i = 0; i < template.quasis.length; i++) {
    out += template.quasis[i].value?.cooked ?? template.quasis[i].value?.raw ?? '';
    if (i < template.expressions.length) {
      const expr = template.expressions[i];
      // Match patterns like name[0].toUpperCase()
      if (
        expr.type === 'CallExpression' &&
        expr.callee?.type === 'MemberExpression' &&
        expr.callee.property?.type === 'Identifier' &&
        expr.callee.property.name === 'toUpperCase' &&
        expr.callee.object?.type === 'MemberExpression' &&
        expr.callee.object.computed &&
        expr.callee.object.property?.type === 'NumericLiteral' &&
        expr.callee.object.property.value === 0 &&
        expr.callee.object.object?.type === 'Identifier' &&
        expr.callee.object.object.name === paramName
      ) {
        out += paramValue[0]?.toUpperCase() ?? '';
      } else if (expr.type === 'Identifier' && expr.name === paramName) {
        out += paramValue;
      } else {
        return undefined;
      }
    }
  }
  return out;
}

function resolveSimpleCondition(expr: AstNode, paramName: string, paramValue: string): string | undefined {
  const unwrapped = unwrapExpr(expr);
  if (!unwrapped) return undefined;
  const lit = getStringLiteral(unwrapped);
  if (lit !== undefined) return lit;
  if (unwrapped.type === 'Identifier' && unwrapped.name === 'undefined') return undefined;
  if (unwrapped.type === 'ConditionalExpression') {
    const test = unwrapped.test;
    if (
      test.type === 'BinaryExpression' &&
      test.operator === '===' &&
      test.left?.type === 'Identifier' &&
      test.left.name === paramName
    ) {
      const rhs = getStringLiteral(test.right);
      if (rhs !== undefined) {
        return resolveSimpleCondition(
          paramValue === rhs ? unwrapped.consequent : unwrapped.alternate,
          paramName,
          paramValue
        );
      }
    }
  }
  return undefined;
}

interface ExtractedFields {
  id?: string;
  name?: string;
  icon?: string;
  hasIconProp: boolean;
  iconLine?: number;
  color?: string;
  category?: string;
  hidden: boolean;
  editTarget?: EditTarget;
  editable: boolean;
  readonlyReason?: string;
}

function extractFieldsFromObject(
  obj: AstNode,
  topLevelConsts: Map<string, AstNode>,
  topLevelFuncs: Map<string, AstNode>,
  overrideEditable?: {editable: boolean; readonlyReason?: string}
): ExtractedFields {
  let id: string | undefined;
  let name: string | undefined;
  let icon: string | undefined;
  let hasIconProp = false;
  let iconLine: number | undefined;
  let color: string | undefined;
  let category: string | undefined;
  let hidden = false;
  let editTarget: EditTarget | undefined;
  let editable = true;
  let readonlyReason: string | undefined;

  const mergeSpreadObject = (spreadObj: AstNode) => {
    const spId = getStringLiteral(getObjectProperty(spreadObj, 'id')?.value);
    const spName = getStringLiteral(getObjectProperty(spreadObj, 'name')?.value);
    const spColor = getStringLiteral(getObjectProperty(spreadObj, 'color')?.value);
    const spCategory = getStringLiteral(getObjectProperty(spreadObj, 'category')?.value);
    const spSrc = getStringLiteral(getObjectProperty(spreadObj, 'src')?.value);
    if (id === undefined && spId !== undefined) id = spId;
    if (name === undefined && spName !== undefined) name = spName;
    if (color === undefined && spColor !== undefined) color = spColor;
    if (category === undefined && spCategory !== undefined) category = spCategory;
    if (spSrc === 'hidden') hidden = true;
  };

  let spreadHelperIconTarget: {icon?: string; editTarget?: EditTarget; line?: number} | undefined;

  for (const prop of obj.properties ?? []) {
    if (prop.type === 'SpreadElement') {
      const arg = unwrapExpr(prop.argument);
      if (arg?.type === 'Identifier') {
        const refObj = topLevelConsts.get(arg.name);
        if (refObj) mergeSpreadObject(refObj);
      } else if (arg?.type === 'CallExpression' && arg.callee?.type === 'Identifier') {
        const helper = topLevelFuncs.get(arg.callee.name);
        if (helper) {
          const retObj = findReturnedObject(helper);
          if (retObj) {
            mergeSpreadObject(retObj);
            const nameProp = getObjectProperty(retObj, 'name');
            if (nameProp?.value?.type === 'Identifier') {
              const idx = findParamIndex(helper, nameProp.value.name);
              const val = idx >= 0 ? getStringLiteral(arg.arguments[idx]) : undefined;
              if (name === undefined && val !== undefined) name = val;
            }
            const iconProp = getObjectProperty(retObj, 'icon');
            if (iconProp?.value?.type === 'Identifier') {
              const idx = findParamIndex(helper, iconProp.value.name);
              const iconArg = idx >= 0 ? unwrapExpr(arg.arguments[idx]) : null;
              if (iconArg?.type === 'StringLiteral') {
                spreadHelperIconTarget = {
                  icon: iconArg.value,
                  editTarget: {type: 'replace-literal', start: iconArg.start, end: iconArg.end},
                  line: iconArg.loc?.start?.line,
                };
              }
            }
          }
        }
      }
      continue;
    }

    const key = getPropertyKeyName(prop);
    if (!key) continue;
    const val = unwrapExpr(prop.value);
    if (key === 'id') id = getStringLiteral(val) ?? id;
    else if (key === 'name') name = getStringLiteral(val) ?? name;
    else if (key === 'color') color = getStringLiteral(val) ?? color;
    else if (key === 'category') category = getStringLiteral(val) ?? category;
    else if (key === 'src') {
      if (getStringLiteral(val) === 'hidden') hidden = true;
    } else if (key === 'icon') {
      hasIconProp = true;
      iconLine = prop.loc?.start?.line;
      if (val?.type === 'StringLiteral') {
        icon = val.value;
        editTarget = {type: 'replace-literal', start: val.start, end: val.end};
      } else {
        editable = false;
        readonlyReason = 'Icon value is not a string literal';
      }
    }
  }

  if (!hasIconProp) {
    if (spreadHelperIconTarget) {
      hasIconProp = true;
      icon = spreadHelperIconTarget.icon;
      iconLine = spreadHelperIconTarget.line;
      editTarget = spreadHelperIconTarget.editTarget;
    } else {
      editTarget = {
        type: 'insert-property',
        objectStart: obj.start,
        objectEnd: obj.end,
        properties: obj.properties ?? [],
      };
    }
  }

  if (overrideEditable) {
    editable = overrideEditable.editable;
    readonlyReason = overrideEditable.readonlyReason;
    if (!editable) editTarget = undefined;
  }

  return {
    id,
    name,
    icon,
    hasIconProp,
    iconLine,
    color,
    category,
    hidden,
    editTarget,
    editable,
    readonlyReason,
  };
}

function scanFileDescriptors(posixFile: string, source: string): RawDescriptor[] {
  const ast = parseTypeScript(source, posixFile);
  const packageName = getPackageName(posixFile);
  const topLevelConsts = new Map<string, AstNode>();
  const topLevelFuncs = new Map<string, AstNode>();
  const results: RawDescriptor[] = [];
  const usedIds = new Map<string, number>();

  const pushDescriptor = (desc: Omit<RawDescriptor, 'entryId' | 'packageName' | 'file'>) => {
    const baseKey = `${posixFile}::${desc.kind}::${desc.id}`;
    const count = usedIds.get(baseKey) ?? 0;
    usedIds.set(baseKey, count + 1);
    const entryId = count === 0 ? baseKey : `${baseKey}#${count}`;
    results.push({
      ...desc,
      entryId,
      packageName,
      file: posixFile,
    });
  };

  for (const stmt of ast.program.body) {
    if (stmt.type === 'FunctionDeclaration' && stmt.id?.name) {
      topLevelFuncs.set(stmt.id.name, stmt);
    } else if (stmt.type === 'VariableDeclaration') {
      for (const decl of stmt.declarations) {
        if (decl.id?.type === 'Identifier' && decl.init) {
          const init = unwrapExpr(decl.init);
          if (init?.type === 'ObjectExpression') {
            topLevelConsts.set(decl.id.name, init);
          }
        }
      }
    } else if (stmt.type === 'ExportNamedDeclaration' && stmt.declaration) {
      const inner = stmt.declaration;
      if (inner.type === 'FunctionDeclaration' && inner.id?.name) {
        topLevelFuncs.set(inner.id.name, inner);
      } else if (inner.type === 'VariableDeclaration') {
        for (const decl of inner.declarations) {
          if (decl.id?.type === 'Identifier' && decl.init) {
            const init = unwrapExpr(decl.init);
            if (init?.type === 'ObjectExpression') {
              topLevelConsts.set(decl.id.name, init);
            }
            // Handle exported clientDescriptors array
            if (decl.id.name === 'clientDescriptors' && init?.type === 'ArrayExpression') {
              for (const el of init.elements) {
                const elObj = unwrapExpr(el);
                if (elObj?.type !== 'ObjectExpression') continue;
                const fields = extractFieldsFromObject(elObj, topLevelConsts, topLevelFuncs);
                const id = fields.id ?? fields.name ?? '';
                if (!id) continue;
                pushDescriptor({
                  id,
                  name: fields.name ?? id,
                  kind: 'client',
                  libraryId: getStringLiteral(getObjectProperty(elObj, 'libraryId')?.value),
                  category: normalizeCategory(fields.category),
                  line: fields.iconLine ?? elObj.loc?.start?.line ?? 1,
                  icon: fields.icon,
                  hasIconProp: fields.hasIconProp,
                  color: fields.color,
                  hidden: fields.hidden,
                  editable: fields.editable,
                  readonlyReason: fields.readonlyReason,
                  editTarget: fields.editTarget,
                });
              }
            }
          }
        }
      }
    }
  }

  // Helper functions that internally call globalFunctions.addFactory
  const helperFns = new Set<AstNode>();
  for (const [, fn] of topLevelFuncs) {
    let callsAddFactory = false;
    let innerCall: AstNode | null = null;
    walkAst(fn.body, (n) => {
      if (getMemberCalleeName(n) === 'addFactory') {
        callsAddFactory = true;
        innerCall = n;
      }
    });
    if (!callsAddFactory || !innerCall) continue;
    helperFns.add(fn);

    const callNode = innerCall as AstNode;
    const innerDesc = unwrapExpr(callNode.arguments[1]);
    const innerLib = getStringLiteral(callNode.arguments[2]);
    const fnName = fn.id?.name;
    if (!fnName || innerDesc?.type !== 'ObjectExpression') continue;

    // Collect call sites of this helper in the same file
    const callSites: AstNode[] = [];
    walkAst(ast.program, (n) => {
      if (n.type === 'CallExpression' && n.callee?.type === 'Identifier' && n.callee.name === fnName) {
        callSites.push(n);
      }
    });

    const firstParam = fn.params?.[0];
    if (firstParam?.type === 'ObjectPattern') {
      // Case A: registerSvgElement({name, icon, ...})
      const innerCategoryProp = getObjectProperty(innerDesc, 'category')?.value;
      const innerSrc = getStringLiteral(getObjectProperty(innerDesc, 'src')?.value) === 'hidden';
      const innerColor = getStringLiteral(getObjectProperty(innerDesc, 'color')?.value);
      for (const site of callSites) {
        const argObj = unwrapExpr(site.arguments[0]);
        if (argObj?.type !== 'ObjectExpression') continue;
        const fields = extractFieldsFromObject(argObj, topLevelConsts, topLevelFuncs);
        const name = fields.name ?? '';
        const id = fields.id ?? (innerLib != null ? `${innerLib}:${name}` : name);
        if (!id) continue;
        const resolvedCat =
          fields.category ?? (innerCategoryProp ? resolveSimpleCondition(innerCategoryProp, 'name', name) : undefined);
        pushDescriptor({
          id,
          name: name || id,
          kind: 'function',
          libraryId: innerLib,
          category: normalizeCategory(resolvedCat),
          line: fields.iconLine ?? argObj.loc?.start?.line ?? 1,
          icon: fields.icon,
          hasIconProp: fields.hasIconProp,
          color: fields.color ?? innerColor,
          hidden: fields.hidden || innerSrc,
          editable: fields.editable,
          readonlyReason: fields.readonlyReason,
          editTarget: fields.editTarget,
        });
      }
    } else if (firstParam?.type === 'Identifier') {
      // Case B: createLayout(name, icon?)
      const paramName = firstParam.name;
      const innerIconProp = getObjectProperty(innerDesc, 'icon');
      const innerIconExpr = unwrapExpr(innerIconProp?.value);
      const iconParamIdx = innerIconExpr?.type === 'Identifier' ? findParamIndex(fn, innerIconExpr.name) : -1;
      const innerCategory = getStringLiteral(getObjectProperty(innerDesc, 'category')?.value);
      const innerColor = getStringLiteral(getObjectProperty(innerDesc, 'color')?.value);
      for (const site of callSites) {
        const val = getStringLiteral(site.arguments[0]);
        if (!val) continue;
        const id = innerLib != null ? `${innerLib}:${val}` : val;
        let icon: string | undefined;
        let line = site.loc?.start?.line ?? 1;
        let editable = false;
        let readonlyReason: string | undefined = `Computed dynamically in ${fnName}()`;
        let editTarget: EditTarget | undefined;

        if (iconParamIdx >= 0) {
          const iconArg = unwrapExpr(site.arguments[iconParamIdx]);
          if (iconArg?.type === 'StringLiteral') {
            icon = iconArg.value;
            line = iconArg.loc?.start?.line ?? line;
            editable = true;
            readonlyReason = undefined;
            editTarget = {type: 'replace-literal', start: iconArg.start, end: iconArg.end};
          } else {
            readonlyReason = `Icon argument in ${fnName}() is not a string literal`;
          }
        } else {
          icon =
            innerIconExpr?.type === 'TemplateLiteral'
              ? evaluateSimpleTemplateIcon(innerIconExpr, paramName, val)
              : getStringLiteral(innerIconExpr);
        }

        pushDescriptor({
          id,
          name: val,
          kind: 'function',
          libraryId: innerLib,
          category: normalizeCategory(innerCategory),
          line,
          icon,
          hasIconProp: Boolean(innerIconProp),
          color: innerColor,
          hidden: false,
          editable,
          readonlyReason,
          editTarget,
        });
      }
    }
  }

  // Walk AST for direct registrations outside helper functions
  const visitDirectCalls = (node: AstNode | null | undefined) => {
    if (!node || typeof node !== 'object') return;
    if (helperFns.has(node)) return;

    const method = getMemberCalleeName(node);
    if (method === 'addCategory') {
      const descArg = unwrapExpr(node.arguments[0]);
      if (descArg?.type === 'ObjectExpression') {
        const fields = extractFieldsFromObject(descArg, topLevelConsts, topLevelFuncs);
        let id = fields.id ?? fields.name ?? '';
        if (id && !id.endsWith(':')) id = `${id}:`;
        if (id) {
          const catLibraryId = getStringLiteral(getObjectProperty(descArg, 'libraryId')?.value);
          pushDescriptor({
            id,
            name: fields.name ?? id,
            kind: 'category',
            libraryId: catLibraryId,
            category: normalizeCategory(fields.category),
            line: fields.iconLine ?? descArg.loc?.start?.line ?? 1,
            icon: fields.icon,
            hasIconProp: fields.hasIconProp,
            color: fields.color,
            hidden: fields.hidden,
            editable: fields.editable,
            readonlyReason: fields.readonlyReason,
            editTarget: fields.editTarget,
          });
        }
      }
      return;
    }

    if (method === 'addFactory' || method === 'addUniqueFactory') {
      const descArg = unwrapExpr(node.arguments[1]);
      const libArg = getStringLiteral(node.arguments[2]);
      if (!descArg) return;

      if (descArg.type === 'ObjectExpression') {
        const fields = extractFieldsFromObject(descArg, topLevelConsts, topLevelFuncs);
        const name = fields.name ?? '';
        const id = fields.id ?? (libArg != null ? `${libArg}:${name}` : name);
        if (!id) return;
        pushDescriptor({
          id,
          name: name || id,
          kind: 'function',
          libraryId: libArg,
          category: normalizeCategory(fields.category),
          line: fields.iconLine ?? descArg.loc?.start?.line ?? 1,
          icon: fields.icon,
          hasIconProp: fields.hasIconProp,
          color: fields.color,
          hidden: fields.hidden,
          editable: fields.editable,
          readonlyReason: fields.readonlyReason,
          editTarget: fields.editTarget,
        });
        return;
      }

      if (descArg.type === 'Identifier') {
        const refObj = topLevelConsts.get(descArg.name);
        if (!refObj) return; // Skip parameter pass-throughs (FunctionModule.ts, Js.ts)
        const fields = extractFieldsFromObject(refObj, topLevelConsts, topLevelFuncs);
        const name = fields.name ?? '';
        const id = fields.id ?? (libArg != null ? `${libArg}:${name}` : name);
        if (!id) return;
        pushDescriptor({
          id,
          name: name || id,
          kind: 'function',
          libraryId: libArg,
          category: normalizeCategory(fields.category),
          line: fields.iconLine ?? refObj.loc?.start?.line ?? 1,
          icon: fields.icon,
          hasIconProp: fields.hasIconProp,
          color: fields.color,
          hidden: fields.hidden,
          editable: fields.editable,
          readonlyReason: fields.readonlyReason,
          editTarget: fields.editTarget,
        });
        return;
      }

      if (descArg.type === 'CallExpression' && descArg.callee?.type === 'Identifier') {
        const helper = topLevelFuncs.get(descArg.callee.name);
        if (!helper) return;
        const retObj = findReturnedObject(helper);
        if (!retObj) return;
        const baseFields = extractFieldsFromObject(retObj, topLevelConsts, topLevelFuncs);
        let name = baseFields.name ?? '';
        let icon = baseFields.icon;
        let line = descArg.loc?.start?.line ?? 1;
        let editTarget: EditTarget | undefined;
        let editable = true;
        let readonlyReason: string | undefined;

        const nameProp = getObjectProperty(retObj, 'name');
        if (nameProp?.value?.type === 'Identifier') {
          const idx = findParamIndex(helper, nameProp.value.name);
          if (idx >= 0) name = getStringLiteral(descArg.arguments[idx]) ?? name;
        }
        const iconProp = getObjectProperty(retObj, 'icon');
        if (iconProp?.value?.type === 'Identifier') {
          const idx = findParamIndex(helper, iconProp.value.name);
          const iconArg = idx >= 0 ? unwrapExpr(descArg.arguments[idx]) : null;
          if (iconArg?.type === 'StringLiteral') {
            icon = iconArg.value;
            line = iconArg.loc?.start?.line ?? line;
            editTarget = {type: 'replace-literal', start: iconArg.start, end: iconArg.end};
          } else {
            editable = false;
            readonlyReason = 'Icon argument is not a string literal';
          }
        }
        const id = baseFields.id ?? (libArg != null ? `${libArg}:${name}` : name);
        if (!id) return;
        pushDescriptor({
          id,
          name: name || id,
          kind: 'function',
          libraryId: libArg,
          category: normalizeCategory(baseFields.category),
          line,
          icon,
          hasIconProp: Boolean(iconProp),
          color: baseFields.color,
          hidden: baseFields.hidden,
          editable,
          readonlyReason,
          editTarget,
        });
        return;
      }
      return;
    }

    if (method === 'addEditorDescriptor') {
      const idArg = getStringLiteral(node.arguments[0]);
      const descArg = unwrapExpr(node.arguments[1]);
      if (descArg?.type === 'ObjectExpression') {
        const fields = extractFieldsFromObject(descArg, topLevelConsts, topLevelFuncs);
        const id = fields.id ?? idArg ?? fields.name ?? '';
        if (id) {
          pushDescriptor({
            id,
            name: fields.name ?? id,
            kind: 'function',
            category: normalizeCategory(fields.category),
            line: fields.iconLine ?? descArg.loc?.start?.line ?? 1,
            icon: fields.icon,
            hasIconProp: fields.hasIconProp,
            color: fields.color,
            hidden: fields.hidden,
            editable: fields.editable,
            readonlyReason: fields.readonlyReason,
            editTarget: fields.editTarget,
          });
        }
      }
      return;
    }

    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'start' || key === 'end' || key === 'extra') continue;
      const value = node[key];
      if (Array.isArray(value)) {
        for (const item of value) {
          if (item && typeof item.type === 'string') {
            visitDirectCalls(item);
          }
        }
      } else if (value && typeof value.type === 'string') {
        visitDirectCalls(value);
      }
    }
  };

  visitDirectCalls(ast.program);
  return results;
}

function scanAllRawDescriptors(repoRoot: string): RawDescriptor[] {
  const files = globSync(SCAN_GLOB, {cwd: repoRoot, posix: true, ignore: SCAN_IGNORE}).sort();
  const all: RawDescriptor[] = [];
  for (const file of files) {
    const absPath = path.join(repoRoot, file);
    const source = fs.readFileSync(absPath, 'utf8');
    if (!DESCRIPTOR_FILE_REGEX.test(source)) continue;
    all.push(...scanFileDescriptors(file, source));
  }
  return all;
}

export function scanAssets(repoRoot: string): IconAssets {
  const svgIcons = [
    ...new Set(globSync('icons/functions/**/*.svg', {cwd: repoRoot, posix: true}).map((f) => path.basename(f, '.svg'))),
  ].sort();

  const antdIcons: string[] = [];
  const antdFile = path.join(repoRoot, 'packages/editor/icon/AntdIcons.ts');
  if (fs.existsSync(antdFile)) {
    const source = fs.readFileSync(antdFile, 'utf8');
    const ast = parseTypeScript(source, 'packages/editor/icon/AntdIcons.ts');
    const seen = new Set<string>();
    walkAst(ast.program, (node) => {
      if (node.type === 'NewExpression' && node.callee?.type === 'Identifier' && node.callee.name === 'Map') {
        const list = node.arguments?.[0];
        if (list?.type === 'ArrayExpression') {
          for (const el of list.elements) {
            if (el?.type === 'ArrayExpression' && el.elements[0]?.type === 'StringLiteral') {
              seen.add(el.elements[0].value);
            }
          }
        }
      }
    });
    antdIcons.push(...[...seen].sort());
  }

  return {svgIcons, antdIcons};
}

function resolveCatalog(rawEntries: RawDescriptor[], assets: IconAssets): IconCatalogResponse {
  const categories = new Map<string, {color?: string; icon?: string}>();
  for (const entry of rawEntries) {
    if (entry.kind === 'category') {
      const key = normalizeCategory(entry.id) ?? entry.id;
      categories.set(key, {color: entry.color, icon: entry.icon});
    }
  }

  const entries: IconEntry[] = rawEntries.map((raw) => {
    let resolvedColor: string;
    let resolvedIcon: string;
    let inheritedIcon = false;

    if (raw.kind === 'category') {
      resolvedColor = raw.color || '999';
      resolvedIcon = raw.icon || '';
    } else {
      const catDesc =
        (raw.category ? categories.get(raw.category) : undefined) ||
        (raw.libraryId != null ? categories.get(raw.libraryId) : categories.get('other'));
      resolvedColor = raw.color || catDesc?.color || '999';
      resolvedIcon = raw.icon || catDesc?.icon || '';
      inheritedIcon = !raw.icon && Boolean(catDesc?.icon);
    }

    const issues = raw.icon ? validateIconString(raw.icon, assets) : [];
    const {editTarget: _unused, ...publicFields} = raw;
    return {
      ...publicFields,
      resolvedColor,
      resolvedIcon,
      inheritedIcon,
      issues,
    };
  });

  entries.sort((a, b) => {
    const groupA = a.category || a.libraryId || '';
    const groupB = b.category || b.libraryId || '';
    if (groupA !== groupB) return groupA.localeCompare(groupB);
    const kindA = a.kind === 'category' ? 0 : 1;
    const kindB = b.kind === 'category' ? 0 : 1;
    if (kindA !== kindB) return kindA - kindB;
    return a.id.localeCompare(b.id);
  });

  return {entries, assets};
}

export function scanIconCatalog(repoRoot: string): IconCatalogResponse {
  const assets = scanAssets(repoRoot);
  const rawEntries = scanAllRawDescriptors(repoRoot);
  return resolveCatalog(rawEntries, assets);
}

export function formatTsStringLiteral(value: string): string {
  const escaped = value
    .replaceAll('\\', '\\\\')
    .replaceAll("'", "\\'")
    .replaceAll('\n', '\\n')
    .replaceAll('\r', '\\r')
    .replaceAll('\t', '\\t')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');
  return `'${escaped}'`;
}

function buildInsertSplice(source: string, target: InsertPropertyTarget, newIcon: string): TextSplice | null {
  if (newIcon === '') return null;
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const objText = source.slice(target.objectStart, target.objectEnd);
  const isMultiline = objText.includes('\n');
  const props = target.properties;
  const hasQuotedKey = props.some((p) => p.type === 'ObjectProperty' && p.key?.type === 'StringLiteral');
  const keyText = hasQuotedKey ? "'icon'" : 'icon';
  const literal = formatTsStringLiteral(newIcon);

  if (props.length === 0) {
    if (isMultiline) {
      const openLineStart = source.lastIndexOf('\n', target.objectStart) + 1;
      const baseIndent = source.slice(openLineStart, target.objectStart).match(/^[ \t]*/)?.[0] ?? '';
      return {
        start: target.objectStart + 1,
        end: target.objectStart + 1,
        replacement: `${eol}${baseIndent}  ${keyText}: ${literal},${eol}${baseIndent}`,
      };
    }
    return {
      start: target.objectStart + 1,
      end: target.objectStart + 1,
      replacement: `${keyText}: ${literal}`,
    };
  }

  const anchor =
    props.find((p) => getPropertyKeyName(p) === 'name') ??
    props.find((p) => getPropertyKeyName(p) === 'id') ??
    props[0];

  if (isMultiline) {
    const lineStart = source.lastIndexOf('\n', anchor.start) + 1;
    const indent = source.slice(lineStart, anchor.start).match(/^[ \t]*/)?.[0] ?? '';
    const afterAnchor = source.slice(anchor.end, target.objectEnd - 1);
    const commaMatch = /^[ \t]*,/.exec(afterAnchor);
    if (commaMatch) {
      const insertPos = anchor.end + commaMatch[0].length;
      return {
        start: insertPos,
        end: insertPos,
        replacement: `${eol}${indent}${keyText}: ${literal},`,
      };
    }
    return {
      start: anchor.end,
      end: anchor.end,
      replacement: `,${eol}${indent}${keyText}: ${literal},`,
    };
  }

  return {
    start: anchor.end,
    end: anchor.end,
    replacement: `, ${keyText}: ${literal}`,
  };
}

export function applyIconEditsToSource(
  posixFile: string,
  source: string,
  updates: Array<{entryId: string; icon: string}>
): {nextSource: string; updatedIds: string[]} {
  const descriptors = scanFileDescriptors(posixFile, source);
  const byId = new Map(descriptors.map((d) => [d.entryId, d]));
  const splices: TextSplice[] = [];
  const updatedIds: string[] = [];

  for (const update of updates) {
    const desc = byId.get(update.entryId);
    if (!desc) {
      throw new Error(`Icon entry not found in ${posixFile}: ${update.entryId}`);
    }
    if (!desc.editable || !desc.editTarget) {
      throw new Error(`Icon entry is read-only (${desc.id}): ${desc.readonlyReason ?? 'cannot edit'}`);
    }
    if (desc.editTarget.type === 'replace-literal') {
      if (desc.icon !== update.icon) {
        splices.push({
          start: desc.editTarget.start,
          end: desc.editTarget.end,
          replacement: formatTsStringLiteral(update.icon),
        });
      }
      updatedIds.push(update.entryId);
    } else {
      const splice = buildInsertSplice(source, desc.editTarget, update.icon);
      if (splice) {
        splices.push(splice);
      }
      updatedIds.push(update.entryId);
    }
  }

  if (splices.length === 0) {
    return {nextSource: source, updatedIds};
  }

  // Sort ascending to verify no overlapping edits
  const sortedAsc = [...splices].sort((a, b) => a.start - b.start || a.end - b.end);
  for (let i = 1; i < sortedAsc.length; i++) {
    if (sortedAsc[i].start < sortedAsc[i - 1].end) {
      throw new Error(`Overlapping icon edits detected in ${posixFile}`);
    }
  }

  // Apply descending so earlier offsets remain valid
  let nextSource = source;
  for (let i = sortedAsc.length - 1; i >= 0; i--) {
    const s = sortedAsc[i];
    nextSource = nextSource.slice(0, s.start) + s.replacement + nextSource.slice(s.end);
  }

  // Verify the edited file still parses cleanly
  parseTypeScript(nextSource, posixFile);
  return {nextSource, updatedIds};
}

export function saveIconUpdates(repoRoot: string, updates: SaveIconUpdate[]): SaveIconsResponse {
  if (!Array.isArray(updates) || updates.length === 0) {
    throw new Error('No icon updates provided');
  }

  const currentRaw = scanAllRawDescriptors(repoRoot);
  const byEntryId = new Map(currentRaw.map((e) => [e.entryId, e]));
  const grouped = new Map<string, SaveIconUpdate[]>();

  for (const u of updates) {
    if (typeof u?.entryId !== 'string' || typeof u?.icon !== 'string') {
      throw new Error('Invalid icon update payload');
    }
    const existing = byEntryId.get(u.entryId);
    if (!existing) {
      throw new Error(`Unknown icon entry: ${u.entryId}`);
    }
    if (!existing.editable) {
      throw new Error(`Icon entry is read-only (${existing.id}): ${existing.readonlyReason ?? 'cannot edit'}`);
    }
    const list = grouped.get(existing.file) ?? [];
    list.push(u);
    grouped.set(existing.file, list);
  }

  const filesModified: string[] = [];
  const updatedEntryIds = new Set<string>();

  for (const [file, fileUpdates] of grouped) {
    const absPath = path.join(repoRoot, file);
    const source = fs.readFileSync(absPath, 'utf8');
    const {nextSource, updatedIds} = applyIconEditsToSource(file, source, fileUpdates);
    for (const id of updatedIds) updatedEntryIds.add(id);
    if (nextSource !== source) {
      fs.writeFileSync(absPath, nextSource, 'utf8');
      filesModified.push(file);
    }
  }

  const catalog = scanIconCatalog(repoRoot);
  const updated = catalog.entries.filter((e) => updatedEntryIds.has(e.entryId));
  return {updated, filesModified, catalog};
}
