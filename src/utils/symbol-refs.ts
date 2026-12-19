import { isDbmlPath, isJsonPath, isMarkdownPath, isYamlPath } from './path-utils';

const WORD_CHAR = /[A-Za-z0-9_$-]/;

export function getWordAt(content: string, offset: number): { word: string; from: number; to: number } | null {
  if (!content) return null;
  let pos = Math.max(0, Math.min(offset, content.length));
  // If the cursor sits right after a word, step back into it.
  if (pos > 0 && !WORD_CHAR.test(content[pos] || '') && WORD_CHAR.test(content[pos - 1] || '')) {
    pos--;
  }
  if (!WORD_CHAR.test(content[pos] || '')) return null;
  let from = pos;
  let to = pos + 1;
  while (from > 0 && WORD_CHAR.test(content[from - 1])) from--;
  while (to < content.length && WORD_CHAR.test(content[to])) to++;
  return { word: content.slice(from, to), from, to };
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function replaceSymbol(
  content: string,
  symbol: string,
  replacement: string
): { content: string; count: number } {
  if (!symbol) return { content, count: 0 };
  const pattern = new RegExp(`(?<![A-Za-z0-9_$-])${escapeRegExp(symbol)}(?![A-Za-z0-9_$-])`, 'g');
  let count = 0;
  const next = content.replace(pattern, () => {
    count++;
    return replacement;
  });
  return { content: next, count };
}

/** Find a likely 1-based definition line for a symbol in a file. */
export function findDefinitionLine(path: string, content: string, symbol: string): number | null {
  if (!symbol) return null;
  const escaped = escapeRegExp(symbol);
  const patterns: RegExp[] = [];
  if (isDbmlPath(path)) {
    patterns.push(
      new RegExp(`^\\s*(?:Table|Enum|TableGroup|Project)\\s+["']?${escaped}["']?\\b`, 'i'),
      new RegExp(`^\\s*${escaped}\\s*\\{`, 'i')
    );
  } else if (isYamlPath(path)) {
    patterns.push(new RegExp(`^\\s*["']?${escaped}["']?\\s*:`));
  } else if (isJsonPath(path)) {
    patterns.push(new RegExp(`^\\s*"${escaped}"\\s*:`));
  } else if (isMarkdownPath(path)) {
    patterns.push(new RegExp(`^\\s*#{1,6}\\s+.*\\b${escaped}\\b`));
  }
  patterns.push(new RegExp(`^\\s*["']?${escaped}["']?\\s*:`));
  const lines = content.split('\n');
  for (const pattern of patterns) {
    for (let i = 0; i < lines.length; i++) {
      if (pattern.test(lines[i])) return i + 1;
    }
  }
  return null;
}

/** Resolve a JSON pointer / $ref fragment to a 1-based line number in a file. */
export function findPointerLine(path: string, content: string, pointer: string): number | null {
  if (!pointer) return null;
  const fragment = pointer.startsWith('#') ? pointer.slice(1) : pointer;
  if (!fragment) return null;
  const segments = fragment
    .split('/')
    .filter((s) => s.length > 0)
    .map((s) => s.replace(/~1/g, '/').replace(/~0/g, '~'));
  if (segments.length === 0) return null;

  const lines = content.split('\n');
  // Prefer matching the full remaining pointer path (e.g. components -> schemas -> User).
  for (let start = 0; start < segments.length; start++) {
    let line = 0;
    let matched = true;
    for (let i = start; i < segments.length; i++) {
      const seg = segments[i];
      const escaped = escapeRegExp(seg);
      const isYaml = isYamlPath(path);
      const re = isYaml
        ? new RegExp(`^\\s*["']?${escaped}["']?\\s*:`)
        : new RegExp(`^\\s*"${escaped}"\\s*:`);
      let found = -1;
      for (let j = line; j < lines.length; j++) {
        if (re.test(lines[j])) {
          found = j;
          break;
        }
      }
      if (found === -1) {
        matched = false;
        break;
      }
      line = found;
    }
    if (matched) return line + 1;
  }

  // Fallback: search for the last segment as a key or assignment.
  const last = escapeRegExp(segments[segments.length - 1]);
  const fallback = new RegExp(`^\\s*["']?${last}["']?\\s*:|\\b${last}\\b`);
  for (let i = 0; i < lines.length; i++) {
    if (fallback.test(lines[i])) return i + 1;
  }
  return null;
}
