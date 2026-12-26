import type {
  GitDiffFile,
  GitDiffHunk,
  GitDiffLine,
  GitFileStatusCode
} from './types';

export const LARGE_FILE_BYTES = 1_048_576; // 1 MiB
export const LARGE_FILE_LINES = 5_000;

const BINARY_EXTS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.ico', '.icns',
  '.pdf', '.zip', '.tar', '.gz', '.7z', '.rar', '.vsix', '.wasm',
  '.woff', '.woff2', '.ttf', '.otf', '.eot',
  '.mp3', '.wav', '.mp4', '.mov', '.webm', '.avi',
  '.exe', '.dll', '.so', '.dylib', '.dmg', '.bin', '.lockb'
]);

const HUNK_HEADER_RE = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$/;

export function splitLines(text: string): string[] {
  if (!text) return [];
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines;
}

export function detectLineEnding(text: string): 'CRLF' | 'LF' | 'mixed' | 'none' {
  if (!text) return 'none';
  const hasCrlf = /\r\n/.test(text);
  const hasBareLf = /(^|[^\r])\n/.test(text);
  if (hasCrlf && hasBareLf) return 'mixed';
  if (hasCrlf) return 'CRLF';
  if (hasBareLf) return 'LF';
  return 'none';
}

export function formatBytesLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isBinaryPath(path: string): boolean {
  const dot = path.lastIndexOf('.');
  if (dot < 0) return false;
  return BINARY_EXTS.has(path.slice(dot).toLowerCase());
}

export function isImagePath(path: string): boolean {
  const lower = path.toLowerCase();
  return (
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.gif') ||
    lower.endsWith('.webp') ||
    lower.endsWith('.bmp') ||
    lower.endsWith('.ico')
  );
}

export function isLargeFileText(text: string): boolean {
  if (text.length > LARGE_FILE_BYTES) return true;
  let lineCount = 0;
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) {
      lineCount += 1;
      if (lineCount > LARGE_FILE_LINES) return true;
    }
  }
  return false;
}

export interface RawDiffOp {
  kind: 'ctx' | 'add' | 'del';
  content: string;
  oldLine: number | null;
  newLine: number | null;
}

function normalizeForWsCompare(line: string): string {
  return line.replace(/[ \t]+/g, ' ').trim();
}

/**
 * Computes line-level diff operations using LCS with prefix/suffix trimming.
 * Falls back cleanly to a single replace block on huge files to stay responsive.
 */
