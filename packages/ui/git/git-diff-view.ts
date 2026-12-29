import { LitElement, html, css, type TemplateResult } from 'lit';
import {
  assembleMergedOutput,
  getConflictBlockOutputLines,
  isConflictBlockResolved
} from '../../core/git/merge';
import { formatUnifiedDiff } from '../../core/git/diff';
import type {
  GitConflictBlock,
  GitConflictData,
  GitDiffFile,
  GitDiffHunk,
  GitDiffLine
} from '../../core/git/types';
import { copyPlainText } from '../clipboard';
import { shellIcon, formatColorForPath, formatIconForPath } from '../shell-icons';
import { showToast } from '../toast';
import { gitSharedStyles } from './git-styles';

interface SideBySideRow {
  left: GitDiffLine | null;
  leftIdx: number;
  right: GitDiffLine | null;
  rightIdx: number;
}

type HunkSegment =
  | { kind: 'ctx'; startIdx: number; endIdx: number }
  | { kind: 'change'; id: string; startIdx: number; endIdx: number; changedIndices: number[] };

function maxConsecutiveContext(lines: GitDiffLine[]): number {
  let best = 0;
  let cur = 0;
  for (const l of lines) {
    if (l.kind === 'ctx') {
      cur += 1;
      if (cur > best) best = cur;
    } else {
      cur = 0;
    }
  }
  return best;
}

function segmentHunkIntoClusters(hunk: GitDiffHunk, pad = 2): HunkSegment[] {
  const changed: number[] = [];
  for (let i = 0; i < hunk.lines.length; i++) {
    if (hunk.lines[i].kind !== 'ctx') changed.push(i);
  }
  if (changed.length === 0) {
    return hunk.lines.length > 0 ? [{ kind: 'ctx', startIdx: 0, endIdx: hunk.lines.length - 1 }] : [];
  }
  const rawClusters: Array<{ first: number; last: number; changedIndices: number[] }> = [];
  for (const idx of changed) {
    const prev = rawClusters[rawClusters.length - 1];
    if (prev && idx - prev.last - 1 <= pad * 2) {
      prev.last = idx;
      prev.changedIndices.push(idx);
    } else {
      rawClusters.push({ first: idx, last: idx, changedIndices: [idx] });
    }
  }
  const segments: HunkSegment[] = [];
  let cursor = 0;
  rawClusters.forEach((c, cIdx) => {
    const startIdx = Math.max(cursor, c.first - pad);
    const endIdx = Math.min(hunk.lines.length - 1, c.last + pad);
    if (startIdx > cursor) {
      segments.push({ kind: 'ctx', startIdx: cursor, endIdx: startIdx - 1 });
    }
    segments.push({
      kind: 'change',
      id: rawClusters.length === 1 ? hunk.id : `${hunk.id}:c${cIdx}`,
      startIdx,
      endIdx,
      changedIndices: c.changedIndices
    });
    cursor = endIdx + 1;
  });
  if (cursor < hunk.lines.length) {
    segments.push({ kind: 'ctx', startIdx: cursor, endIdx: hunk.lines.length - 1 });
  }
  return segments;
}

function pairHunkLinesForSideBySide(lines: GitDiffLine[]): SideBySideRow[] {
  const rows: SideBySideRow[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.kind === 'ctx') {
      rows.push({ left: line, leftIdx: i, right: line, rightIdx: i });
      i += 1;
      continue;
    }
    const dels: Array<{ line: GitDiffLine; idx: number }> = [];
    while (i < lines.length && lines[i].kind === 'del') {
      dels.push({ line: lines[i], idx: i });
      i += 1;
    }
    const adds: Array<{ line: GitDiffLine; idx: number }> = [];
    while (i < lines.length && lines[i].kind === 'add') {
      adds.push({ line: lines[i], idx: i });
      i += 1;
    }
    const maxLen = Math.max(dels.length, adds.length);
    for (let k = 0; k < maxLen; k++) {
      rows.push({
        left: dels[k]?.line ?? null,
        leftIdx: dels[k]?.idx ?? -1,
        right: adds[k]?.line ?? null,
        rightIdx: adds[k]?.idx ?? -1
      });
    }
  }
  return rows;
}

function splitInlineChange(oldText: string, newText: string): {
  prefix: string;
  oldMid: string;
  newMid: string;
  suffix: string;
} | null {
  if (!oldText.trim() || !newText.trim()) return null;
  let start = 0;
  const minLen = Math.min(oldText.length, newText.length);
  while (start < minLen && oldText[start] === newText[start]) {
    start += 1;
  }
  let oldEnd = oldText.length;
  let newEnd = newText.length;
  while (oldEnd > start && newEnd > start && oldText[oldEnd - 1] === newText[newEnd - 1]) {
    oldEnd -= 1;
    newEnd -= 1;
  }
  const shared = start + (oldText.length - oldEnd);
  if (shared < 0.3 * Math.max(oldText.length, newText.length)) {
    return null;
  }
  return {
    prefix: oldText.slice(0, start),
    oldMid: oldText.slice(start, oldEnd),
    newMid: newText.slice(start, newEnd),
    suffix: oldText.slice(oldEnd)
  };
}

const TOKEN_KEYWORDS = new Set([
  'table', 'ref', 'project', 'enum', 'tablegroup', 'note', 'indexes',
  'openapi', 'info', 'paths', 'summary', 'get', 'post', 'put', 'delete', 'patch',
  'flowchart', 'graph', 'subgraph', 'direction', 'class', 'section',
  'export', 'import', 'from', 'const', 'let', 'var', 'function', 'return',
  'if', 'else', 'for', 'while', 'switch', 'case', 'async', 'await', 'try', 'catch',
  'interface', 'type', 'true', 'false', 'null'
]);
const TOKEN_TYPES = new Set([
  'uuid', 'varchar', 'timestamp', 'integer', 'int', 'boolean', 'text', 'json',
  'number', 'string', 'pk', 'fk', 'nn', 'uq', 'unique', 'default', 'increment', 'ref'
]);

function isProsePath(path: string): boolean {
  const lower = (path || '').toLowerCase();
  return lower.endsWith('.md') || lower.endsWith('.markdown') || lower.endsWith('.txt');
}

function renderWsParts(str: string, showWs: boolean): Array<string | TemplateResult> {
  if (!showWs) return [str];
  const out: Array<string | TemplateResult> = [];
  let buf = '';
  for (const ch of str) {
    if (ch === ' ') {
      if (buf) { out.push(buf); buf = ''; }
      out.push(html`<span class="ws-mark">·</span>`);
    } else if (ch === '\t') {
      if (buf) { out.push(buf); buf = ''; }
      out.push(html`<span class="ws-mark">→</span>`);
    } else {
      buf += ch;
    }
  }
  if (buf) out.push(buf);
  return out;
}

function renderCodeTokens(
  text: string,
  filePath: string,
  showWs = false
): Array<string | TemplateResult> | string {
  if (!text) return ' ';
  if (isProsePath(filePath)) {
    return showWs ? renderWsParts(text, true) : text;
  }
  const parts: Array<string | TemplateResult> = [];
  const re = /(\/\/[^\n]*)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(...renderWsParts(text.slice(last, m.index), showWs));
    const tok = m[0];
    if (m[1]) parts.push(html`<span class="tok-cmt">${renderWsParts(tok, showWs)}</span>`);
    else if (m[2]) parts.push(html`<span class="tok-str">${renderWsParts(tok, showWs)}</span>`);
    else if (m[3]) parts.push(html`<span class="tok-num">${tok}</span>`);
    else {
      const lower = tok.toLowerCase();
      if (TOKEN_KEYWORDS.has(lower)) parts.push(html`<span class="tok-key">${tok}</span>`);
      else if (TOKEN_TYPES.has(lower)) parts.push(html`<span class="tok-type">${tok}</span>`);
      else parts.push(...renderWsParts(tok, showWs));
    }
    last = m.index + tok.length;
  }
  if (last < text.length) parts.push(...renderWsParts(text.slice(last), showWs));
  return parts.length ? parts : ' ';
}

function tokenizeIntraLine(text: string): string[] {
  return text.match(/\s+|[A-Za-z0-9_]+|[^\sA-Za-z0-9_]+/g) || [];
}

function computeIntraSegments(
  aText: string,
  bText: string
): { left: Array<{ text: string; changed: boolean }>; right: Array<{ text: string; changed: boolean }> } | null {
  const a = tokenizeIntraLine(aText);
  const b = tokenizeIntraLine(bText);
  if (a.length * b.length > 40_000) return null;
  const n = a.length;
  const m = b.length;
  const stride = m + 1;
  const dp = new Uint16Array((n + 1) * stride);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * stride + j] = a[i] === b[j]
        ? dp[(i + 1) * stride + j + 1] + 1
        : Math.max(dp[(i + 1) * stride + j], dp[i * stride + j + 1]);
    }
  }
  const left: Array<{ text: string; changed: boolean }> = [];
  const right: Array<{ text: string; changed: boolean }> = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      left.push({ text: a[i], changed: false });
      right.push({ text: b[j], changed: false });
      i++;
      j++;
    } else if (dp[(i + 1) * stride + j] >= dp[i * stride + j + 1]) {
      left.push({ text: a[i], changed: true });
      i++;
    } else {
      right.push({ text: b[j], changed: true });
      j++;
    }
  }
  while (i < n) left.push({ text: a[i++], changed: true });
  while (j < m) right.push({ text: b[j++], changed: true });
  const merge = (segs: Array<{ text: string; changed: boolean }>) => {
    const out: Array<{ text: string; changed: boolean }> = [];
    for (const seg of segs) {
      const last = out[out.length - 1];
      if (last && last.changed === seg.changed) last.text += seg.text;
      else out.push({ text: seg.text, changed: seg.changed });
    }
    return out;
  };
  return { left: merge(left), right: merge(right) };
}

