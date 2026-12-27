import type { GitDiffHunk } from './types';
import { formatHunkHeader, splitLines } from './diff';

/**
 * Builds a unified patch for a single complete hunk suitable for
 * `git apply --cached --unidiff-zero` (or `-R` when unstaging/discarding).
 */
export function buildHunkPatch(path: string, hunk: GitDiffHunk): string {
  const body: string[] = [];
  let oldCount = 0;
  let newCount = 0;
  for (const line of hunk.lines) {
    if (line.kind === 'add') {
      body.push(`+${line.content}`);
      newCount++;
    } else if (line.kind === 'del') {
      body.push(`-${line.content}`);
      oldCount++;
    } else {
      body.push(` ${line.content}`);
      oldCount++;
      newCount++;
    }
  }
  if (hunk.noNewlineAtEof) {
    body.push('\\ No newline at end of file');
  }

  const header = formatHunkHeader(hunk.oldStart, oldCount, hunk.newStart, newCount);
  return [
    `diff --git a/${path} b/${path}`,
    `--- a/${path}`,
    `+++ b/${path}`,
    header,
    ...body
  ].join('\n') + '\n';
}

/**
 * Synthesizes a valid partial-hunk unified patch for Fork-style line-level
 * staging, unstaging, or discarding.
 *
 * When `reverse` is false (staging a subset of unstaged lines):
 * - Selected `+` stays `+`; unselected `+` is omitted.
 * - Selected `-` stays `-`; unselected `-` becomes context ` `.
 *
 * When `reverse` is true (unstaging or discarding a subset of lines):
 * - Call with `git apply -R --unidiff-zero` so selected `+` is removed and
 *   selected `-` is restored while unselected lines remain untouched:
 *   - For `unstaging` (reversing staged index lines against index):
 *     selected `+` stays `+`, unselected `+` becomes context ` `.
 *     selected `-` stays `-`, unselected `-` is omitted.
 *   - For `discarding` (reversing working-tree lines against working tree):
 *     selected `+` stays `+`, unselected `+` becomes context ` `.
 *     selected `-` stays `-`, unselected `-` is omitted.
 */
export function buildSelectedLinesPatch(
  path: string,
  hunk: GitDiffHunk,
  selectedIndices: Iterable<number>,
  reverse = false
): string | null {
  const selected = new Set(selectedIndices);
  if (selected.size === 0) return null;

  const body: string[] = [];
  let hasChanges = false;
  let oldCount = 0;
  let newCount = 0;

  // For reverse patches (`git apply -R`), lines inside the working/index file
  // are the "new" side of the diff.
  for (let i = 0; i < hunk.lines.length; i++) {
    const line = hunk.lines[i];
    const isSelected = selected.has(i);
    if (line.kind === 'ctx') {
      body.push(` ${line.content}`);
      oldCount++;
      newCount++;
    } else if (line.kind === 'add') {
      if (isSelected) {
        body.push(`+${line.content}`);
        newCount++;
        hasChanges = true;
      } else if (reverse) {
        // Line currently exists in target; keep it intact as context.
        body.push(` ${line.content}`);
        oldCount++;
        newCount++;
      }
      // else: omit unselected addition when forward-applying
    } else if (line.kind === 'del') {
      if (isSelected) {
        body.push(`-${line.content}`);
        oldCount++;
        hasChanges = true;
      } else if (!reverse) {
        // Line still exists in target when forward-applying; keep as context.
        body.push(` ${line.content}`);
        oldCount++;
        newCount++;
      }
      // else: omit unselected deletion when reverse-applying (already absent)
    }
  }

  if (!hasChanges) return null;

  const oldStart = oldCount === 0 ? Math.max(0, hunk.oldStart - 1) : hunk.oldStart;
  const newStart = newCount === 0 ? Math.max(0, hunk.newStart - 1) : hunk.newStart;
  const header = formatHunkHeader(oldStart, oldCount, newStart, newCount);

  return [
    `diff --git a/${path} b/${path}`,
    `--- a/${path}`,
    `+++ b/${path}`,
    header,
    ...body
  ].join('\n') + '\n';
}

/**
 * Applies a hunk (or selected line subset) directly to text in memory.
 * Used by BrowserSandboxGitProvider for real hunk & line-level staging/discarding.
 */
export function applyHunkToText(
  sourceText: string,
  hunk: GitDiffHunk,
  selectedIndices?: Iterable<number>,
  reverse = false
): string {
  const lines = splitLines(sourceText);
  const hadTrailingNewline = sourceText.endsWith('\n') || sourceText.length === 0;
  const selected = selectedIndices ? new Set(selectedIndices) : null;

  const isChosen = (index: number): boolean => (selected ? selected.has(index) : true);

  if (!reverse) {
    // Forward apply: match against old side (oldStart is 1-based; 0 means insert at start)
    const startIdx = Math.max(0, hunk.oldStart === 0 ? 0 : hunk.oldStart - 1);
    const replacement: string[] = [];
    let consumed = 0;

    for (let i = 0; i < hunk.lines.length; i++) {
      const line = hunk.lines[i];
      const chosen = isChosen(i);
      if (line.kind === 'ctx') {
        replacement.push(line.content);
        consumed++;
      } else if (line.kind === 'del') {
        if (!chosen) replacement.push(line.content);
        consumed++;
      } else if (line.kind === 'add') {
        if (chosen) replacement.push(line.content);
      }
    }

    lines.splice(startIdx, consumed, ...replacement);
  } else {
    // Reverse apply: match against new side (newStart is 1-based; 0 means insert at start)
    const startIdx = Math.max(0, hunk.newStart === 0 ? 0 : hunk.newStart - 1);
    const replacement: string[] = [];
    let consumed = 0;

    for (let i = 0; i < hunk.lines.length; i++) {
      const line = hunk.lines[i];
      const chosen = isChosen(i);
      if (line.kind === 'ctx') {
        replacement.push(line.content);
        consumed++;
      } else if (line.kind === 'add') {
        if (!chosen) replacement.push(line.content);
        consumed++;
      } else if (line.kind === 'del') {
        if (chosen) replacement.push(line.content);
      }
    }

    lines.splice(startIdx, consumed, ...replacement);
  }

  if (lines.length === 0) return '';
  return hadTrailingNewline ? `${lines.join('\n')}\n` : lines.join('\n');
}
