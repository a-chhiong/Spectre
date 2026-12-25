import { parseDocument } from 'yaml';
import type { WorkspaceFile } from '../../types/workspace';
import {
  dirname,
  isDbmlPath,
  isJsonPath,
  isMarkdownPath,
  isYamlPath,
  resolvePath
} from '../workspace/path-utils';
import { resolvePlantUmlFencesDetailed, resolvePlantUmlIncludes } from '../diagrams/plantuml-includes';

export type DiagnosticSeverity = 'error' | 'warning' | 'info';

export interface WorkspaceDiagnostic {
  from: number;
  to: number;
  severity: DiagnosticSeverity;
  message: string;
  source?: string;
}

function clampRange(content: string, from: number, to: number): [number, number] {
  const max = content.length;
  const start = Math.max(0, Math.min(from, max));
  const end = Math.max(start, Math.min(to, max));
  return [start, end];
}

function lineRange(content: string, line: number, column = 0, length = 1): [number, number] {
  const lines = content.split('\n');
  const target = Math.max(0, Math.min(line, lines.length - 1));
  let offset = 0;
  for (let i = 0; i < target; i++) offset += lines[i].length + 1;
  const lineLen = lines[target]?.length ?? 0;
  const col = Math.max(0, Math.min(column, lineLen));
  const from = offset + col;
  const to = Math.min(offset + lineLen, from + Math.max(1, length));
  return clampRange(content, from, to);
}

function parseJsonErrorOffset(message: string, content: string): number {
  const posMatch = message.match(/position\s+(\d+)/i);
  if (posMatch) return Number(posMatch[1]);
  const lineCol = message.match(/line\s+(\d+)\s+column\s+(\d+)/i);
  if (lineCol) {
    const line = Number(lineCol[1]) - 1;
    const col = Number(lineCol[2]) - 1;
    const lines = content.split('\n');
    let offset = 0;
    for (let i = 0; i < Math.min(line, lines.length); i++) offset += lines[i].length + 1;
    return offset + col;
  }
  return 0;
}