function renderIntraCode(
  leftText: string,
  rightText: string,
  side: 'left' | 'right',
  filePath: string,
  showWs: boolean
): Array<string | TemplateResult> | string {
  const segs = computeIntraSegments(leftText, rightText);
  if (!segs) return renderCodeTokens(side === 'left' ? leftText : rightText, filePath, showWs);
  const arr = side === 'left' ? segs.left : segs.right;
  const markCls = side === 'left' ? 'tok-del' : 'tok-add';
  const out: Array<string | TemplateResult> = [];
  for (const seg of arr) {
    if (!seg.text) continue;
    if (seg.changed) {
      out.push(html`<mark class=${markCls}>${renderCodeTokens(seg.text, filePath, showWs)}</mark>`);
    } else {
      const rendered = renderCodeTokens(seg.text, filePath, showWs);
      if (Array.isArray(rendered)) out.push(...rendered);
      else out.push(rendered);
    }
  }
  return out;
}

export class SpectreGitDiff extends LitElement {
  static properties = {
    diff: { type: Object },
    conflict: { type: Object },
    sideBySide: { type: Boolean },
    wordWrap: { type: Boolean },
    ignoreWhitespace: { type: Boolean },
    showWhitespace: { type: Boolean },
    contextLines: { type: Number },
    entireFile: { type: Boolean },
    stagedMode: { type: Boolean },
    isClean: { type: Boolean },
    readOnly: { type: Boolean },
    compact: { type: Boolean },
    fileNavIndex: { type: Number },
    fileNavCount: { type: Number },
    overflowOpen: { type: Boolean, state: true },
    selectedLines: { type: Object, state: true },
    activeHunkIdx: { type: Number, state: true },
    activeConflictIdx: { type: Number, state: true },
    hoveredHunkId: { type: String, state: true },
    confirmingDiscardKey: { type: String, state: true }
  };

  declare diff: GitDiffFile | null;
  declare conflict: GitConflictData | null;
  declare sideBySide: boolean;
  declare wordWrap: boolean;
  declare ignoreWhitespace: boolean;
  declare showWhitespace: boolean;
  declare contextLines: number;
  declare entireFile: boolean;
  declare stagedMode: boolean;
  declare isClean: boolean;
  declare readOnly: boolean;
  declare compact: boolean;
  declare fileNavIndex: number;
  declare fileNavCount: number;
  declare overflowOpen: boolean;
  declare selectedLines: Record<string, number[]>;
  declare activeHunkIdx: number;
  declare activeConflictIdx: number;
  declare hoveredHunkId: string;
  declare confirmingDiscardKey: string;

  private lastSelected: { hunkId: string; index: number } | null = null;
  private syncingSbsX = false;
  private syncingSbsY = false;

