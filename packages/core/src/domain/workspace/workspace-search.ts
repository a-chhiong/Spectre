import type { WorkspaceFile } from '../../types/workspace';

export interface SearchOptions {
  caseSensitive?: boolean;
  useRegex?: boolean;
  wholeWord?: boolean;
}

export interface SearchMatch {
  path: string;
  line: number; // 1-based
  column: number; // 1-based
  lineText: string;
  matchStart: number; // index in line
  matchEnd: number;
  absoluteStart: number;
  absoluteEnd: number;
}

export interface SearchResult {
  matches: SearchMatch[];
  error?: string;
  truncated?: boolean;
}

function buildPattern(query: string, options: SearchOptions): RegExp {
  let source = options.useRegex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (options.wholeWord) source = `\\b(?:${source})\\b`;
  const flags = options.caseSensitive ? 'g' : 'gi';
  return new RegExp(source, flags);
}

const MAX_MATCHES = 1000;

export function searchWorkspace(
  files: WorkspaceFile[],
  query: string,
  options: SearchOptions = {}
): SearchResult {
  if (!query) return { matches: [] };

  let pattern: RegExp;
  try {
    pattern = buildPattern(query, options);
  } catch (err) {
    return { matches: [], error: err instanceof Error ? err.message : String(err) };
  }

  const matches: SearchMatch[] = [];
  let truncated = false;

  for (const file of files) {
    if (file.type !== 'file') continue;
    if (matches.length >= MAX_MATCHES) {
      truncated = true;
      break;
    }
    const lines = file.content.split('\n');
    let lineOffset = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      pattern.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = pattern.exec(line)) !== null) {
        if (m[0].length === 0) {
          pattern.lastIndex++;
          continue;
        }
        matches.push({
          path: file.path,
          line: i + 1,
          column: m.index + 1,
          lineText: line,
          matchStart: m.index,
          matchEnd: m.index + m[0].length,
          absoluteStart: lineOffset + m.index,
          absoluteEnd: lineOffset + m.index + m[0].length
        });
        if (matches.length >= MAX_MATCHES) {
          truncated = true;
          break;
        }
      }
      if (truncated) break;
      lineOffset += line.length + 1;
    }
  }

  return { matches, truncated };
}

export function replaceInContent(
  content: string,
  query: string,
  replacement: string,
  options: SearchOptions = {}
): { content: string; count: number; error?: string } {
  if (!query) return { content, count: 0 };
  let pattern: RegExp;
  try {
    pattern = buildPattern(query, options);
  } catch (err) {
    return { content, count: 0, error: err instanceof Error ? err.message : String(err) };
  }
  let count = 0;
  let next: string;
  if (options.useRegex) {
    next = content.replace(pattern, (...args) => {
      count++;
      const groups = args.slice(0, -2);
      const offset = typeof args[args.length - 2] === 'number' ? (args[args.length - 2] as number) : 0;
      void offset;
      // JS replace callback arguments: match, p1..pn, offset, string, groups?
      const hasGroups = typeof args[args.length - 1] === 'object' && args[args.length - 1] !== null;
      const captures = groups.slice(1, hasGroups ? groups.length - 1 : groups.length);
      return replacement.replace(/\$(\$|&|\d+)/g, (_all, token: string) => {
        if (token === '$') return '$';
        if (token === '&') return String(groups[0] ?? '');
        const idx = Number(token);
        return idx > 0 && idx <= captures.length ? String(captures[idx - 1] ?? '') : '';
      });
    });
  } else {
    // Literal replacement (avoid `$` interpretation in String.replace).
    next = content.replace(pattern, (...args) => {
      count++;
      void args;
      return replacement;
    });
  }
  return { content: next, count };
}