function checkLocalRefs(
  path: string,
  content: string,
  files: WorkspaceFile[],
  diagnostics: WorkspaceDiagnostic[]
): void {
  const refPattern = /\$ref["']?\s*:\s*["']([^"']+)["']/g;
  let match: RegExpExecArray | null;
  while ((match = refPattern.exec(content)) !== null) {
    const rawRef = match[1];
    if (!rawRef || rawRef.startsWith('#') || /^https?:\/\//i.test(rawRef)) continue;
    const [refPath, pointer] = rawRef.split('#');
    if (!refPath) continue;
    const resolved = resolvePath(dirname(path), refPath, true);
    const target = files.find(
      (f) => f.type === 'file' && (f.path === resolved || f.path === resolved + '.yaml' || f.path === resolved + '.yml' || f.path === resolved + '.json')
    );
    const markerStart = match.index + match[0].indexOf(rawRef);
    const [from, to] = clampRange(content, markerStart, markerStart + rawRef.length);
    if (!target) {
      diagnostics.push({
        from,
        to,
        severity: 'error',
        message: `Referenced file not found: ${resolved}`,
        source: 'workspace'
      });
      continue;
    }
    if (pointer) {
      const lastSegment = pointer
        .split('/')
        .filter(Boolean)
        .pop()
        ?.replace(/~1/g, '/')
        .replace(/~0/g, '~');
      if (lastSegment) {
        const escaped = lastSegment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const keyPattern = new RegExp(`["']?${escaped}["']?\\s*:|<${escaped}>`);
        if (!keyPattern.test(target.content)) {
          diagnostics.push({
            from,
            to,
            severity: 'warning',
            message: `Pointer "${pointer}" not found in ${target.path}`,
            source: 'workspace'
          });
        }
      }
    }
  }
}

function diagnoseYamlOrJson(
  path: string,
  content: string,
  files: WorkspaceFile[]
): WorkspaceDiagnostic[] {
  const diagnostics: WorkspaceDiagnostic[] = [];
  if (isJsonPath(path)) {
    try {
      JSON.parse(content);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const offset = parseJsonErrorOffset(message, content);
      const [from, to] = clampRange(content, offset, offset + 1);
      diagnostics.push({ from, to, severity: 'error', message, source: 'json' });
      return diagnostics;
    }
  } else if (isYamlPath(path)) {
    try {
      const doc = parseDocument(content);
      for (const error of doc.errors) {
        const pos = (error as unknown as { pos?: [number, number] }).pos;
        const fromOffset = Array.isArray(pos) && typeof pos[0] === 'number' ? pos[0] : 0;
        const toOffset = Array.isArray(pos) && typeof pos[1] === 'number' ? pos[1] : fromOffset + 1;
        const [from, to] = clampRange(content, fromOffset, toOffset);
        diagnostics.push({
          from,
          to,
          severity: 'error',
          message: error.message.split('\n')[0],
          source: 'yaml'
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const [from, to] = lineRange(content, 0, 0, 1);
      diagnostics.push({ from, to, severity: 'error', message, source: 'yaml' });
    }
  }
  checkLocalRefs(path, content, files, diagnostics);
  return diagnostics;
}

function diagnoseMarkdown(
  path: string,
  content: string,
  files: WorkspaceFile[]
): WorkspaceDiagnostic[] {
  const diagnostics: WorkspaceDiagnostic[] = [];
  const lines = content.split('\n');
  let offset = 0;
  let fence: { char: string; line: number; offset: number } | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const ch = fenceMatch[1][0];
      if (!fence) {
        fence = { char: ch, line: i, offset };
      } else if (fence.char === ch) {
        fence = null;
      }
    }
    offset += line.length + 1;
  }

  if (fence) {
    const [from, to] = clampRange(content, fence.offset, fence.offset + 3);
    diagnostics.push({
      from,
      to,
      severity: 'warning',
      message: 'Unclosed fenced code block',
      source: 'markdown'
    });
  }

  const plantUml = resolvePlantUmlFencesDetailed(content, path, files);
  for (const error of plantUml.errors) {
    const line = Math.max(1, error.line || 1);
    const [from, to] = lineRange(content, line - 1, 0, 1);
    diagnostics.push({
      from,
      to,
      severity: 'warning',
      message: error.filePath && error.filePath !== path
        ? `${error.message} (${error.filePath})`
        : error.message,
      source: 'plantuml'
    });
  }
  return diagnostics;
}

function diagnosePlantUml(
  path: string,
  content: string,
  files: WorkspaceFile[]
): WorkspaceDiagnostic[] {
  const resolved = resolvePlantUmlIncludes(content, path, files);
  return resolved.errors.map((error) => {
    const isLocalFile = !error.filePath || error.filePath === path;
    const line = isLocalFile && error.line ? error.line : 1;
    const [from, to] = lineRange(content, line - 1, 0, 1);
    return {
      from,
      to,
      severity: 'warning' as const,
      message: isLocalFile ? error.message : `${error.message} (${error.filePath}:${error.line})`,
      source: 'plantuml'
    };
  });
}

function diagnoseDbml(
  path: string,
  content: string,
  files: WorkspaceFile[]
): WorkspaceDiagnostic[] {
  const diagnostics: WorkspaceDiagnostic[] = [];
  const tableNames = new Set<string>();
  for (const file of files) {
    if (file.type !== 'file' || !file.path.toLowerCase().endsWith('.dbml')) continue;
    const re = /\bTable\s+(?:[A-Za-z0-9_]+\.)?["']?([A-Za-z0-9_]+)["']?/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(file.content)) !== null) tableNames.add(m[1]);
  }
  // Braces balance outside line comments.
  let depth = 0;
  let inBlockComment = false;
  let offset = 0;
  for (const line of content.split('\n')) {
    let i = 0;
    while (i < line.length) {
      if (inBlockComment) {
        const end = line.indexOf('*/', i);
        if (end === -1) break;
        inBlockComment = false;
        i = end + 2;
        continue;
      }
      if (line[i] === '/' && line[i + 1] === '/') break;
      if (line[i] === '/' && line[i + 1] === '*') {
        inBlockComment = true;
        i += 2;
        continue;
      }
      if (line[i] === '{') depth++;
      else if (line[i] === '}') depth--;
      i++;
    }
    offset += line.length + 1;
  }
  if (depth > 0) {
    const [from, to] = clampRange(content, content.length - 1, content.length);
    diagnostics.push({ from, to, severity: 'error', message: 'Unclosed `{` block', source: 'dbml' });
  } else if (depth < 0) {
    const closeIdx = content.lastIndexOf('}');
    const [from, to] = clampRange(content, closeIdx, closeIdx + 1);
    diagnostics.push({ from, to, severity: 'error', message: 'Unexpected `}`', source: 'dbml' });
  }

  // Local `use * from './file'` imports.
  const useRe = /use\s+[^'"\n]*from\s+['"]([^'"]+)['"]/g;
  let useMatch: RegExpExecArray | null;
  while ((useMatch = useRe.exec(content)) !== null) {
    const ref = useMatch[1];
    const dir = dirname(path);
    const resolved = resolvePath(dir, ref, true);
    const candidates = [resolved, resolved + '.dbml'];
    const target = files.find((f) => f.type === 'file' && (candidates.includes(f.path) || f.path.endsWith('/' + ref.split('/').pop() + '.dbml')));
    if (!target) {
      const start = useMatch.index + useMatch[0].indexOf(ref);
      const [from, to] = clampRange(content, start, start + ref.length);
      diagnostics.push({
        from,
        to,
        severity: 'error',
        message: `DBML import not found: ${resolved}.dbml`,
        source: 'dbml'
      });
    }
  }

  // Ref targets should resolve to a known table.
  const refRe = /^\s*Ref\b[^:\n]*:\s*(?:["']?([\w.]+)["']?)\s*[<>-]+\s*(?:["']?([\w.]+)["']?)/gm;
  let refMatch: RegExpExecArray | null;
  while ((refMatch = refRe.exec(content)) !== null) {
    for (const endpoint of [refMatch[1], refMatch[2]]) {
      if (!endpoint) continue;
      const table = endpoint.split('.').slice(-2, -1)[0] || endpoint.split('.')[0];
      if (table && !tableNames.has(table)) {
        const start = refMatch.index + refMatch[0].lastIndexOf(endpoint);
        const [from, to] = clampRange(content, start, start + endpoint.length);
        diagnostics.push({
          from,
          to,
          severity: 'warning',
          message: `Unknown table in Ref: ${table}`,
          source: 'dbml'
        });
      }
    }
  }
  return diagnostics;
}

export function computeDiagnostics(
  path: string,
  content: string,
  files: WorkspaceFile[]
): WorkspaceDiagnostic[] {
  if (!path) return [];
  if (isMarkdownPath(path)) return diagnoseMarkdown(path, content, files);
  if (isDbmlPath(path)) return diagnoseDbml(path, content, files);
  const lower = path.toLowerCase();
  if (
    lower.endsWith('.puml') ||
    lower.endsWith('.plantuml') ||
    lower.endsWith('.wsd') ||
    lower.endsWith('.pu') ||
    lower.endsWith('.iuml')
  ) {
    return diagnosePlantUml(path, content, files);
  }
  if (isYamlPath(path) || isJsonPath(path)) return diagnoseYamlOrJson(path, content, files);
  return [];
}