  static styles = [
    gitSharedStyles,
    css`
      :host {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
        min-width: 0;
        background: var(--bg-editor, #ffffff);
      }
      :host {
        container-type: inline-size;
      }
      .file-info {
        display: flex;
        align-items: center;
        gap: 6px;
        flex: 1;
        min-width: 0;
      }
      .file-path {
        display: inline-flex;
        align-items: baseline;
        min-width: 0;
        font-family: var(--font-mono);
        font-size: 11.5px;
        font-weight: 600;
        overflow: hidden;
        white-space: nowrap;
      }
      .file-path-dir {
        flex: 0 1 auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--text-3, #8a93a0);
        font-weight: 500;
      }
      .file-path-name {
        flex: 0 0 auto;
        white-space: nowrap;
      }
      .file-nav {
        display: inline-flex;
        align-items: center;
        gap: 1px;
        flex-shrink: 0;
        padding-right: 4px;
        border-right: 1px solid var(--border, #e3e6ea);
      }
      .file-nav-count {
        padding: 0 3px;
        font-size: 10px;
        color: var(--text-3, #8a93a0);
        white-space: nowrap;
      }
      .file-nav-prev .ic {
        transform: rotate(180deg);
      }
      .add-c { color: var(--git-add-fg); font-family: var(--font-mono); font-size: 11px; font-weight: 600; }
      .del-c { color: var(--git-del-fg); font-family: var(--font-mono); font-size: 11px; font-weight: 600; }
      .diff-strip {
        position: relative;
        gap: 4px;
        flex-wrap: nowrap;
      }
      .strip-tools {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        flex-shrink: 0;
        min-width: 0;
      }
      .overflow-trigger {
        display: none;
      }
      .tools-menu {
        position: absolute;
        top: calc(100% + 4px);
        right: 6px;
        z-index: 60;
        min-width: 196px;
        padding: 4px;
        border: 1px solid var(--git-border-strong);
        border-radius: 8px;
        background: var(--bg-raised, #ffffff);
        box-shadow: var(--shadow-pop, 0 12px 28px rgba(15, 23, 42, 0.16));
        display: flex;
        flex-direction: column;
        gap: 1px;
      }
      .tools-menu-item {
        display: flex;
        align-items: center;
        gap: 8px;
        width: 100%;
        height: 27px;
        padding: 0 8px;
        border: 0;
        border-radius: 5px;
        background: transparent;
        color: var(--text, #1c2026);
        font-family: var(--font-sans);
        font-size: 11.5px;
        text-align: left;
        cursor: pointer;
        white-space: nowrap;
      }
      .tools-menu-item:hover:not(:disabled) {
        background: var(--git-row-hover);
      }
      .tools-menu-item:disabled {
        opacity: 0.45;
        cursor: default;
      }
      .tools-menu-item[aria-pressed="true"] {
        color: var(--accent-fg, #087f8c);
        font-weight: 600;
      }
      .tools-menu-sep {
        height: 1px;
        margin: 3px 6px;
        background: var(--border, #e3e6ea);
      }
      @container (max-width: 640px) {
        .overflow-trigger { display: inline-flex; }
        .view-extra,
        .actions-secondary { display: none; }
      }
      .diff-tools {
        display: flex;
        align-items: center;
        gap: 1px;
        margin-right: 2px;
        padding-right: 4px;
        border-right: 1px solid var(--border, #e3e6ea);
        flex-shrink: 0;
      }
      .diff-tools-sep {
        width: 1px;
        height: 14px;
        margin: 0 3px;
        background: var(--border, #e3e6ea);
      }
      .ws-mark {
        color: var(--text-3, #8a93a0);
        opacity: 0.72;
        user-select: none;
      }
      .diff-line,
      .sbs-cell,
      .code,
      .ln,
      .hunk-head,
      .merge-code,
      .merge-out {
        font-family: var(--git-code-font, var(--font-mono, Consolas, 'Cascadia Mono', ui-monospace, monospace));
        font-size: var(--git-code-size, 12px);
        line-height: 1.5;
        font-variant-ligatures: none;
      }
      .ln {
        font-size: calc(var(--git-code-size, 12px) - 1px);
      }
      .scroll {
        flex: 1;
        min-height: 0;
        overflow: auto;
        padding: 0;
        background: var(--bg-editor, #ffffff);
      }
      .meta-bar {
        display: flex;
        align-items: center;
        gap: 7px;
        margin-bottom: 10px;
        padding: 6px 10px;
        border: 1px solid var(--border, #e3e6ea);
        border-left: 3px solid var(--git-chart-2);
        border-radius: 6px;
        background: var(--bg-canvas-muted, #f5f6f8);
        font-size: 11px;
        color: var(--text-2, #5b6471);
      }
      .hunk {
        position: relative;
        margin: 0;
        border: 0;
        border-radius: 0;
        overflow: visible;
        background: var(--bg-editor, #ffffff);
        outline: 1px solid transparent;
        outline-offset: -1px;
        transition: outline-color 0.1s ease;
      }
      .scroll.is-sbs-unwrapped {
        overflow: hidden;
        display: flex;
        flex-direction: column;
      }
      .unified-inner {
        width: max-content;
        min-width: 100%;
      }
      .wrap .unified-inner {
        width: 100%;
      }
      .hunk + .hunk .hunk-head { padding-top: 8px; }
      .scroll:not(.read-only) .hunk:hover,
      .scroll:not(.read-only) .hunk:focus-within { outline-color: var(--accent, #0ea5b4); }
      .hunk.staged { background: var(--git-success-soft); }
      .hunk-head {
        position: relative;
        display: block;
        height: 22px;
        line-height: 22px;
        padding: 0 10px 0 8px;
        background: transparent;
        border: 0;
        font-family: var(--git-code-font, var(--font-mono));
        font-size: 11px;
        color: var(--text-3, #8a93a0);
        user-select: none;
        white-space: nowrap;
        overflow: visible;
      }
      .hunk-head > span:first-child {
        position: sticky;
        left: 8px;
      }
      .hunk-actions {
        position: sticky;
        top: 4px;
        right: 10px;
        z-index: 4;
        display: flex;
        justify-content: flex-end;
        align-items: flex-start;
        gap: 4px;
        width: max-content;
        height: 0;
        margin-left: auto;
        padding-right: 10px;
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.1s ease;
      }
      .hunk:hover > .hunk-actions,
      .hunk:focus-within > .hunk-actions,
      .hunk.confirming > .hunk-actions {
        opacity: 1;
        pointer-events: auto;
      }
      .hunk:hover > .hunk-actions .hunk-action,
      .hunk:focus-within > .hunk-actions .hunk-action,
      .hunk.confirming > .hunk-actions .hunk-action {
        pointer-events: auto;
      }
      .ctx-run {
        background: var(--bg-editor, #ffffff);
      }
      .change-block {
        position: relative;
        background: var(--bg-editor, #ffffff);
        outline: 1px solid transparent;
        outline-offset: -1px;
        transition: outline-color 0.1s ease;
      }
      .scroll:not(.read-only) .change-block:hover,
      .scroll:not(.read-only) .change-block:focus-within,
      .scroll:not(.read-only) .change-block.is-hovered { outline-color: var(--accent, #0ea5b4); }
      .change-block.staged { background: var(--git-success-soft); }
      .change-block:hover > .hunk-actions,
      .change-block:focus-within > .hunk-actions,
      .change-block.confirming > .hunk-actions,
      .change-block.is-hovered > .hunk-actions {
        opacity: 1;
        pointer-events: auto;
      }
      .change-block:hover > .hunk-actions .hunk-action,
      .change-block:focus-within > .hunk-actions .hunk-action,
      .change-block.confirming > .hunk-actions .hunk-action,
      .change-block.is-hovered > .hunk-actions .hunk-action {
        pointer-events: auto;
      }
      @media (hover: none), (pointer: coarse) {
        .hunk-actions { opacity: 1; pointer-events: auto; }
      }
      .hunk-body {
        overflow: visible;
      }
      .sbs-file-split {
        flex: 1;
        min-height: 0;
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        width: 100%;
        min-width: 0;
        overflow: hidden;
      }
      .sbs-pane-inner {
        width: max-content;
        min-width: 100%;
      }
      .sbs-hunk-block,
      .sbs-change-block {
        position: relative;
        width: 100%;
      }
      .scroll:not(.read-only) .sbs-pane.left .sbs-hunk-block.is-hovered,
      .scroll:not(.read-only) .sbs-pane.left .sbs-change-block.is-hovered {
        box-shadow: inset 1px 1px 0 var(--accent, #0ea5b4), inset 0 -1px 0 var(--accent, #0ea5b4);
      }
      .scroll:not(.read-only) .sbs-pane.right .sbs-hunk-block.is-hovered,
      .scroll:not(.read-only) .sbs-pane.right .sbs-change-block.is-hovered {
        box-shadow: inset -1px 1px 0 var(--accent, #0ea5b4), inset 0 -1px 0 var(--accent, #0ea5b4);
      }
      .sbs-float-actions {
        position: sticky;
        top: 4px;
        right: 8px;
        z-index: 4;
        display: flex;
        justify-content: flex-end;
        align-items: flex-start;
        gap: 4px;
        width: max-content;
        height: 0;
        margin-left: auto;
        padding-right: 8px;
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.1s ease;
      }
      .sbs-change-block.is-hovered > .sbs-float-actions,
      .sbs-change-block:focus-within > .sbs-float-actions,
      .sbs-change-block.confirming > .sbs-float-actions {
        opacity: 1;
        pointer-events: auto;
      }
      .sbs-change-block.is-hovered > .sbs-float-actions .hunk-action,
      .sbs-change-block:focus-within > .sbs-float-actions .hunk-action,
      .sbs-change-block.confirming > .sbs-float-actions .hunk-action {
        pointer-events: auto;
      }
      .sbs-hunk-hdr {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: space-between;
        height: 22px;
        line-height: 22px;
        padding: 0 8px;
        font-family: var(--git-code-font, var(--font-mono));
        font-size: 11px;
        color: var(--text-3, #8a93a0);
        user-select: none;
        white-space: nowrap;
        width: 100%;
        min-width: 100%;
        box-sizing: border-box;
      }
      .sbs-hunk-hdr > span:first-child {
        position: sticky;
        left: 8px;
      }
      .sbs-hunk-actions {
        position: sticky;
        right: 8px;
        margin-left: auto;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.1s ease;
      }
      .sbs-hunk-block.is-hovered .sbs-hunk-actions,
      .sbs-hunk-block:focus-within .sbs-hunk-actions {
        opacity: 1;
        pointer-events: auto;
      }
      .hunk-action {
        height: 20px;
        padding: 0 8px;
        border: 1px solid var(--git-border-strong);
        border-radius: 4px;
        background: var(--bg-raised, #ffffff);
        color: var(--text, #1c2026);
        font-family: var(--font-sans);
        font-size: 11px;
        font-weight: 500;
        line-height: 1;
        white-space: nowrap;
        box-shadow: 0 1px 2px rgba(18, 22, 28, 0.08);
        cursor: pointer;
        transition: background 0.1s ease, color 0.1s ease, border-color 0.1s ease;
      }
      .hunk-action:hover {
        background: var(--bg-hover, #ebeef2);
        color: var(--text, #1c2026);
      }
      .hunk-action.stage:hover {
        color: var(--accent-fg, #087f8c);
        border-color: var(--git-accent-border);
      }
      .hunk-action.discard:hover {
        color: var(--git-del-fg);
        border-color: var(--git-danger-border);
      }
      .hunk-action.discard-confirm {
        border-color: var(--git-danger);
        background: var(--git-danger);
        color: #fff;
        font-weight: 600;
      }
      .hunk-action.discard-confirm:hover {
        background: var(--git-danger);
        color: #fff;
        filter: brightness(1.06);
      }
      .discard-prompt-lbl {
        padding: 0 4px;
        font-family: var(--font-sans);
        font-size: 10.5px;
        font-weight: 600;
        color: var(--git-del-fg);
        white-space: nowrap;
      }
      .diff-gap-row {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        width: 100%;
        height: 22px;
        padding: 0 10px;
        border: 0;
        border-top: 1px dashed var(--border, #e3e6ea);
        border-bottom: 1px dashed var(--border, #e3e6ea);
        background: var(--bg-canvas-muted, #f5f6f8);
        color: var(--text-3, #8a93a0);
        font-family: var(--font-sans);
        font-size: 10.5px;
        cursor: pointer;
        user-select: none;
        white-space: nowrap;
      }
      .diff-gap-row:hover {
        background: var(--accent-soft, rgba(14, 165, 180, 0.1));
        color: var(--accent-fg, #087f8c);
      }
      .tok-cmt { color: #6e7781; font-style: italic; }
      .tok-str { color: #0a7f5a; }
      .tok-num { color: #b45309; }
      .tok-key { color: #7c3aed; }
      .tok-type { color: #0369a1; }
      :host-context(html[data-theme="dark"]) .tok-cmt { color: #8b949e; }
      :host-context(html[data-theme="dark"]) .tok-str { color: #5eead4; }
      :host-context(html[data-theme="dark"]) .tok-num { color: #fbbf24; }
      :host-context(html[data-theme="dark"]) .tok-key { color: #c4b5fd; }
      :host-context(html[data-theme="dark"]) .tok-type { color: #7dd3fc; }
      :host([compact]) .scroll { overflow: visible; }
      .diff-table {
        width: 100%;
        border-collapse: collapse;
        font-family: var(--font-mono);
        font-size: 12px;
        line-height: 1.5;
      }
      .diff-line {
        display: grid;
        grid-template-columns: 38px 38px minmax(0, 1fr);
        align-items: stretch;
        width: 100%;
        min-width: 100%;
        padding: 0;
        box-sizing: border-box;
        line-height: 20px;
        white-space: pre;
      }
      .wrap .diff-line {
        width: 100%;
        grid-template-columns: 38px 38px minmax(0, 1fr);
        white-space: pre-wrap;
        word-break: break-word;
      }
      .diff-line.add .code { background: rgba(22, 163, 74, 0.13); }
      .diff-line.del .code { background: rgba(220, 38, 38, 0.11); }
      .diff-line.selected {
        box-shadow: inset 3px 0 0 var(--accent, #0ea5b4);
      }
      .ln {
        padding-right: 8px;
        text-align: right;
        color: var(--text-3, #8a93a0);
        background: var(--bg-editor, #ffffff);
        user-select: none;
        font-size: 11px;
        font-variant-numeric: tabular-nums;
      }
      .diff-line .ln:nth-child(1) {
        position: sticky;
        left: 0;
        z-index: 2;
      }
      .diff-line .ln:nth-child(2) {
        position: sticky;
        left: 38px;
        z-index: 2;
      }
      .diff-line .ln:nth-child(2),
      .sbs-pane-row .ln,
      .sbs-cell .ln {
        border-right: 1px solid var(--border-subtle, var(--border, #eef0f3));
      }
      .ln.selectable {
        cursor: pointer;
      }
      .ln.selectable:hover {
        background: var(--accent-soft);
        color: var(--accent-fg);
      }
      .code {
        padding: 0 12px 0 8px;
        min-width: 0;
        color: var(--text, #1c2026);
      }
      .wrap .diff-line .code,
      .wrap .sbs-cell .code {
        white-space: pre-wrap;
        overflow-wrap: anywhere;
      }
      .sbs-split {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        width: 100%;
      }
      .sbs-pane {
        min-width: 0;
        min-height: 0;
        overflow-x: auto;
        overflow-y: auto;
      }
      .sbs-pane.left {
        border-right: 1px solid var(--border-subtle, var(--border, #eef0f3));
      }
      .sbs-pane.left::-webkit-scrollbar {
        width: 0;
        height: 9px;
      }
      .sbs-pane.right::-webkit-scrollbar {
        width: 9px;
        height: 9px;
      }
      .sbs-pane::-webkit-scrollbar-thumb {
        background: var(--border-strong, #cbd2d9);
        border-radius: 999px;
      }
      .sbs-pane::-webkit-scrollbar-thumb:hover {
        background: var(--text-3, #8a93a0);
      }
      .sbs-pane::-webkit-scrollbar-track {
        background: transparent;
      }
      .sbs-pane::-webkit-scrollbar-corner {
        background: transparent;
      }
      .sbs-pane-row {
        display: grid;
        grid-template-columns: 38px minmax(0, 1fr);
        width: 100%;
        min-width: 100%;
        height: 20px;
        line-height: 20px;
        white-space: pre;
        padding-right: 12px;
        box-sizing: border-box;
        font-family: var(--git-code-font, var(--font-mono, Consolas, 'Cascadia Mono', ui-monospace, monospace));
        font-size: var(--git-code-size, 12px);
        font-variant-ligatures: none;
      }
      .sbs-pane-row .ln {
        position: sticky;
        left: 0;
        z-index: 2;
        background: var(--bg-editor, #ffffff);
      }
      .sbs-pane-row.add .code { background: rgba(22, 163, 74, 0.13); }
      .sbs-pane-row.del .code { background: rgba(220, 38, 38, 0.11); }
      .sbs-pane-row.empty {
        background: repeating-linear-gradient(
          -45deg,
          transparent 0 4px,
          rgba(128, 136, 148, 0.14) 4px 5px
        );
      }
      .sbs-pane-row.empty .ln {
        background: var(--bg-editor, #ffffff);
      }
      .sbs-pane-row.empty .code {
        background: transparent;
      }
      .sbs-pane-row.selected { box-shadow: inset 3px 0 0 var(--accent, #0ea5b4); }
      .sbs-grid {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        width: 100%;
        line-height: 20px;
      }
      .sbs-cell {
        display: grid;
        grid-template-columns: 34px minmax(0, 1fr);
        min-width: 0;
        overflow: hidden;
        padding-right: 0;
        white-space: pre;
        line-height: 20px;
        align-items: start;
      }
      .sbs-cell .code {
        min-width: 0;
        padding: 0 8px 0 4px;
        overflow-x: auto;
        overflow-y: hidden;
        scrollbar-width: thin;
      }
      .wrap .sbs-cell .code {
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        overflow-x: hidden;
      }
      mark.tok-del,
      mark.tok-add {
        color: inherit;
        border-radius: 2px;
        padding: 0;
      }
      mark.tok-del {
        background: rgba(220, 38, 38, 0.22);
      }
      mark.tok-add {
        background: rgba(22, 163, 74, 0.24);
      }
      .sbs-cell.left { border-right: 1px solid var(--border-subtle, var(--border, #eef0f3)); }
      .sbs-cell.del .code { background: rgba(220, 38, 38, 0.11); }
      .sbs-cell.add .code { background: rgba(22, 163, 74, 0.13); }
      .sbs-cell.selected { box-shadow: inset 3px 0 0 var(--accent, #0ea5b4); }
      .sbs-cell.empty .ln,
      .sbs-cell.empty .code {
        background: transparent;
      }
      .sbs-cell.empty {
        background: repeating-linear-gradient(
          -45deg,
          transparent 0 4px,
          rgba(128, 136, 148, 0.14) 4px 5px
        );
      }
      /* Binary & Large file cards */
      .binary-card {
        max-width: 780px;
        margin: 16px auto;
        border: 1px solid var(--border, #e3e6ea);
        border-radius: 10px;
        overflow: hidden;
        background: var(--bg-raised, #ffffff);
      }
      .binary-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 10px 14px;
        border-bottom: 1px solid var(--border, #e3e6ea);
        background: var(--bg-chrome, #f7f8fa);
        font-size: 12.5px;
        font-weight: 600;
      }
      .binary-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
      }
      .binary-side + .binary-side {
        border-left: 1px solid var(--border, #e3e6ea);
      }
      .binary-side-head {
        display: flex;
        justify-content: space-between;
        padding: 6px 12px;
        font-size: 11px;
        font-weight: 600;
        color: var(--text-2, #5b6471);
        border-bottom: 1px solid var(--border, #e3e6ea);
      }
      .binary-stage {
        min-height: 160px;
        display: grid;
        place-items: center;
        padding: 20px;
        background: var(--bg-canvas-muted, #f5f6f8);
      }
      .binary-stage img {
        max-width: 100%;
        max-height: 220px;
        border-radius: 6px;
      }
      /* 3-pane Fork/GitKraken Merge Conflict Resolver */
      .merge-shell {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
        overflow: hidden;
      }
      .merge-top {
        flex: 1 1 56%;
        min-height: 0;
        display: grid;
        grid-template-columns: 1fr 1fr;
        border-bottom: 1px solid var(--border, #e3e6ea);
      }
      .merge-pane {
        display: flex;
        flex-direction: column;
        min-width: 0;
        min-height: 0;
      }
      .merge-pane + .merge-pane {
        border-left: 1px solid var(--border, #e3e6ea);
      }
      .merge-pane-head {
        flex: 0 0 30px;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 0 10px;
        background: var(--bg-chrome, #f7f8fa);
        border-bottom: 1px solid var(--border, #e3e6ea);
        font-size: 11.5px;
        font-weight: 600;
      }
      .merge-pane-head.side-a { border-left: 3px solid var(--accent, #0ea5b4); }
      .merge-pane-head.side-b { border-left: 3px solid var(--git-warn); }
      .merge-code {
        flex: 1;
        min-height: 0;
        overflow: auto;
        font-family: var(--font-mono);
        font-size: 12px;
        line-height: 1.5;
      }
      .merge-line {
        display: grid;
        grid-template-columns: 36px minmax(0, 1fr);
        padding-right: 8px;
        white-space: pre;
      }
      .merge-line.band-a { background: rgba(14, 165, 180, 0.11); }
      .merge-line.band-b { background: rgba(245, 158, 11, 0.12); }
      .merge-band-head {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 3px 8px;
        font-size: 10.5px;
        font-weight: 600;
        cursor: pointer;
        background: var(--bg-canvas-muted, #f5f6f8);
        border-top: 1px solid var(--border, #e3e6ea);
        border-bottom: 1px solid var(--border, #e3e6ea);
      }
      .merge-band-head.active {
        background: var(--accent-soft);
      }
      .merge-out-bar {
        flex: 0 0 30px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 10px;
        background: var(--bg-chrome, #f7f8fa);
        border-bottom: 1px solid var(--border, #e3e6ea);
        font-size: 11.5px;
        font-weight: 600;
      }
      .merge-out {
        flex: 1 1 44%;
        min-height: 0;
        overflow: auto;
        font-family: var(--font-mono);
        font-size: 12px;
        line-height: 1.5;
      }
      .merge-out-line {
        padding: 0 10px;
        white-space: pre;
      }
      .merge-out-line.origin-a { border-left: 3px solid var(--accent, #0ea5b4); background: rgba(14, 165, 180, 0.08); }
      .merge-out-line.origin-b { border-left: 3px solid var(--git-warn); background: rgba(245, 158, 11, 0.08); }
      .merge-unresolved {
        padding: 6px 10px;
        border-top: 1px dashed var(--git-danger-border);
        border-bottom: 1px dashed var(--git-danger-border);
        background: var(--git-danger-soft);
        color: var(--git-danger);
        font-size: 11px;
        font-weight: 600;
      }
    `
  ];

