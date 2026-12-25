import type { WorkspaceFile } from '../../types/workspace';
import { decodeLocalReferencePath, isImagePath, resolvePath } from './path-utils';

const REMOTE_OR_DATA_URI_RE = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

function normalizeWorkspacePath(value: string): string {
  return value.replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+/g, '/');
}

/**
 * Resolve a Markdown image reference (including Windows separators and
 * percent-encoded paths) against the active workspace file list.
 */
export function findWorkspaceImageFile(
  files: WorkspaceFile[],
  activeFilePath: string,
  rawSource: string
): WorkspaceFile | undefined {
  const source = String(rawSource || '').trim();
  if (!source || source.startsWith('#') || REMOTE_OR_DATA_URI_RE.test(source)) {
    return undefined;
  }

  const decoded = decodeLocalReferencePath(source);
  if (!decoded) return undefined;

  const resolved = decoded.startsWith('/')
    ? normalizeWorkspacePath(decoded.replace(/^\/+/, ''))
    : normalizeWorkspacePath(resolvePath(activeFilePath, decoded));
  if (!resolved) return undefined;

  const lowerResolved = resolved.toLowerCase();
  const exact = files.find(
    (file) => file.type === 'file' && normalizeWorkspacePath(file.path).toLowerCase() === lowerResolved
  );
  if (exact && isImagePath(exact.path)) return exact;

  // Fallback for references whose folder depth differs (e.g. copied from a
  // sibling document): accept a unique basename match.
  const basename = lowerResolved.split('/').pop() || '';
  if (!basename) return undefined;
  const matches = files.filter(
    (file) =>
      file.type === 'file' &&
      isImagePath(file.path) &&
      (normalizeWorkspacePath(file.path).toLowerCase() === basename ||
        normalizeWorkspacePath(file.path).toLowerCase().endsWith(`/${basename}`))
  );
  return matches.length === 1 ? matches[0] : undefined;
}

/** Convert a workspace image file entry into a browser-usable image source. */
export function getWorkspaceImageDataUrl(file: WorkspaceFile): string | null {
  const content = file.content || '';
  if (/^data:image\//i.test(content)) return content;
  if (/\.svg$/i.test(file.path)) {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(content)}`;
  }
  return null;
}
