import type { WorkspaceFile } from '../types/workspace';

/** Resolve a relative path against a base file path (or directory if basePathIsDir). */
export function resolvePath(basePath: string, relativePath: string, basePathIsDir = false): string {
  const baseSegments = basePath ? basePath.split('/').filter(Boolean) : [];
  if (!basePathIsDir) baseSegments.pop();

  const relSegments = relativePath.replace(/\\/g, '/').split('/');
  for (const seg of relSegments) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (baseSegments.length > 0) baseSegments.pop();
    } else {
      baseSegments.push(seg);
    }
  }
  return baseSegments.join('/');
}

export function dirname(path: string): string {
  const parts = path.split('/');
  parts.pop();
  return parts.join('/');
}

export function basename(path: string): string {
  return path.split('/').pop() || '';
}

export function stripExtension(path: string): string {
  return path.replace(/\.[^/.]+$/, '');
}

/**
 * Find a workspace file matching a resolved path, with graceful fallbacks:
 * exact path, path with .md/.dbml, or a unique file with the same basename in the same folder.
 */
export function findWorkspaceFile(
  files: WorkspaceFile[],
  resolvedPath: string,
  originalRef = ''
): WorkspaceFile | undefined {
  const exact = files.find((f) => f.type === 'file' && f.path === resolvedPath);
  if (exact) return exact;

  for (const ext of ['.dbml', '.md', '.markdown', '.yaml', '.yml']) {
    const withExt = files.find((f) => f.type === 'file' && f.path === resolvedPath + ext);
    if (withExt) return withExt;
  }

  const filename = (originalRef || resolvedPath).split('/').pop() || '';
  if (!filename) return undefined;
  const matches = files.filter(
    (f) => f.type === 'file' && (f.path === filename || f.path.endsWith('/' + filename))
  );
  return matches.length === 1 ? matches[0] : undefined;
}

export function isImagePath(path: string): boolean {
  return /\.(png|jpe?g|gif|webp|bmp|ico|svg)$/i.test(path);
}

export function isMarkdownPath(path: string): boolean {
  const p = path.toLowerCase();
  return p.endsWith('.md') || p.endsWith('.markdown');
}

export function isYamlPath(path: string): boolean {
  const p = path.toLowerCase();
  return p.endsWith('.yaml') || p.endsWith('.yml');
}

export function isJsonPath(path: string): boolean {
  return path.toLowerCase().endsWith('.json');
}

export function isDbmlPath(path: string): boolean {
  return path.toLowerCase().endsWith('.dbml');
}
