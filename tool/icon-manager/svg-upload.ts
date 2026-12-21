import fs from 'node:fs';
import path from 'node:path';
import {globSync} from 'glob';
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
  const functionsDir = path.resolve(repoRoot, 'icons/functions');
  const sourceDir = path.resolve(functionsDir, req.source);
  const absPath = path.resolve(sourceDir, `${name}.svg`);
  if (!absPath.startsWith(sourceDir + path.sep)) {
    throw new Error('Invalid icon path.');
  }

  const existingFiles = globSync('icons/functions/**/*.svg', {cwd: repoRoot, posix: true}).filter(
    (rel) => path.basename(rel, '.svg') === name
  );
  if (existingFiles.length > 0 && !req.overwrite) {
    throw createConflictError(
      `SVG icon "${name}" already exists (${existingFiles.join(', ')}). Enable overwrite to replace it.`
    );
  }

  fs.mkdirSync(sourceDir, {recursive: true});
  if (req.overwrite) {
    for (const rel of existingFiles) {
      const existingAbs = path.resolve(repoRoot, rel);
      if (existingAbs !== absPath && fs.existsSync(existingAbs)) {
        fs.unlinkSync(existingAbs);
      }
    }
  }

  fs.writeFileSync(absPath, svg, 'utf8');
  return {
    name,
    file: `icons/functions/${req.source}/${name}.svg`,
    absPath,
    svg,
  };
}
