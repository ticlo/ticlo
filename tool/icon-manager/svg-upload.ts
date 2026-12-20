import fs from 'node:fs';
import path from 'node:path';
import {isSvgIconSource, normalizeUploadedSvg, validateSvgName} from './svg-normalize.ts';
import {type UploadSvgRequest} from './types.ts';

export interface SavedSvgResult {
  name: string;
  file: string;
  absPath: string;
  svg: string;
}

export function createConflictError(message: string): Error & {statusCode: number} {
  const err = new Error(message) as Error & {statusCode: number};
  err.statusCode = 409;
  return err;
}

export function saveUploadedSvg(repoRoot: string, req: UploadSvgRequest): SavedSvgResult {
  const name = typeof req?.name === 'string' ? req.name.trim() : '';
  const nameError = validateSvgName(name);
  if (nameError) {
    throw new Error(nameError);
  }
  if (!isSvgIconSource(req?.source)) {
    throw new Error('Source must be either "fontawesome" or "remixicon".');
  }
  if (typeof req?.svg !== 'string') {
    throw new Error('SVG content is required.');
  }

  const svg = normalizeUploadedSvg(req.svg, req.source);
  const svgDir = path.resolve(repoRoot, 'icons/functions');
  const absPath = path.resolve(svgDir, `${name}.svg`);
  if (!absPath.startsWith(svgDir + path.sep)) {
    throw new Error('Invalid icon path.');
  }

  fs.mkdirSync(svgDir, {recursive: true});
  if (fs.existsSync(absPath) && !req.overwrite) {
    throw createConflictError(`SVG icon "${name}.svg" already exists. Enable overwrite to replace it.`);
  }

  fs.writeFileSync(absPath, svg, 'utf8');
  return {
    name,
    file: `icons/functions/${name}.svg`,
    absPath,
    svg,
  };
}