  constructor() {
    super();
    this.diff = null;
    this.conflict = null;
    this.sideBySide = false;
    this.wordWrap = false;
    this.ignoreWhitespace = false;
    this.showWhitespace = false;
    this.contextLines = 3;
    this.entireFile = false;
    this.stagedMode = false;
    this.isClean = false;
    this.readOnly = false;
    this.compact = false;
    this.fileNavIndex = -1;
    this.fileNavCount = 0;
    this.overflowOpen = false;
    this.selectedLines = {};
    this.activeHunkIdx = 0;
    this.activeConflictIdx = 0;
    this.hoveredHunkId = '';
    this.confirmingDiscardKey = '';
  }

  private readonly onWindowClick = (): void => {
    if (this.overflowOpen) this.overflowOpen = false;
  };

  connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('click', this.onWindowClick);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('click', this.onWindowClick);
  }

  updated(changed: Map<PropertyKey, unknown>): void {
    if (changed.has('diff')) {
      this.confirmingDiscardKey = '';
      this.activeHunkIdx = 0;
      this.overflowOpen = false;
    }
  }

  private emit(name: string, detail: Record<string, unknown> = {}): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  private toggleLine(hunk: GitDiffHunk, index: number, shiftKey: boolean): void {
    if (this.readOnly) return;
    const line = hunk.lines[index];
    if (!line || line.kind === 'ctx') return;
    const prev = new Set(this.selectedLines[hunk.id] || []);
    if (shiftKey && this.lastSelected && this.lastSelected.hunkId === hunk.id) {
      const lo = Math.min(this.lastSelected.index, index);
      const hi = Math.max(this.lastSelected.index, index);
      for (let i = lo; i <= hi; i++) {
        if (hunk.lines[i]?.kind !== 'ctx') prev.add(i);
      }
    } else if (prev.has(index)) {
      prev.delete(index);
    } else {
      prev.add(index);
    }
    this.lastSelected = { hunkId: hunk.id, index };
    this.selectedLines = {
      ...this.selectedLines,
      [hunk.id]: Array.from(prev).sort((a, b) => a - b)
    };
  }

  private clearSelection(hunkId: string, onlyIndices?: number[]): void {
    const copy = { ...this.selectedLines };
    if (!onlyIndices) {
      delete copy[hunkId];
    } else {
      const rm = new Set(onlyIndices);
      const next = (copy[hunkId] || []).filter((idx) => !rm.has(idx));
      if (next.length > 0) copy[hunkId] = next;
      else delete copy[hunkId];
    }
    this.selectedLines = copy;
  }

  private shouldSegmentHunk(hunk: GitDiffHunk): boolean {
    return this.entireFile || maxConsecutiveContext(hunk.lines) > 4;
  }

  private getJumpTargets(): string[] {
    const hunks = this.diff?.hunks || [];
    const targets: string[] = [];
    for (const hk of hunks) {
      if (this.shouldSegmentHunk(hk)) {
        for (const seg of segmentHunkIntoClusters(hk)) {
          if (seg.kind === 'change') targets.push(seg.id);
        }
      } else {
        targets.push(hk.id);
      }
    }
    return targets;
  }

  private jumpHunk(delta: number): void {
    const targets = this.getJumpTargets();
    const count = targets.length;
    if (count === 0) return;
    this.activeHunkIdx = (this.activeHunkIdx + delta + count) % count;
    const unified = this.renderRoot.querySelectorAll('.change-block, .hunk');
    const target = unified.length > 0
      ? unified[this.activeHunkIdx]
      : this.renderRoot.querySelectorAll('.sbs-pane.left .sbs-change-block, .sbs-pane.left .sbs-hunk-block')[this.activeHunkIdx];
    const jumpedId = targets[this.activeHunkIdx];
    if (jumpedId) {
      this.hoveredHunkId = jumpedId;
    }
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  private handleSbsScroll(side: 'left' | 'right', e: Event): void {
    const src = e.currentTarget as HTMLElement;
    const otherSide = side === 'left' ? 'right' : 'left';
    const other = this.renderRoot.querySelector<HTMLElement>(`.sbs-pane.${otherSide}`);
    if (!other) return;
    if (!this.syncingSbsX && other.scrollLeft !== src.scrollLeft) {
      this.syncingSbsX = true;
      other.scrollLeft = src.scrollLeft;
      requestAnimationFrame(() => {
        this.syncingSbsX = false;
      });
    }
    if (!this.syncingSbsY && other.scrollTop !== src.scrollTop) {
      this.syncingSbsY = true;
      other.scrollTop = src.scrollTop;
      requestAnimationFrame(() => {
        this.syncingSbsY = false;
      });
    }
  }

  private toggleConflictPick(block: GitConflictBlock, side: 'A' | 'B'): void {
    if (!this.conflict) return;
    const exists = block.pickOrder.includes(side);
    const nextOrder = exists
      ? block.pickOrder.filter((s) => s !== side)
      : [...block.pickOrder, side];
    const updatedBlocks = this.conflict.blocks.map((b) =>
      b.id === block.id ? { ...b, pickOrder: nextOrder, manualText: null } : b
    );
    this.conflict = { ...this.conflict, blocks: updatedBlocks };
  }

  private toggleAllSide(side: 'A' | 'B'): void {
    if (!this.conflict) return;
    const allPicked = this.conflict.blocks.every((b) => b.pickOrder.includes(side));
    const updatedBlocks = this.conflict.blocks.map((b) => {
      const nextOrder = allPicked
        ? b.pickOrder.filter((s) => s !== side)
        : b.pickOrder.includes(side)
          ? b.pickOrder
          : [...b.pickOrder, side];
      return { ...b, pickOrder: nextOrder, manualText: null };
    });
    this.conflict = { ...this.conflict, blocks: updatedBlocks };
  }

  private renderConflictStrip(cf: GitConflictData): TemplateResult {
    const unresolved = cf.blocks.filter((b) => !isConflictBlockResolved(b)).length;
    const ready = unresolved === 0 && cf.code === 'UU';
    return html`
      <div class="strip">
        <div class="file-info">
          <span class="file-status st-${cf.code}">${cf.code}</span>
          <span style="color:${formatColorForPath(cf.path)};display:inline-flex;">${formatIconForPath(cf.path, 'ic')}</span>
          <span class="file-path">${cf.path}</span>
          <span class="pill ${unresolved === 0 ? 'accent' : 'danger'}">
            ${unresolved === 0 ? 'All resolved' : `${unresolved} conflict${unresolved === 1 ? '' : 's'}`}
          </span>
        </div>
        <div class="strip-tools">
          ${cf.code === 'UU'
            ? html`
                <button
                  type="button"
                  class="btn xs ${ready ? 'primary' : ''}"
                  ?disabled=${!ready}
                  @click=${() => this.emit('conflict-save', { path: cf.path, content: assembleMergedOutput(cf) })}
                >
                  ${shellIcon('check', 'ic')} Save
                </button>
              `
            : ''}
          <button
            type="button"
            class="icon-btn"
            aria-label="Open file in authoring workspace"
            title="Open in authoring workspace"
            @click=${() => this.emit('open-file', { path: cf.path })}
          >
            ${shellIcon('files', 'ic')}
          </button>
        </div>
      </div>
    `;
  }

  private renderConflictBody(cf: GitConflictData): TemplateResult {
    if (cf.code === 'UD' || cf.code === 'DU') {
      return html`
        <div class="scroll">
          <div class="empty-card">
            <h2 class="empty-title">Modify / Delete conflict — ${cf.path}</h2>
            <p class="empty-desc">
              ${cf.code === 'UD'
                ? `${cf.path} was modified on ${cf.oursLabel} and deleted on ${cf.theirsLabel}.`
                : `${cf.path} was deleted on ${cf.oursLabel} and modified on ${cf.theirsLabel}.`}
            </p>
            <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">
              <button
                type="button"
                class="btn primary"
                @click=${() => this.emit('conflict-save', { path: cf.path, content: 'keep' })}
              >
                Keep Modified (${cf.oursLabel})
              </button>
              <button
                type="button"
                class="btn ghost-danger"
                @click=${() => this.emit('conflict-save', { path: cf.path, content: 'delete' })}
              >
                Accept Delete (${cf.theirsLabel})
              </button>
            </div>
          </div>
        </div>
      `;
    }

    const byId = new Map(cf.blocks.map((b) => [b.id, b]));
    const allA = cf.blocks.length > 0 && cf.blocks.every((b) => b.pickOrder.includes('A'));
    const allB = cf.blocks.length > 0 && cf.blocks.every((b) => b.pickOrder.includes('B'));
    const unresolved = cf.blocks.filter((b) => !isConflictBlockResolved(b)).length;

    const renderSide = (side: 'A' | 'B') => {
      const label = side === 'A' ? cf.oursLabel : cf.theirsLabel;
      const checkedAll = side === 'A' ? allA : allB;
      let lineNo = 1;
      return html`
        <div class="merge-pane">
          <div class="merge-pane-head ${side === 'A' ? 'side-a' : 'side-b'}">
            <input
              type="checkbox"
              aria-label="Select all from ${label}"
              .checked=${checkedAll}
              @change=${() => this.toggleAllSide(side)}
            />
            <span>[${side}] ${label}</span>
          </div>
          <div class="merge-code">
            ${cf.segments.map((seg) => {
              if (seg.kind === 'common') {
                return seg.lines.map(
                  (line) => html`
                    <div class="merge-line">
                      <span class="ln">${lineNo++}</span>
                      <span>${line}</span>
                    </div>
                  `
                );
              }
              const blk = byId.get(seg.blockId);
              if (!blk) return '';
              const sideLines = side === 'A' ? blk.oursLines : blk.theirsLines;
              const picked = blk.pickOrder.includes(side);
              const idx = cf.blocks.indexOf(blk);
              return html`
                <label class="merge-band-head ${idx === this.activeConflictIdx ? 'active' : ''}">
                  <input
                    type="checkbox"
                    .checked=${picked}
                    @change=${() => this.toggleConflictPick(blk, side)}
                  />
                  <span>${blk.title}</span>
                </label>
                ${sideLines.map(
                  (line) => html`
                    <div class="merge-line ${side === 'A' ? 'band-a' : 'band-b'}">
                      <span class="ln">${lineNo++}</span>
                      <span>${line}</span>
                    </div>
                  `
                )}
              `;
            })}
          </div>
        </div>
      `;
    };

    return html`
      <div class="merge-shell">
        <div class="merge-top">
          ${renderSide('A')}
          ${renderSide('B')}
        </div>
        <div class="merge-out-bar">
          <span>Output (${cf.blocks.length - unresolved} / ${cf.blocks.length} resolved)</span>
          <span style="display:inline-flex;gap:4px;">
            <button
              type="button"
              class="icon-btn"
              aria-label="Previous conflict"
              @click=${() => {
                if (cf.blocks.length) {
                  this.activeConflictIdx = (this.activeConflictIdx - 1 + cf.blocks.length) % cf.blocks.length;
                }
              }}
            >
              ${shellIcon('arrow-up', 'ic')}
            </button>
            <button
              type="button"
              class="icon-btn"
              aria-label="Next conflict"
              @click=${() => {
                if (cf.blocks.length) {
                  this.activeConflictIdx = (this.activeConflictIdx + 1) % cf.blocks.length;
                }
              }}
            >
              ${shellIcon('arrow-down', 'ic')}
            </button>
          </span>
        </div>
        <div class="merge-out">
          ${cf.segments.map((seg) => {
            if (seg.kind === 'common') {
              return seg.lines.map((line) => html`<div class="merge-out-line">${line}</div>`);
            }
            const blk = byId.get(seg.blockId);
            if (!blk) return '';
            if (!isConflictBlockResolved(blk)) {
              return html`<div class="merge-unresolved">--- Merge Conflict (${blk.title}) --- Pick [A], [B], or both above</div>`;
            }
            const outLines = getConflictBlockOutputLines(blk);
            if (blk.manualText !== null) {
              return outLines.map((line) => html`<div class="merge-out-line">${line}</div>`);
            }
            return blk.pickOrder.map((side) =>
              (side === 'A' ? blk.oursLines : blk.theirsLines).map(
                (line) => html`<div class="merge-out-line ${side === 'A' ? 'origin-a' : 'origin-b'}">${line}</div>`
              )
            );
          })}
        </div>
      </div>
    `;
  }

  private renderGapRow(gapCount: number): TemplateResult | string {
    if (this.entireFile || gapCount <= 0) return '';
    return html`
      <button
        type="button"
        class="diff-gap-row"
        title="Expand hidden context lines (show entire file)"
        @click=${() => this.emit('diff-option', { key: 'entireFile' })}
      >
        ··· Expand ${gapCount} hidden line${gapCount === 1 ? '' : 's'} ···
      </button>
    `;
  }

  private renderHunkActionButtons(
    path: string,
    hunk: GitDiffHunk,
    isStaged: boolean,
    selected: number[],
    scopeKey?: string,
    defaultIndices: number[] = []
  ): TemplateResult | string {
    if (this.readOnly) return '';
    const activeScope = scopeKey || hunk.id;
    const hasSel = selected.length > 0;
    const actionIndices = hasSel ? selected : defaultIndices;
    const discardKey = `${activeScope}:${selected.join(',')}`;
    if (!isStaged && this.confirmingDiscardKey === discardKey) {
      return html`
        <span class="discard-prompt-lbl">Discard hunk?</span>
        <button
          type="button"
          class="hunk-action"
          title="Keep this hunk"
          @click=${() => {
            this.confirmingDiscardKey = '';
          }}
        >Cancel</button>
        <button
          type="button"
          class="hunk-action discard-confirm"
          title="Discard this hunk from the working tree"
          @click=${() => {
            this.confirmingDiscardKey = '';
            this.emit('discard-lines', { path, hunk, lineIndices: actionIndices });
            if (hasSel) this.clearSelection(hunk.id, scopeKey ? selected : undefined);
          }}
        >Discard</button>
      `;
    }
    if (hasSel) {
      return html`
        <button
          type="button"
          class="hunk-action stage"
          @click=${() => {
            this.confirmingDiscardKey = '';
            this.emit(isStaged ? 'unstage-lines' : 'stage-lines', { path, hunk, lineIndices: selected });
            this.clearSelection(hunk.id, scopeKey ? selected : undefined);
          }}
        >${isStaged ? `Unstage ${selected.length}` : `Stage ${selected.length}`}</button>
        ${!isStaged
          ? html`
              <button
                type="button"
                class="hunk-action discard"
                @click=${() => {
                  this.confirmingDiscardKey = discardKey;
                }}
              >Discard ${selected.length}</button>
            `
          : ''}
        <button type="button" class="hunk-action" @click=${() => { this.confirmingDiscardKey = ''; this.clearSelection(hunk.id, scopeKey ? selected : undefined); }}>Clear</button>
      `;
    }
    return html`
      <button
        type="button"
        class="hunk-action stage"
        @click=${() => {
          this.confirmingDiscardKey = '';
          this.emit(isStaged ? 'unstage-lines' : 'stage-lines', { path, hunk, lineIndices: defaultIndices });
        }}
      >${isStaged ? 'Unstage' : 'Stage'}</button>
      ${!isStaged
        ? html`
            <button
              type="button"
              class="hunk-action discard"
              title="Discard this hunk from the working tree"
              @click=${() => {
                this.confirmingDiscardKey = discardKey;
              }}
            >Discard…</button>
          `
        : ''}
    `;
  }

  private pairSegmentRows(hunk: GitDiffHunk, startIdx: number, endIdx: number): SideBySideRow[] {
    const slice = hunk.lines.slice(startIdx, endIdx + 1);
    return pairHunkLinesForSideBySide(slice).map((row) => ({
      left: row.left,
      leftIdx: row.leftIdx >= 0 ? row.leftIdx + startIdx : -1,
      right: row.right,
      rightIdx: row.rightIdx >= 0 ? row.rightIdx + startIdx : -1
    }));
  }

  private renderUnwrappedSideBySideRows(
    path: string,
    hunk: GitDiffHunk,
    rows: SideBySideRow[],
    side: 'left' | 'right',
    selSet: Set<number>
  ): TemplateResult[] {
    return rows.map((row) => {
      const line = side === 'left' ? row.left : row.right;
      const lineIdx = side === 'left' ? row.leftIdx : row.rightIdx;
      const isSel = lineIdx >= 0 && selSet.has(lineIdx);
      const useIntra = Boolean(
        row.left && row.right && row.left.kind === 'del' && row.right.kind === 'add' && row.left.content !== row.right.content
      );
      const isDelOrAdd = side === 'left' ? line?.kind === 'del' : line?.kind === 'add';
      const selectable = !this.readOnly && isDelOrAdd;
      return html`
        <div class="sbs-pane-row ${isDelOrAdd ? (side === 'left' ? 'del' : 'add') : ''} ${!line ? 'empty' : ''} ${isSel ? 'selected' : ''}">
          <span
            class="ln ${selectable ? 'selectable' : ''}"
            @click=${(e: MouseEvent) => {
              if (lineIdx >= 0) this.toggleLine(hunk, lineIdx, e.shiftKey);
            }}
          >${line ? (side === 'left' ? (line.oldLine ?? '') : (line.newLine ?? '')) : ''}</span>
          <span class="code">${!line
            ? ''
            : useIntra
              ? renderIntraCode(row.left!.content, row.right!.content, side, path, this.showWhitespace)
              : renderCodeTokens(line.content, path, this.showWhitespace)}</span>
        </div>
      `;
    });
  }

  private renderUnwrappedSideBySideFile(path: string, hunks: GitDiffHunk[]): TemplateResult {
    const renderPane = (side: 'left' | 'right') => html`
      <div class="sbs-pane ${side}" @scroll=${(e: Event) => this.handleSbsScroll(side, e)}>
        <div class="sbs-pane-inner">
        ${hunks.map((hunk, hIdx) => {
          const prev = hIdx > 0 ? hunks[hIdx - 1] : null;
          const gap = prev ? hunk.oldStart - (prev.oldStart + prev.oldCount) : 0;
          const selected = this.selectedLines[hunk.id] || [];
          const selSet = new Set(selected);
          const isStaged = Boolean(hunk.staged || this.stagedMode);

          if (this.shouldSegmentHunk(hunk)) {
            const segments = segmentHunkIntoClusters(hunk);
            const changeCount = segments.filter((s) => s.kind === 'change').length;
            return html`
              ${gap > 0 ? this.renderGapRow(gap) : ''}
              ${!this.entireFile
                ? html`<div class="sbs-hunk-hdr"><span>${hunk.header}</span></div>`
                : ''}
              ${segments.map((seg) => {
                const rows = this.pairSegmentRows(hunk, seg.startIdx, seg.endIdx);
                if (seg.kind === 'ctx') {
                  return html`<div class="ctx-run">${this.renderUnwrappedSideBySideRows(path, hunk, rows, side, selSet)}</div>`;
                }
                const blockSel = selected.filter((idx) => idx >= seg.startIdx && idx <= seg.endIdx);
                const defaultIndices = changeCount > 1 ? seg.changedIndices : [];
                const isHovered = this.hoveredHunkId === seg.id;
                const confirmingThis = !isStaged && this.confirmingDiscardKey.startsWith(`${seg.id}:`);
                return html`
                  <div
                    class="sbs-change-block ${isHovered ? 'is-hovered' : ''} ${confirmingThis ? 'confirming' : ''}"
                    @mouseenter=${() => (this.hoveredHunkId = seg.id)}
                    @mouseleave=${() => {
                      if (this.hoveredHunkId === seg.id) this.hoveredHunkId = '';
                    }}
                  >
                    ${side === 'right' && !this.readOnly
                      ? html`<div class="sbs-float-actions">${this.renderHunkActionButtons(path, hunk, isStaged, blockSel, seg.id, defaultIndices)}</div>`
                      : ''}
                    ${this.renderUnwrappedSideBySideRows(path, hunk, rows, side, selSet)}
                  </div>
                `;
              })}
            `;
          }

          const rows = pairHunkLinesForSideBySide(hunk.lines);
          const isHovered = this.hoveredHunkId === hunk.id;
          return html`
            ${gap > 0 ? this.renderGapRow(gap) : ''}
            <div
              class="sbs-hunk-block ${isHovered ? 'is-hovered' : ''}"
              @mouseenter=${() => (this.hoveredHunkId = hunk.id)}
              @mouseleave=${() => {
                if (this.hoveredHunkId === hunk.id) this.hoveredHunkId = '';
              }}
            >
              <div class="sbs-hunk-hdr">
                <span>${hunk.header}</span>
                ${side === 'right' && !this.readOnly
                  ? html`<span class="sbs-hunk-actions">${this.renderHunkActionButtons(path, hunk, isStaged, selected)}</span>`
                  : ''}
              </div>
              ${this.renderUnwrappedSideBySideRows(path, hunk, rows, side, selSet)}
            </div>
          `;
        })}
        </div>
      </div>
    `;
    return html`<div class="sbs-file-split">${renderPane('left')}${renderPane('right')}</div>`;
  }

  private renderHunkSegmentBody(
    path: string,
    hunk: GitDiffHunk,
    startIdx: number,
    endIdx: number,
    selSet: Set<number>,
    inlineMap: Map<number, Array<string | TemplateResult> | string>
  ): TemplateResult {
    if (this.sideBySide) {
      const rows = this.pairSegmentRows(hunk, startIdx, endIdx);
      return html`<div class="hunk-body">${rows.map((row) => {
        const leftLine = row.left;
        const rightLine = row.right;
        const leftSel = row.leftIdx >= 0 && selSet.has(row.leftIdx);
        const rightSel = row.rightIdx >= 0 && selSet.has(row.rightIdx);
        const useIntra = Boolean(
          leftLine && rightLine && leftLine.kind === 'del' && rightLine.kind === 'add' && leftLine.content !== rightLine.content
        );
        return html`
          <div class="sbs-grid">
            <div class="sbs-cell left ${leftLine?.kind === 'del' ? 'del' : ''} ${!leftLine ? 'empty' : ''} ${leftSel ? 'selected' : ''}">
              <span
                class="ln ${!this.readOnly && leftLine?.kind === 'del' ? 'selectable' : ''}"
                @click=${(e: MouseEvent) => {
                  if (row.leftIdx >= 0) this.toggleLine(hunk, row.leftIdx, e.shiftKey);
                }}
              >${leftLine ? (leftLine.oldLine ?? '') : ''}</span>
              <span class="code">${!leftLine
                ? ''
                : useIntra
                  ? renderIntraCode(leftLine.content, rightLine!.content, 'left', path, this.showWhitespace)
                  : renderCodeTokens(leftLine.content, path, this.showWhitespace)}</span>
            </div>
            <div class="sbs-cell ${rightLine?.kind === 'add' ? 'add' : ''} ${!rightLine ? 'empty' : ''} ${rightSel ? 'selected' : ''}">
              <span
                class="ln ${!this.readOnly && rightLine?.kind === 'add' ? 'selectable' : ''}"
                @click=${(e: MouseEvent) => {
                  if (row.rightIdx >= 0) this.toggleLine(hunk, row.rightIdx, e.shiftKey);
                }}
              >${rightLine ? (rightLine.newLine ?? '') : ''}</span>
              <span class="code">${!rightLine
                ? ''
                : useIntra
                  ? renderIntraCode(leftLine!.content, rightLine.content, 'right', path, this.showWhitespace)
                  : renderCodeTokens(rightLine.content, path, this.showWhitespace)}</span>
            </div>
          </div>
        `;
      })}</div>`;
    }

    const lines: TemplateResult[] = [];
    for (let idx = startIdx; idx <= endIdx; idx++) {
      const line = hunk.lines[idx];
      if (!line) continue;
      const isSel = selSet.has(idx);
      const selectable = !this.readOnly && line.kind !== 'ctx';
      lines.push(html`
        <div class="diff-line ${line.kind} ${isSel ? 'selected' : ''}">
          <span
            class="ln ${selectable ? 'selectable' : ''}"
            title=${selectable ? 'Click or Shift+Click to select line(s)' : ''}
            @click=${(e: MouseEvent) => this.toggleLine(hunk, idx, e.shiftKey)}
          >${line.oldLine ?? ''}</span>
          <span
            class="ln ${selectable ? 'selectable' : ''}"
            title=${selectable ? 'Click or Shift+Click to select line(s)' : ''}
            @click=${(e: MouseEvent) => this.toggleLine(hunk, idx, e.shiftKey)}
          >${line.newLine ?? ''}</span>
          <span class="code">${inlineMap.get(idx) ?? renderCodeTokens(line.content, path, this.showWhitespace)}</span>
        </div>
      `);
    }
    return html`<div class="hunk-body">${lines}</div>`;
  }

  private renderHunk(path: string, hunk: GitDiffHunk): TemplateResult {
    const selected = this.selectedLines[hunk.id] || [];
    const selSet = new Set(selected);
    const isStaged = Boolean(hunk.staged || this.stagedMode);
    const inlineMap = new Map<number, Array<string | TemplateResult> | string>();
    if (!this.sideBySide) {
      for (const row of pairHunkLinesForSideBySide(hunk.lines)) {
        if (row.left && row.right && row.left.kind === 'del' && row.right.kind === 'add' && row.left.content !== row.right.content) {
          inlineMap.set(row.leftIdx, renderIntraCode(row.left.content, row.right.content, 'left', path, this.showWhitespace));
          inlineMap.set(row.rightIdx, renderIntraCode(row.left.content, row.right.content, 'right', path, this.showWhitespace));
        }
      }
    }

    if (this.shouldSegmentHunk(hunk)) {
      const segments = segmentHunkIntoClusters(hunk);
      const changeCount = segments.filter((s) => s.kind === 'change').length;
      return html`
        ${!this.entireFile
          ? html`<div class="hunk-head"><span>${hunk.header}</span></div>`
          : ''}
        ${segments.map((seg) => {
          if (seg.kind === 'ctx') {
            return html`<div class="ctx-run">${this.renderHunkSegmentBody(path, hunk, seg.startIdx, seg.endIdx, selSet, inlineMap)}</div>`;
          }
          const blockSel = selected.filter((idx) => idx >= seg.startIdx && idx <= seg.endIdx);
          const defaultIndices = changeCount > 1 ? seg.changedIndices : [];
          const isHovered = this.hoveredHunkId === seg.id;
          const confirmingThis = !isStaged && this.confirmingDiscardKey.startsWith(`${seg.id}:`);
          return html`
            <div
              class="change-block ${isStaged ? 'staged' : ''} ${isHovered ? 'is-hovered' : ''} ${confirmingThis ? 'confirming' : ''}"
              @mouseenter=${() => (this.hoveredHunkId = seg.id)}
              @mouseleave=${() => {
                if (this.hoveredHunkId === seg.id) this.hoveredHunkId = '';
              }}
            >
              ${!this.readOnly
                ? html`<div class="hunk-actions">${this.renderHunkActionButtons(path, hunk, isStaged, blockSel, seg.id, defaultIndices)}</div>`
                : ''}
              ${this.renderHunkSegmentBody(path, hunk, seg.startIdx, seg.endIdx, selSet, inlineMap)}
            </div>
          `;
        })}
      `;
    }

    const confirmingThis = !isStaged && this.confirmingDiscardKey.startsWith(`${hunk.id}:`);

    return html`
      <div class="hunk ${isStaged ? 'staged' : ''} ${confirmingThis ? 'confirming' : ''}">
        ${!this.readOnly
          ? html`<div class="hunk-actions">${this.renderHunkActionButtons(path, hunk, isStaged, selected)}</div>`
          : ''}
        <div class="hunk-head">
          <span>${hunk.header}</span>
        </div>
        ${this.renderHunkSegmentBody(path, hunk, 0, hunk.lines.length - 1, selSet, inlineMap)}
      </div>
    `;
  }

  render(): TemplateResult {
    if (this.conflict) {
      return html`
        ${this.renderConflictStrip(this.conflict)}
        ${this.renderConflictBody(this.conflict)}
      `;
    }

    const d = this.diff;
    if (!d) {
      return html`
        <div class="scroll">
          <div class="empty-card">
            <h2 class="empty-title">${this.isClean ? 'Working tree clean' : 'Select a file'}</h2>
            <p class="empty-desc">
              ${this.isClean
                ? 'All changes are committed. Edit any file to see a live diff here.'
                : 'Pick a changed file from the sidebar to review hunks, and stage or discard lines.'}
            </p>
          </div>
        </div>
      `;
    }

    const statusLabel = d.status === 'R' && d.similarity === 100 ? 'R100' : d.status;
    const hideCounts = Boolean(d.binary || d.largeFile || d.hunks.length === 0);
    const jumpCount = this.getJumpTargets().length;
    const splitActive = this.sideBySide && !this.wordWrap;
    const slash = d.path.lastIndexOf('/');
    const pathDir = slash >= 0 ? d.path.slice(0, slash + 1) : '';
    const pathName = slash >= 0 ? d.path.slice(slash + 1) : d.path;
    const copyDiff = (): void => {
      const txt = d.raw || formatUnifiedDiff(d.path, d.hunks);
      void copyPlainText(txt).then((ok) =>
        showToast(ok ? `Copied diff for ${d.path}` : 'Copy failed', ok ? 'success' : 'error')
      );
    };
    const metaNotes: string[] = [];
    if (d.renamedFrom) metaNotes.push(`Renamed from ${d.renamedFrom} (${d.similarity ?? 100}%)`);
    if (d.modeChange) metaNotes.push(`Mode ${d.modeChange}`);
    if (d.eolWarning) metaNotes.push(`Line endings ${d.eolWarning}`);

    return html`
      ${this.compact
        ? ''
        : html`<div class="strip diff-strip">
        <div class="file-info">
          ${this.fileNavIndex >= 0 && this.fileNavCount > 0
            ? html`
                <div class="file-nav" role="group" aria-label="Changed file navigation">
                  <button
                    type="button"
                    class="icon-btn file-nav-prev"
                    aria-label="Previous changed file"
                    title="Previous changed file"
                    ?disabled=${this.fileNavCount <= 1}
                    @click=${() => this.emit('file-nav', { delta: -1 })}
                  >${shellIcon('arrow-up', 'ic')}</button>
                  <span class="file-nav-count">${this.fileNavIndex + 1} of ${this.fileNavCount}</span>
                  <button
                    type="button"
                    class="icon-btn"
                    aria-label="Next changed file"
                    title="Next changed file"
                    ?disabled=${this.fileNavCount <= 1}
                    @click=${() => this.emit('file-nav', { delta: 1 })}
                  >${shellIcon('arrow-down', 'ic')}</button>
                </div>
              `
            : ''}
          <span class="file-status st-${d.status}">${statusLabel}</span>
          <span style="color:${formatColorForPath(d.path)};display:inline-flex;">${formatIconForPath(d.path, 'ic')}</span>
          <span class="file-path" title=${d.path}>${pathDir ? html`<span class="file-path-dir">${pathDir}</span>` : ''}<span class="file-path-name">${pathName}</span></span>
          ${d.renamedFrom ? html`<span class="pill mono">← ${d.renamedFrom}</span>` : ''}
          ${d.modeChange ? html`<span class="pill mono">${d.modeChange}</span>` : ''}
          ${d.binary ? html`<span class="pill mono">Binary</span>` : ''}
          ${d.largeFile ? html`<span class="pill warn mono">${d.largeFile.sizeLabel}</span>` : ''}
          ${!hideCounts
            ? html`<span class="add-c">+${d.additions}</span><span class="del-c">−${d.deletions}</span>`
            : ''}
        </div>
        <div class="strip-tools" role="toolbar" aria-label="Diff tools">
          <div class="diff-tools" role="group" aria-label="Hunk navigation">
            <button
              type="button"
              class="icon-btn"
              aria-label="Previous hunk"
              title="Previous hunk (Alt+↑)"
              ?disabled=${jumpCount <= 1}
              @click=${() => this.jumpHunk(-1)}
            >${shellIcon('arrow-up', 'ic')}</button>
            <button
              type="button"
              class="icon-btn"
              aria-label="Next hunk"
              title="Next hunk (Alt+↓)"
              ?disabled=${jumpCount <= 1}
              @click=${() => this.jumpHunk(1)}
            >${shellIcon('arrow-down', 'ic')}</button>
          </div>
          <span class="diff-tools-sep" aria-hidden="true"></span>
          <div class="diff-tools" role="group" aria-label="Diff view options">
            <button
              type="button"
              class="icon-btn view-extra"
              aria-label="Ignore whitespace"
              aria-pressed=${this.ignoreWhitespace ? 'true' : 'false'}
              title=${`Ignore whitespace${this.ignoreWhitespace ? ' (on)' : ''}`}
              @click=${() => this.emit('diff-option', { key: 'ignoreWhitespace' })}
            >${shellIcon('space', 'ic')}</button>
            <button
              type="button"
              class="icon-btn"
              aria-label="Show whitespace characters"
              aria-pressed=${this.showWhitespace ? 'true' : 'false'}
              title=${`Show whitespace characters${this.showWhitespace ? ' (on)' : ''}`}
              @click=${() => {
                const next = !this.showWhitespace;
                this.showWhitespace = next;
                this.emit('diff-option', { key: 'showWhitespace', value: next });
              }}
            >${shellIcon('pilcrow', 'ic')}</button>
            <button
              type="button"
              class="icon-btn"
              aria-label="Word wrap"
              aria-pressed=${this.wordWrap ? 'true' : 'false'}
              title=${this.sideBySide
                ? 'Word wrap is unavailable in split diff — switch to Unified first'
                : `Word wrap${this.wordWrap ? ' (on)' : ''}`}
              ?disabled=${this.sideBySide}
              @click=${() => {
                const next = !this.wordWrap;
                this.wordWrap = next;
                this.emit('diff-option', { key: 'wordWrap', value: next });
              }}
            >${shellIcon('wrap', 'ic')}</button>
            <button
              type="button"
              class="icon-btn view-extra"
              aria-label="Decrease context lines"
              title=${`Decrease context lines (currently ${this.contextLines})`}
              ?disabled=${this.contextLines <= 0}
              @click=${() => this.emit('diff-option', { key: 'contextDelta', delta: -1 })}
            >${shellIcon('ctx-minus', 'ic')}</button>
            <button
              type="button"
              class="icon-btn view-extra"
              aria-label="Increase context lines"
              title=${`Increase context lines (currently ${this.contextLines})`}
              ?disabled=${this.contextLines >= 20}
              @click=${() => this.emit('diff-option', { key: 'contextDelta', delta: 1 })}
            >${shellIcon('ctx-plus', 'ic')}</button>
            <button
              type="button"
              class="icon-btn view-extra"
              aria-label="Show entire file"
              aria-pressed=${this.entireFile ? 'true' : 'false'}
              title=${`Show entire file${this.entireFile ? ' (on)' : ''}`}
              @click=${() => this.emit('diff-option', { key: 'entireFile' })}
            >${shellIcon('whole-file', 'ic')}</button>
          </div>
          <span class="diff-tools-sep" aria-hidden="true"></span>
          <div class="diff-tools" role="group" aria-label="Diff layout">
            <button
              type="button"
              class="icon-btn"
              aria-label="Unified diff"
              aria-pressed=${!splitActive ? 'true' : 'false'}
              title="Unified diff"
              @click=${() => {
                if (this.sideBySide) this.emit('diff-option', { key: 'sideBySide' });
              }}
            >${shellIcon('list-tree', 'ic')}</button>
            <button
              type="button"
              class="icon-btn"
              aria-label="Split diff"
              aria-pressed=${splitActive ? 'true' : 'false'}
              title=${this.wordWrap ? 'Split diff is unavailable while word wrap is on' : 'Split diff'}
              ?disabled=${this.wordWrap}
              @click=${() => this.emit('diff-option', { key: 'sideBySide' })}
            >${shellIcon('side-by-side', 'ic')}</button>
          </div>
          <span class="diff-tools-sep" aria-hidden="true"></span>
          <button
            type="button"
            class="icon-btn actions-secondary"
            aria-label="File history and blame"
            title="File History & Blame"
            @click=${() => this.emit('open-history', { path: d.path })}
          >${shellIcon('history', 'ic')}</button>
          <button
            type="button"
            class="icon-btn actions-secondary"
            aria-label="Copy unified diff"
            title="Copy unified diff"
            @click=${copyDiff}
          >${shellIcon('copy', 'ic')}</button>
          <button
            type="button"
            class="icon-btn actions-secondary"
            aria-label="Open file in authoring workspace"
            title="Open in authoring workspace"
            @click=${() => this.emit('open-file', { path: d.path })}
          >${shellIcon('files', 'ic')}</button>
          <button
            type="button"
            class="icon-btn overflow-trigger ${this.overflowOpen ? 'is-active' : ''}"
            aria-label="More diff actions"
            aria-haspopup="menu"
            aria-expanded=${this.overflowOpen ? 'true' : 'false'}
            title="More diff actions"
            @click=${(e: Event) => {
              e.stopPropagation();
              this.overflowOpen = !this.overflowOpen;
            }}
          >${shellIcon('more', 'ic')}</button>
        </div>
        ${this.overflowOpen
          ? html`
              <div class="tools-menu" role="menu" aria-label="More diff actions">
                <button
                  type="button"
                  class="tools-menu-item"
                  role="menuitemcheckbox"
                  aria-checked=${this.ignoreWhitespace ? 'true' : 'false'}
                  @click=${() => { this.overflowOpen = false; this.emit('diff-option', { key: 'ignoreWhitespace' }); }}
                >${shellIcon('space', 'ic')} Ignore whitespace</button>
                <button
                  type="button"
                  class="tools-menu-item"
                  role="menuitem"
                  @click=${() => { this.overflowOpen = false; this.emit('diff-option', { key: 'contextDelta', delta: -1 }); }}
                >${shellIcon('ctx-minus', 'ic')} Decrease context (${this.contextLines})</button>
                <button
                  type="button"
                  class="tools-menu-item"
                  role="menuitem"
                  @click=${() => { this.overflowOpen = false; this.emit('diff-option', { key: 'contextDelta', delta: 1 }); }}
                >${shellIcon('ctx-plus', 'ic')} Increase context (${this.contextLines})</button>
                <button
                  type="button"
                  class="tools-menu-item"
                  role="menuitemcheckbox"
                  aria-checked=${this.entireFile ? 'true' : 'false'}
                  @click=${() => { this.overflowOpen = false; this.emit('diff-option', { key: 'entireFile' }); }}
                >${shellIcon('whole-file', 'ic')} Show entire file</button>
                <div class="tools-menu-sep"></div>
                <button
                  type="button"
                  class="tools-menu-item"
                  role="menuitem"
                  @click=${() => { this.overflowOpen = false; this.emit('open-history', { path: d.path }); }}
                >${shellIcon('history', 'ic')} File History & Blame</button>
                <button
                  type="button"
                  class="tools-menu-item"
                  role="menuitem"
                  @click=${() => { this.overflowOpen = false; copyDiff(); }}
                >${shellIcon('copy', 'ic')} Copy unified diff</button>
                <button
                  type="button"
                  class="tools-menu-item"
                  role="menuitem"
                  @click=${() => { this.overflowOpen = false; this.emit('open-file', { path: d.path }); }}
                >${shellIcon('files', 'ic')} Open in authoring workspace</button>
              </div>
            `
          : ''}
      </div>`}

      <div class="scroll ${this.wordWrap ? 'wrap' : ''} ${this.readOnly ? 'read-only' : ''} ${this.sideBySide && !this.wordWrap && !this.compact && !d.binary && !d.largeFile && d.hunks.length > 0 ? 'is-sbs-unwrapped' : ''}">
        ${d.binary
          ? html`
              <div class="binary-card">
                <div class="binary-head">
                  <span>Binary file changed · ${d.binary.mime}</span>
                  <button
                    type="button"
                    class="btn xs ${this.stagedMode ? '' : 'primary'}"
                    @click=${() => this.emit(this.stagedMode ? 'unstage-file' : 'stage-file', { path: d.path })}
                  >${this.stagedMode ? 'Unstage File' : 'Stage File'}</button>
                </div>
                <div class="binary-grid">
                  <div class="binary-side">
                    <div class="binary-side-head"><span>HEAD</span><span class="mono">${d.binary.oldSizeBytes} B</span></div>
                    <div class="binary-stage">
                      ${d.binary.oldDataUrl
                        ? html`<img src=${d.binary.oldDataUrl} alt="Previous version of ${d.path}" />`
                        : html`<span class="empty-desc">Binary snapshot</span>`}
                    </div>
                  </div>
                  <div class="binary-side">
                    <div class="binary-side-head"><span>Working</span><span class="mono">${d.binary.newSizeBytes} B</span></div>
                    <div class="binary-stage">
                      ${d.binary.newDataUrl
                        ? html`<img src=${d.binary.newDataUrl} alt="Working version of ${d.path}" />`
                        : html`<span class="empty-desc">Binary snapshot</span>`}
                    </div>
                  </div>
                </div>
              </div>
            `
          : d.largeFile
            ? html`
                <div class="empty-card">
                  ${shellIcon('alert', 'ic')}
                  <h2 class="empty-title">Large / minified file (${d.largeFile.sizeLabel} · ${d.largeFile.lineCount.toLocaleString()} lines)</h2>
                  <p class="empty-desc">Diff rendering is skipped by default so the workspace stays responsive.</p>
                  <div style="display:flex;gap:8px;">
                    <button type="button" class="btn" @click=${() => this.emit('diff-reveal-large', { path: d.path })}>
                      ${shellIcon('eye', 'ic')} Load diff anyway
                    </button>
                    <button
                      type="button"
                      class="btn primary"
                      @click=${() => this.emit(this.stagedMode ? 'unstage-file' : 'stage-file', { path: d.path })}
                    >${this.stagedMode ? 'Unstage File' : 'Stage File'}</button>
                  </div>
                </div>
              `
            : html`
                ${metaNotes.length > 0 ? html`<div class="meta-bar mono">${metaNotes.join(' · ')}</div>` : ''}
                ${d.hunks.length === 0
                  ? html`<div class="empty-card"><p class="empty-desc">No textual differences shown.</p></div>`
                  : this.sideBySide && !this.wordWrap
                    ? this.renderUnwrappedSideBySideFile(d.path, d.hunks)
                    : html`<div class="unified-inner">${d.hunks.map((hk, hIdx) => {
                        const prev = hIdx > 0 ? d.hunks[hIdx - 1] : null;
                        const gap = prev ? hk.oldStart - (prev.oldStart + prev.oldCount) : 0;
                        return html`${gap > 0 ? this.renderGapRow(gap) : ''}${this.renderHunk(d.path, hk)}`;
                      })}</div>`}
              `}
      </div>
    `;
  }
}

customElements.define('spectre-git-diff', SpectreGitDiff);