export function computeLineDiff(
  oldLines: string[],
  newLines: string[],
  opts: { ignoreWhitespace?: boolean } = {}
): RawDiffOp[] {
  const eq = (a: string, b: string): boolean =>
    opts.ignoreWhitespace ? normalizeForWsCompare(a) === normalizeForWsCompare(b) : a === b;

  let start = 0;
  while (start < oldLines.length && start < newLines.length && eq(oldLines[start], newLines[start])) {
    start++;
  }

  let oldEnd = oldLines.length;
  let newEnd = newLines.length;
  while (oldEnd > start && newEnd > start && eq(oldLines[oldEnd - 1], newLines[newEnd - 1])) {
    oldEnd--;
    newEnd--;
  }

  const ops: RawDiffOp[] = [];
  for (let i = 0; i < start; i++) {
    ops.push({ kind: 'ctx', content: newLines[i], oldLine: i + 1, newLine: i + 1 });
  }

  const aLen = oldEnd - start;
  const bLen = newEnd - start;

  if (aLen === 0) {
    for (let j = 0; j < bLen; j++) {
      ops.push({ kind: 'add', content: newLines[start + j], oldLine: null, newLine: start + j + 1 });
    }
  } else if (bLen === 0) {
    for (let i = 0; i < aLen; i++) {
      ops.push({ kind: 'del', content: oldLines[start + i], oldLine: start + i + 1, newLine: null });
    }
  } else if (aLen * bLen > 160_000) {
    // Bound DP memory on very large edits.
    for (let i = 0; i < aLen; i++) {
      ops.push({ kind: 'del', content: oldLines[start + i], oldLine: start + i + 1, newLine: null });
    }
    for (let j = 0; j < bLen; j++) {
      ops.push({ kind: 'add', content: newLines[start + j], oldLine: null, newLine: start + j + 1 });
    }
  } else {
    const dp = new Int32Array((aLen + 1) * (bLen + 1));
    const stride = bLen + 1;
    for (let i = aLen - 1; i >= 0; i--) {
      for (let j = bLen - 1; j >= 0; j--) {
        if (eq(oldLines[start + i], newLines[start + j])) {
          dp[i * stride + j] = dp[(i + 1) * stride + j + 1] + 1;
        } else {
          const down = dp[(i + 1) * stride + j];
          const right = dp[i * stride + j + 1];
          dp[i * stride + j] = down >= right ? down : right;
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < aLen && j < bLen) {
      if (eq(oldLines[start + i], newLines[start + j])) {
        ops.push({
          kind: 'ctx',
          content: newLines[start + j],
          oldLine: start + i + 1,
          newLine: start + j + 1
        });
        i++;
        j++;
      } else if (dp[(i + 1) * stride + j] >= dp[i * stride + j + 1]) {
        ops.push({ kind: 'del', content: oldLines[start + i], oldLine: start + i + 1, newLine: null });
        i++;
      } else {
        ops.push({ kind: 'add', content: newLines[start + j], oldLine: null, newLine: start + j + 1 });
        j++;
      }
    }
    while (i < aLen) {
      ops.push({ kind: 'del', content: oldLines[start + i], oldLine: start + i + 1, newLine: null });
      i++;
    }
    while (j < bLen) {
      ops.push({ kind: 'add', content: newLines[start + j], oldLine: null, newLine: start + j + 1 });
      j++;
    }
  }

  const tailCount = oldLines.length - oldEnd;
  for (let k = 0; k < tailCount; k++) {
    ops.push({
      kind: 'ctx',
      content: newLines[newEnd + k],
      oldLine: oldEnd + k + 1,
      newLine: newEnd + k + 1
    });
  }

  return ops;
}

export function formatHunkHeader(
  oldStart: number,
  oldCount: number,
  newStart: number,
  newCount: number,
  label = ''
): string {
  const fmt = (s: number, c: number) => (c === 1 ? `${s}` : `${s},${c}`);
  const suffix = label ? ` ${label}` : '';
  return `@@ -${fmt(oldStart, oldCount)} +${fmt(newStart, newCount)} @@${suffix}`;
}

export function buildUnifiedHunks(
  oldText: string,
  newText: string,
  opts: { context?: number; ignoreWhitespace?: boolean; entireFile?: boolean; staged?: boolean } = {}
): GitDiffHunk[] {
  const oldLines = splitLines(oldText);
  const newLines = splitLines(newText);
  const ops = computeLineDiff(oldLines, newLines, { ignoreWhitespace: opts.ignoreWhitespace });
  const hasChange = ops.some((o) => o.kind !== 'ctx');
  if (!hasChange) return [];

  const context = opts.entireFile ? Math.max(oldLines.length, newLines.length) : (opts.context ?? 3);

  const changeIndices: number[] = [];
  for (let i = 0; i < ops.length; i++) {
    if (ops[i].kind !== 'ctx') changeIndices.push(i);
  }

  const ranges: Array<[number, number]> = [];
  for (const idx of changeIndices) {
    const lo = Math.max(0, idx - context);
    const hi = Math.min(ops.length - 1, idx + context);
    const prev = ranges[ranges.length - 1];
    if (prev && lo <= prev[1] + 1) {
      prev[1] = Math.max(prev[1], hi);
    } else {
      ranges.push([lo, hi]);
    }
  }

  return ranges.map(([lo, hi], index) => {
    const slice = ops.slice(lo, hi + 1);
    const oldStart =
      slice.find((l) => l.oldLine !== null)?.oldLine ??
      (oldLines.length === 0 ? 0 : Math.min(oldLines.length, 1));
    const newStart =
      slice.find((l) => l.newLine !== null)?.newLine ??
      (newLines.length === 0 ? 0 : Math.min(newLines.length, 1));
    const oldCount = slice.filter((l) => l.kind !== 'add').length;
    const newCount = slice.filter((l) => l.kind !== 'del').length;
    const lines: GitDiffLine[] = slice.map((l) => ({
      kind: l.kind,
      content: l.content,
      oldLine: l.oldLine,
      newLine: l.newLine
    }));

    return {
      id: `h-${index}-${oldStart}-${newStart}`,
      header: formatHunkHeader(oldStart, oldCount, newStart, newCount),
      oldStart,
      oldCount,
      newStart,
      newCount,
      lines,
      staged: opts.staged
    };
  });
}

export function countHunkTotals(hunks: GitDiffHunk[]): { additions: number; deletions: number } {
  let additions = 0;
  let deletions = 0;
  for (const hunk of hunks) {
    for (const line of hunk.lines) {
      if (line.kind === 'add') additions++;
      else if (line.kind === 'del') deletions++;
    }
  }
  return { additions, deletions };
}

export function parseUnifiedDiff(
  raw: string,
  fallbackPath: string,
  fallbackStatus: GitFileStatusCode = 'M',
  staged = false
): GitDiffFile {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  let renamedFrom: string | undefined;
  let similarity: number | undefined;
  let oldMode: string | undefined;
  let newMode: string | undefined;
  let isBinary = false;
  let status: GitFileStatusCode = fallbackStatus;
  let path = fallbackPath;
  const hunks: GitDiffHunk[] = [];

  let currentHunk: GitDiffHunk | null = null;
  let oldCursor = 0;
  let newCursor = 0;
  let hunkIdx = 0;

  for (const line of lines) {
    if (line.startsWith('diff --git ')) {
      currentHunk = null;
      continue;
    }
    if (!currentHunk) {
      if (line.startsWith('rename from ')) {
        renamedFrom = line.slice('rename from '.length);
        status = 'R';
        continue;
      }
      if (line.startsWith('rename to ')) {
        path = line.slice('rename to '.length);
        status = 'R';
        continue;
      }
      if (line.startsWith('similarity index ')) {
        const parsed = parseInt(line.slice('similarity index '.length), 10);
        if (Number.isFinite(parsed)) similarity = parsed;
        continue;
      }
      if (line.startsWith('old mode ')) {
        oldMode = line.slice('old mode '.length).trim();
        continue;
      }
      if (line.startsWith('new mode ')) {
        newMode = line.slice('new mode '.length).trim();
        continue;
      }
      if (line.startsWith('new file mode ')) {
        status = 'A';
        continue;
      }
      if (line.startsWith('deleted file mode ')) {
        status = 'D';
        continue;
      }
      if (line.startsWith('Binary files ') || line.startsWith('GIT binary patch')) {
        isBinary = true;
        continue;
      }
    }

    const headerMatch = HUNK_HEADER_RE.exec(line);
    if (headerMatch) {
      const oldStart = parseInt(headerMatch[1], 10);
      const oldCount = headerMatch[2] === undefined ? 1 : parseInt(headerMatch[2], 10);
      const newStart = parseInt(headerMatch[3], 10);
      const newCount = headerMatch[4] === undefined ? 1 : parseInt(headerMatch[4], 10);
      oldCursor = oldStart;
      newCursor = newStart;
      currentHunk = {
        id: `h-${hunkIdx++}-${oldStart}-${newStart}`,
        header: line,
        oldStart,
        oldCount,
        newStart,
        newCount,
        lines: [],
        staged
      };
      hunks.push(currentHunk);
      continue;
    }

    if (!currentHunk) continue;

    if (line.startsWith('\\ No newline at end of file')) {
      currentHunk.noNewlineAtEof = true;
      continue;
    }
    if (line.startsWith('+')) {
      currentHunk.lines.push({
        kind: 'add',
        content: line.slice(1),
        oldLine: null,
        newLine: newCursor++
      });
    } else if (line.startsWith('-')) {
      currentHunk.lines.push({
        kind: 'del',
        content: line.slice(1),
        oldLine: oldCursor++,
        newLine: null
      });
    } else if (line.startsWith(' ')) {
      currentHunk.lines.push({
        kind: 'ctx',
        content: line.slice(1),
        oldLine: oldCursor++,
        newLine: newCursor++
      });
    }
  }

  const { additions, deletions } = countHunkTotals(hunks);
  const modeChange = oldMode && newMode && oldMode !== newMode ? `${oldMode} → ${newMode}` : undefined;

  return {
    path,
    status,
    renamedFrom,
    similarity,
    modeChange,
    binary: isBinary
      ? {
          mime: isImagePath(path) ? 'image' : 'application/octet-stream',
          oldSizeBytes: 0,
          newSizeBytes: 0
        }
      : null,
    hunks,
    additions,
    deletions,
    raw
  };
}

export function formatUnifiedDiff(path: string, hunks: GitDiffHunk[]): string {
  const out = [`diff --git a/${path} b/${path}`, `--- a/${path}`, `+++ b/${path}`];
  for (const hunk of hunks) {
    out.push(hunk.header);
    for (const line of hunk.lines) {
      const prefix = line.kind === 'add' ? '+' : line.kind === 'del' ? '-' : ' ';
      out.push(`${prefix}${line.content}`);
    }
    if (hunk.noNewlineAtEof) {
      out.push('\\ No newline at end of file');
    }
  }
  return out.join('\n') + '\n';
}
