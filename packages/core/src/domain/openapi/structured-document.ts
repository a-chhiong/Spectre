import { parseDocument } from 'yaml';
import type { WorkspaceFile } from '../../types/workspace';
import { isJsonPath, isYamlPath } from '../workspace/path-utils';
import { resolverService } from './spec-resolver.js';

export type StructuredFormat = 'yaml' | 'json';
export type StructuredViewerKind = 'swagger' | 'yaml' | 'json';

export interface ParsedStructuredDocument {
  ok: boolean;
  format: StructuredFormat;
  data?: unknown;
  error?: string;
}

const SPEC_ROOT_NAMES = new Set([
  'openapi.yaml',
  'openapi.yml',
  'openapi.json',
  'swagger.yaml',
  'swagger.yml',
  'swagger.json'
]);

export function isRootSpecCandidate(path: string): boolean {
  const filename = (path.split('/').pop() || '').toLowerCase();
  return SPEC_ROOT_NAMES.has(filename);
}

export function detectStructuredFormat(path: string, content: string): StructuredFormat {
  if (isJsonPath(path)) return 'json';
  if (isYamlPath(path)) return 'yaml';
  const trimmed = content.trimStart();
  return trimmed.startsWith('{') || trimmed.startsWith('[') ? 'json' : 'yaml';
}

export function parseStructuredContent(path: string, content: string): ParsedStructuredDocument {
  const format = detectStructuredFormat(path, content);
  if (!content.trim()) {
    return { ok: true, format, data: null };
  }

  if (format === 'json') {
    try {
      return { ok: true, format, data: JSON.parse(content) };
    } catch (err) {
      return {
        ok: false,
        format,
        error: err instanceof Error ? err.message : String(err)
      };
    }
  }

  try {
    const doc = parseDocument(content);
    if (doc.errors && doc.errors.length > 0) {
      return { ok: false, format, error: doc.errors[0].message.split('\n')[0] };
    }
    return { ok: true, format, data: doc.toJS() };
  } catch (err) {
    return {
      ok: false,
      format,
      error: err instanceof Error ? err.message : String(err)
    };
  }
}

export function countStructuredNodes(value: unknown, limit = 2000): number {
  let count = 0;
  const stack: unknown[] = [value];
  while (stack.length > 0 && count <= limit) {
    const current = stack.pop();
    count++;
    if (current && typeof current === 'object') {
      if (Array.isArray(current)) {
        for (const item of current) stack.push(item);
      } else {
        for (const val of Object.values(current as Record<string, unknown>)) stack.push(val);
      }
    }
  }
  return count;
}

function looksLikeOpenApiObject(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const obj = value as Record<string, unknown>;
  return Object.prototype.hasOwnProperty.call(obj, 'openapi') ||
    Object.prototype.hasOwnProperty.call(obj, 'swagger') ||
    Object.prototype.hasOwnProperty.call(obj, 'paths');
}

export function isOpenApiRootContent(content: string, path = 'openapi.yaml'): boolean {
  const parsed = parseStructuredContent(path, content);
  return parsed.ok && looksLikeOpenApiObject(parsed.data);
}

function isReferencedOpenApiFragment(files: WorkspaceFile[], file: WorkspaceFile): boolean {
  const rootCandidates = files.filter(
    (f) => f.type === 'file' && f.path !== file.path && isRootSpecCandidate(f.path)
  );
  for (const root of rootCandidates) {
    try {
      const resolved = resolverService.resolve(files, root.path);
      if (resolved && resolved.resolvedFiles && resolved.resolvedFiles.has(file.path)) {
        return true;
      }
    } catch {
      // Ignore resolver errors; classification falls back to generic viewer.
    }
  }
  return false;
}

/**
 * Decides whether a YAML/JSON file should be rendered by Swagger UI or by the
 * generic structured-data viewer. Preserves Swagger's child-fragment handling
 * while giving arbitrary YAML/JSON files a useful preview.
 */
export function classifyStructuredDocument(files: WorkspaceFile[], file: WorkspaceFile): StructuredViewerKind {
  const format = detectStructuredFormat(file.path, file.content);
  if (isRootSpecCandidate(file.path)) return 'swagger';
  if (isOpenApiRootContent(file.content, file.path)) return 'swagger';
  if (isYamlPath(file.path) || isJsonPath(file.path)) {
    if (isReferencedOpenApiFragment(files, file)) return 'swagger';
  }
  return format;
}
