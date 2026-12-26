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
  GitDiffHunk
} from '../../core/git/types';
import { copyPlainText } from '../clipboard';
import { shellIcon, formatColorForPath, formatIconForPath } from '../shell-icons';
import { showToast } from '../toast';
import { gitSharedStyles } from './git-styles';

export class SpectreGitDiff extends LitElement {
  static properties = {
    diff: { type: Object },
    conflict: { type: Object },
    sideBySide: { type: Boolean },
    wordWrap: { type: Boolean },
    ignoreWhitespace: { type: Boolean },
    entireFile: { type: Boolean },
    stagedMode: { type: Boolean },
    isClean: { type: Boolean },
    selectedLines: { type: Object, state: true },
    activeHunkIdx: { type: Number, state: true },
    activeConflictIdx: { type: Number, state: true }
  };

  declare diff: GitDiffFile | null;
  declare conflict: GitConflictData | null;
  declare sideBySide: boolean;
  declare wordWrap: boolean;
  declare ignoreWhitespace: boolean;
  declare entireFile: boolean;
  declare stagedMode: boolean;
  declare isClean: boolean;
  declare selectedLines: Record<string, number[]>;
  declare activeHunkIdx: number;
  declare activeConflictIdx: number;

  private lastSelected: { hunkId: string; index: number } | null = null;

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
      .file-info {
        display: flex;
        align-items: center;
        gap: 6px;
        flex: 1;
        min-width: 0;
      }
      .file-path {
        font-family: var(--font-mono);
        font-size: 11.5px;
        font-weight: 600;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .add-c { color: var(--git-add-fg); font-family: var(--font-mono); font-size: 11px; font-weight: 600; }
      .del-c { color: var(--git-del-fg); font-family: var(--font-mono); font-size: 11px; font-weight: 600; }
      .strip-tools {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        flex-shrink: 0;
      }
      .scroll {
        flex: 1;
        min-height: 0;
        overflow: auto;
        padding: 10px 12px;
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
        margin-bottom: 12px;
        border: 1px solid var(--border, #e3e6ea);
        border-radius: 7px;
        overflow: hidden;
        background: var(--bg-editor, #ffffff);
      }
      .hunk.staged {
        border-color: var(--git-success-border);
      }
      .hunk-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 4px 8px;
        background: var(--bg-chrome, #f7f8fa);
        border-bottom: 1px solid var(--border, #e3e6ea);
        font-family: var(--font-mono);
        font-size: 10.5px;
        color: var(--text-3, #8a93a0);
      }
      .hunk-actions {
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      .diff-table {
        width: 100%;
        border-collapse: collapse;
        font-family: var(--font-mono);
        font-size: 12px;
        line-height: 1.5;
      }
      .diff-line {
        display: grid;
        grid-template-columns: 42px 42px 18px minmax(0, 1fr);
        align-items: stretch;
        white-space: pre;
      }
      .wrap .diff-line {
        white-space: pre-wrap;
        word-break: break-word;
      }
      .diff-line.add { background: var(--git-add-bg); }
      .diff-line.del { background: var(--git-del-bg); }
      .diff-line.selected {
        box-shadow: inset 3px 0 0 var(--accent, #0ea5b4);
      }
      .ln {
        padding: 0 6px;
        text-align: right;
        color: var(--text-3, #8a93a0);
        user-select: none;
        font-size: 11px;
        border-right: 1px solid var(--border, #e3e6ea);
      }
      .ln.selectable {
        cursor: pointer;
      }
      .ln.selectable:hover {
        background: var(--accent-soft);
        color: var(--accent-fg);
      }
      .sig {
        text-align: center;
        user-select: none;
        color: var(--text-3, #8a93a0);
      }
      .diff-line.add .sig { color: var(--git-add-fg); }
      .diff-line.del .sig { color: var(--git-del-fg); }
      .code {
        padding: 0 8px 0 4px;
      }
      .sbs-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
      }
      .sbs-cell {
        display: grid;
        grid-template-columns: 40px minmax(0, 1fr);
        white-space: pre;
        font-family: var(--font-mono);
        font-size: 12px;
        line-height: 1.5;
        min-height: 18px;
      }
      .sbs-cell.left { border-right: 1px solid var(--border, #e3e6ea); }
      .sbs-cell.del { background: var(--git-del-bg); }
      .sbs-cell.add { background: var(--git-add-bg); }
      .sbs-cell.selected { box-shadow: inset 3px 0 0 var(--accent, #0ea5b4); }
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
    this.entireFile = false;
    this.stagedMode = false;
    this.isClean = false;
    this.selectedLines = {};
    this.activeHunkIdx = 0;
    this.activeConflictIdx = 0;
  }

  private emit(name: string, detail: Record<string, unknown> = {}): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  private toggleLine(hunk: GitDiffHunk, index: number, shiftKey: boolean): void {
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

  private clearSelection(hunkId: string): void {
    const copy = { ...this.selectedLines };
    delete copy[hunkId];
    this.selectedLines = copy;
  }

  private jumpHunk(delta: number): void {
    const count = this.diff?.hunks.length || 0;
    if (count === 0) return;
    this.activeHunkIdx = (this.activeHunkIdx + delta + count) % count;
    const el = this.renderRoot.querySelectorAll('.hunk')[this.activeHunkIdx];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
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

  private renderHunk(path: string, hunk: GitDiffHunk): TemplateResult {
    const selected = this.selectedLines[hunk.id] || [];
    const selSet = new Set(selected);
    const hasSel = selected.length > 0;
    const isStaged = Boolean(hunk.staged || this.stagedMode);

    return html`
      <div class="hunk ${isStaged ? 'staged' : ''}">
        <div class="hunk-head">
          <span>${hunk.header}</span>
          <div class="hunk-actions">
            ${hasSel
              ? html`
                  <button
                    type="button"
                    class="btn xs primary"
                    @click=${() => {
                      this.emit(isStaged ? 'unstage-lines' : 'stage-lines', { path, hunk, lineIndices: selected });
                      this.clearSelection(hunk.id);
                    }}
                  >
                    ${isStaged ? `Unstage ${selected.length} line(s)` : `Stage ${selected.length} line(s)`}
                  </button>
                  ${!isStaged
                    ? html`
                        <button
                          type="button"
                          class="btn xs ghost-danger"
                          @click=${() => {
                            this.emit('discard-lines', { path, hunk, lineIndices: selected });
                            this.clearSelection(hunk.id);
                          }}
                        >
                          Discard ${selected.length}
                        </button>
                      `
                    : ''}
                  <button type="button" class="btn xs" @click=${() => this.clearSelection(hunk.id)}>Clear</button>
                `
              : html`
                  <button
                    type="button"
                    class="btn xs ${isStaged ? '' : 'primary'}"
                    @click=${() =>
                      this.emit(isStaged ? 'unstage-lines' : 'stage-lines', { path, hunk, lineIndices: [] })}
                  >
                    ${isStaged ? 'Unstage Hunk' : 'Stage Hunk'}
                  </button>
                  ${!isStaged
                    ? html`
                        <button
                          type="button"
                          class="btn xs ghost-danger"
                          @click=${() => this.emit('discard-lines', { path, hunk, lineIndices: [] })}
                        >
                          Discard
                        </button>
                      `
                    : ''}
                `}
          </div>
        </div>
        ${this.sideBySide
          ? hunk.lines.map((line, idx) => {
              const isSel = selSet.has(idx);
              const left = line.kind === 'del' || line.kind === 'ctx';
              const right = line.kind === 'add' || line.kind === 'ctx';
              return html`
                <div class="sbs-grid">
                  <div class="sbs-cell left ${line.kind === 'del' ? 'del' : ''} ${isSel ? 'selected' : ''}">
                    <span
                      class="ln ${line.kind === 'del' ? 'selectable' : ''}"
                      @click=${(e: MouseEvent) => this.toggleLine(hunk, idx, e.shiftKey)}
                    >${left ? (line.oldLine ?? '') : ''}</span>
                    <span class="code">${left ? line.content : ''}</span>
                  </div>
                  <div class="sbs-cell ${line.kind === 'add' ? 'add' : ''} ${isSel ? 'selected' : ''}">
                    <span
                      class="ln ${line.kind === 'add' ? 'selectable' : ''}"
                      @click=${(e: MouseEvent) => this.toggleLine(hunk, idx, e.shiftKey)}
                    >${right ? (line.newLine ?? '') : ''}</span>
                    <span class="code">${right ? line.content : ''}</span>
                  </div>
                </div>
              `;
            })
          : hunk.lines.map((line, idx) => {
              const isSel = selSet.has(idx);
              const selectable = line.kind !== 'ctx';
              return html`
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
                  <span class="sig">${line.kind === 'add' ? '+' : line.kind === 'del' ? '-' : ' '}</span>
                  <span class="code">${line.content}</span>
                </div>
              `;
            })}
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
                : 'Pick a changed file from the sidebar to review hunks, stage lines, or preview rendered changes.'}
            </p>
          </div>
        </div>
      `;
    }

    const statusLabel = d.status === 'R' && d.similarity === 100 ? 'R100' : d.status;
    const hideCounts = Boolean(d.binary || d.largeFile || d.hunks.length === 0);
    const metaNotes: string[] = [];
    if (d.renamedFrom) metaNotes.push(`Renamed from ${d.renamedFrom} (${d.similarity ?? 100}%)`);
    if (d.modeChange) metaNotes.push(`Mode ${d.modeChange}`);
    if (d.eolWarning) metaNotes.push(`Line endings ${d.eolWarning}`);

    return html`
      <div class="strip">
        <div class="file-info">
          <span class="file-status st-${d.status}">${statusLabel}</span>
          <span style="color:${formatColorForPath(d.path)};display:inline-flex;">${formatIconForPath(d.path, 'ic')}</span>
          <span class="file-path" title=${d.path}>${d.path}</span>
          ${d.renamedFrom ? html`<span class="pill mono">← ${d.renamedFrom}</span>` : ''}
          ${d.modeChange ? html`<span class="pill mono">${d.modeChange}</span>` : ''}
          ${d.binary ? html`<span class="pill mono">Binary</span>` : ''}
          ${d.largeFile ? html`<span class="pill warn mono">${d.largeFile.sizeLabel}</span>` : ''}
          ${!hideCounts
            ? html`<span class="add-c">+${d.additions}</span><span class="del-c">−${d.deletions}</span>`
            : ''}
        </div>
        <div class="strip-tools" role="toolbar" aria-label="Diff tools">
          <button
            type="button"
            class="icon-btn"
            aria-label="Previous hunk"
            title="Previous hunk (Alt+↑)"
            @click=${() => this.jumpHunk(-1)}
          >${shellIcon('arrow-up', 'ic')}</button>
          <button
            type="button"
            class="icon-btn"
            aria-label="Next hunk"
            title="Next hunk (Alt+↓)"
            @click=${() => this.jumpHunk(1)}
          >${shellIcon('arrow-down', 'ic')}</button>
          <button
            type="button"
            class="icon-btn"
            aria-label="Side-by-side diff"
            aria-pressed=${this.sideBySide ? 'true' : 'false'}
            title="Toggle side-by-side diff"
            @click=${() => this.emit('diff-option', { key: 'sideBySide' })}
          >${shellIcon('side-by-side', 'ic')}</button>
          <button
            type="button"
            class="icon-btn"
            aria-label="Ignore whitespace"
            aria-pressed=${this.ignoreWhitespace ? 'true' : 'false'}
            title="Ignore whitespace"
            @click=${() => this.emit('diff-option', { key: 'ignoreWhitespace' })}
          >${shellIcon('sliders', 'ic')}</button>
          <button
            type="button"
            class="icon-btn"
            aria-label="File history and blame"
            title="File History & Blame"
            @click=${() => this.emit('open-history', { path: d.path })}
          >${shellIcon('history', 'ic')}</button>
          <button
            type="button"
            class="icon-btn"
            aria-label="Copy unified diff"
            title="Copy unified diff"
            @click=${() => {
              const txt = d.raw || formatUnifiedDiff(d.path, d.hunks);
              void copyPlainText(txt).then((ok) =>
                showToast(ok ? `Copied diff for ${d.path}` : 'Copy failed', ok ? 'success' : 'error')
              );
            }}
          >${shellIcon('copy', 'ic')}</button>
          <button
            type="button"
            class="icon-btn"
            aria-label="Open file in authoring workspace"
            title="Open in authoring workspace"
            @click=${() => this.emit('open-file', { path: d.path })}
          >${shellIcon('files', 'ic')}</button>
        </div>
      </div>

      <div class="scroll ${this.wordWrap ? 'wrap' : ''}">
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
                  : d.hunks.map((hk) => this.renderHunk(d.path, hk))}
              `}
      </div>
    `;
  }
}

customElements.define('spectre-git-diff', SpectreGitDiff);
