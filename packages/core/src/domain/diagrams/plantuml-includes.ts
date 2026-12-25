import type { WorkspaceFile } from '../../types/workspace';
import { dirname, resolvePath } from '../workspace/path-utils';

export interface PlantUmlIncludeError {
  message: string;
  line?: number;
  filePath?: string;
  target?: string;
}

export interface PlantUmlIncludeResult {
  source: string;
  includedPaths: string[];
  errors: PlantUmlIncludeError[];
}

export interface PlantUmlIncludeOptions {
  maxDepth?: number;
  maxTotalBytes?: number;
}

export interface PlantUmlFenceResolveResult {
  markdown: string;
  errors: PlantUmlIncludeError[];
  includedPaths: string[];
}

const INCLUDE_RE = /^\s*!(include_once|include_many|include|includesub)\s+(.+?)\s*$/i;
const THEME_RE = /^\s*!theme\s+([A-Za-z0-9_.-]+)\s+from\s+(.+?)\s*$/i;
const STARTSUB_RE = /^\s*!startsub\s+(\S+)\s*$/i;
const ENDSUB_RE = /^\s*!endsub\b/i;

function unquote(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function isExternalDirectiveTarget(target: string): boolean {
  if (!target) return true;
  if (/^https?:\/\//i.test(target)) return true;
  if (target.startsWith('<') && target.endsWith('>')) return true;
  if (target.startsWith('$')) return true;
  return false;
}

function parseIncludeArgument(rawArg: string): { target: string; subpart?: string } {
  const arg = unquote(rawArg);
  const bang = arg.lastIndexOf('!');
  if (bang > 0) {
    const target = arg.slice(0, bang).trim();
    const subpart = arg.slice(bang + 1).trim();
    if (target && subpart) return { target, subpart };
  }
  return { target: arg };
}

function extractSubpart(content: string, name: string): { found: boolean; content: string } {
  const lines = content.split(/\r?\n/);
  const output: string[] = [];
  let collecting = false;
  let found = false;
  const target = name.toLowerCase();
  for (const line of lines) {
    const startMatch = STARTSUB_RE.exec(line);
    if (startMatch) {
      collecting = startMatch[1].toLowerCase() === target;
      if (collecting) found = true;
      continue;
    }
    if (ENDSUB_RE.test(line)) {
      if (collecting) collecting = false;
      continue;
    }
    if (collecting) output.push(line);
  }
  return { found, content: output.join('\n') };
}

/**
 * Resolves native PlantUML directives (`!include`, `!include_once`, `!include_many`,
 * `!includesub file!name`, and local `!theme name from dir`) against workspace files.
 * Paths are resolved relative to the including file and stay confined to the virtual workspace.
 */
export function resolvePlantUmlIncludes(
  source: string,
  sourcePath: string,
  files: WorkspaceFile[],
  options: PlantUmlIncludeOptions = {}
): PlantUmlIncludeResult {
  const maxDepth = Math.max(1, options.maxDepth ?? 8);
  const maxTotalBytes = Math.max(1024, options.maxTotalBytes ?? 512 * 1024);
  const includedPaths = new Set<string>();
  const errors: PlantUmlIncludeError[] = [];
  const onceIncluded = new Set<string>();
  let totalBytes = 0;

  const byPath = new Map<string, WorkspaceFile>();
  const byLowerPath = new Map<string, WorkspaceFile>();
  for (const file of files) {
    if (file.type !== 'file') continue;
    byPath.set(file.path, file);
    byLowerPath.set(file.path.toLowerCase(), file);
  }

  const lookup = (resolved: string): WorkspaceFile | undefined => {
    const candidates = [resolved];
    if (!/\.[a-z0-9]+$/i.test(resolved)) {
      candidates.push(resolved + '.puml', resolved + '.iuml', resolved + '.plantuml');
    }
    for (const candidate of candidates) {
      const exact = byPath.get(candidate);
      if (exact) return exact;
      const lower = byLowerPath.get(candidate.toLowerCase());
      if (lower) return lower;
    }
    return undefined;
  };

  const processText = (text: string, currentPath: string, depth: number, ancestors: Set<string>): string => {
    const lines = (text || '').split(/\r?\n/);
    const out: string[] = [];
    let inBlockComment = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      if (inBlockComment) {
        out.push(line);
        if (line.includes("'/")) inBlockComment = false;
        continue;
      }
      if (trimmed.startsWith("/'")) {
        out.push(line);
        if (!trimmed.slice(2).includes("'/")) inBlockComment = true;
        continue;
      }
      if (trimmed.startsWith("'") || trimmed.startsWith('//')) {
        out.push(line);
        continue;
      }

      const themeMatch = THEME_RE.exec(line);
      if (themeMatch) {
        const themeName = themeMatch[1];
        const rawDir = unquote(themeMatch[2] ?? '');
        if (isExternalDirectiveTarget(rawDir)) {
          out.push(line);
          continue;
        }
        const cleanDir = rawDir.replace(/[\\/]+$/, '');
        const themeRef = `${cleanDir ? cleanDir + '/' : ''}puml-theme-${themeName}.puml`;
        const resolved = resolvePath(dirname(currentPath), themeRef, true);
        const file = lookup(resolved);
        if (!file) {
          errors.push({
            message: `PlantUML theme file not found: ${resolved}`,
            line: i + 1,
            filePath: currentPath,
            target: resolved
          });
          out.push(`' [Spectre] Missing PlantUML theme: ${themeRef}`);
          continue;
        }
        includedPaths.add(file.path);
        if (ancestors.has(file.path)) {
          errors.push({ message: `Circular PlantUML include skipped: ${file.path}`, line: i + 1, filePath: currentPath, target: file.path });
          out.push(`' [Spectre] Circular include skipped: ${themeRef}`);
          continue;
        }
        if (depth >= maxDepth) {
          errors.push({ message: `PlantUML include depth limit (${maxDepth}) exceeded`, line: i + 1, filePath: currentPath, target: file.path });
          out.push(`' [Spectre] Include depth limit reached: ${themeRef}`);
          continue;
        }
        if (totalBytes + file.content.length > maxTotalBytes) {
          errors.push({ message: 'PlantUML include total size limit exceeded', line: i + 1, filePath: currentPath, target: file.path });
          out.push(`' [Spectre] Include size limit reached: ${themeRef}`);
          continue;
        }
        totalBytes += file.content.length;
        const nextAncestors = new Set(ancestors);
        nextAncestors.add(file.path);
        out.push(processText(file.content, file.path, depth + 1, nextAncestors).replace(/\n+$/, ''));
        continue;
      }

      const includeMatch = INCLUDE_RE.exec(line);
      if (includeMatch) {
        const kind = includeMatch[1].toLowerCase();
        const { target, subpart } = parseIncludeArgument(includeMatch[2] ?? '');
        if (!target || isExternalDirectiveTarget(target)) {
          out.push(line);
          continue;
        }
        if (kind === 'includesub' && !subpart) {
          errors.push({ message: 'PlantUML !includesub requires file!subpart syntax', line: i + 1, filePath: currentPath, target });
          out.push(line);
          continue;
        }
        const resolved = resolvePath(dirname(currentPath), target, true);
        const file = lookup(resolved);
        if (!file) {
          errors.push({ message: `PlantUML include not found: ${resolved}`, line: i + 1, filePath: currentPath, target: resolved });
          out.push(`' [Spectre] Missing PlantUML include: ${target}`);
          continue;
        }
        includedPaths.add(file.path);
        if (kind === 'include_once') {
          if (onceIncluded.has(file.path)) continue;
          onceIncluded.add(file.path);
        } else {
          onceIncluded.add(file.path);
        }
        if (ancestors.has(file.path)) {
          errors.push({ message: `Circular PlantUML include skipped: ${file.path}`, line: i + 1, filePath: currentPath, target: file.path });
          out.push(`' [Spectre] Circular include skipped: ${target}`);
          continue;
        }
        if (depth >= maxDepth) {
          errors.push({ message: `PlantUML include depth limit (${maxDepth}) exceeded`, line: i + 1, filePath: currentPath, target: file.path });
          out.push(`' [Spectre] Include depth limit reached: ${target}`);
          continue;
        }
        let includedContent = file.content;
        if (subpart) {
          const extracted = extractSubpart(file.content, subpart);
          if (!extracted.found) {
            errors.push({ message: `PlantUML subpart "!${subpart}" not found in ${file.path}`, line: i + 1, filePath: currentPath, target: file.path });
            out.push(`' [Spectre] Subpart not found: ${target}!${subpart}`);
            continue;
          }
          includedContent = extracted.content;
        }
        if (totalBytes + includedContent.length > maxTotalBytes) {
          errors.push({ message: 'PlantUML include total size limit exceeded', line: i + 1, filePath: currentPath, target: file.path });
          out.push(`' [Spectre] Include size limit reached: ${target}`);
          continue;
        }
        totalBytes += includedContent.length;
        const nextAncestors = new Set(ancestors);
        nextAncestors.add(file.path);
        out.push(processText(includedContent, file.path, depth + 1, nextAncestors).replace(/\n+$/, ''));
        continue;
      }

      out.push(line);
    }
    return out.join('\n');
  };

  const resolvedSource = processText(source, sourcePath, 0, new Set([sourcePath]));
  return { source: resolvedSource, includedPaths: [...includedPaths], errors };
}

/**
 * Expands native PlantUML include directives inside fenced `plantuml` / `puml`
 * code blocks of a Markdown document, leaving all other content untouched.
 */
export function resolvePlantUmlFencesDetailed(
  markdown: string,
  sourcePath: string,
  files: WorkspaceFile[],
  options: PlantUmlIncludeOptions = {}
): PlantUmlFenceResolveResult {
  const source = markdown || '';
  if (!/!(?:include|theme)/i.test(source)) {
    return { markdown: source, errors: [], includedPaths: [] };
  }
  const lines = source.split('\n');
  const output: string[] = [];
  const errors: PlantUmlIncludeError[] = [];
  const includedPaths = new Set<string>();

  let fenceChar: string | null = null;
  let fenceLen = 0;
  let fenceLang = '';
  let fenceStartLine = -1;
  let blockLines: string[] = [];

  const flushBlock = (closingLine?: string) => {
    if (fenceLang === 'plantuml' || fenceLang === 'puml') {
      const content = blockLines.join('\n');
      const resolved = resolvePlantUmlIncludes(content, sourcePath, files, options);
      for (const error of resolved.errors) {
        errors.push({
          ...error,
          line: error.line ? fenceStartLine + 1 + error.line : fenceStartLine + 1
        });
      }
      for (const p of resolved.includedPaths) includedPaths.add(p);
      output.push(...resolved.source.split('\n'));
    } else {
      output.push(...blockLines);
    }
    if (closingLine !== undefined) output.push(closingLine);
    fenceChar = null;
    fenceLen = 0;
    fenceLang = '';
    fenceStartLine = -1;
    blockLines = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!fenceChar) {
      const open = /^\s*(`{3,}|~{3,})\s*(.*)$/.exec(line);
      if (open) {
        fenceChar = open[1][0];
        fenceLen = open[1].length;
        fenceLang = (open[2].trim().split(/\s+/)[0] || '').toLowerCase();
        fenceStartLine = i;
        blockLines = [];
        output.push(line);
      } else {
        output.push(line);
      }
      continue;
    }

    const close = /^\s*(`{3,}|~{3,})\s*$/.exec(line);
    if (close && close[1][0] === fenceChar && close[1].length >= fenceLen) {
      flushBlock(line);
    } else {
      blockLines.push(line);
    }
  }
  if (fenceChar) flushBlock();
  return { markdown: output.join('\n'), errors, includedPaths: [...includedPaths] };
}

export function resolvePlantUmlFences(
  markdown: string,
  sourcePath: string,
  files: WorkspaceFile[],
  options: PlantUmlIncludeOptions = {}
): string {
  return resolvePlantUmlFencesDetailed(markdown, sourcePath, files, options).markdown;
}
