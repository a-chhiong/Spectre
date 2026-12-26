import { LitElement, html, css, svg, type TemplateResult } from 'lit';
import { computeGraphLanes } from '../../core/git/parsers';
import type { GitCommit, GitCommitDetail, GitGraphLaneRow } from '../../core/git/types';
import { copyPlainText } from '../clipboard';
import { shellIcon } from '../shell-icons';
import { showToast } from '../toast';
import { gitSharedStyles } from './git-styles';

const LANE_COLORS = ['#3b82f6', '#8b5cf6', '#f59e0b', '#0d9488'];

export class SpectreGitGraph extends LitElement {
  static properties = {
    commits: { type: Array },
    selectedSha: { type: String },
    compareSha: { type: String },
    detail: { type: Object },
    searchQuery: { type: String },
    searchField: { type: String },
    detailTab: { type: String, state: true },
    windowOpen: { type: Boolean, state: true }
  };

  declare commits: GitCommit[];
  declare selectedSha: string;
  declare compareSha: string;
  declare detail: GitCommitDetail | null;
  declare searchQuery: string;
  declare searchField: 'message' | 'author' | 'sha';
  declare detailTab: 'commit' | 'changes';
  declare windowOpen: boolean;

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
      .split {
        flex: 1;
        min-height: 0;
        display: grid;
        grid-template-rows: minmax(200px, 52%) minmax(180px, 48%);
      }
      .list {
        overflow-y: auto;
        overflow-x: hidden;
        border-bottom: 1px solid var(--border, #e3e6ea);
      }
      .row {
        display: grid;
        grid-template-columns: 78px minmax(140px, 1fr) 110px 68px 68px;
        align-items: center;
        gap: 8px;
        height: 30px;
        padding: 0 10px 0 4px;
        border-bottom: 1px solid var(--border-subtle, var(--border, #eef0f3));
        font-size: 12px;
        cursor: pointer;
      }
      .row:hover {
        background: var(--git-row-hover);
      }
      .row.selected {
        background: var(--accent-soft);
      }
      .row.compare {
        box-shadow: inset 3px 0 0 var(--git-chart-2);
      }
      .lane-svg {
        display: block;
        width: 78px;
        height: 30px;
      }
      .msg-cell {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        overflow: hidden;
      }
      .msg-text {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .author {
        font-size: 11px;
        color: var(--text-2, #5b6471);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .time, .sha {
        font-size: 11px;
        color: var(--text-3, #8a93a0);
        white-space: nowrap;
      }
      .detail {
        display: flex;
        flex-direction: column;
        min-height: 0;
        overflow: hidden;
        background: var(--bg-editor, #ffffff);
      }
      .detail-body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 12px 14px;
      }
      .detail-subject {
        margin: 0 0 6px;
        font-size: 14px;
        font-weight: 650;
      }
      .meta-grid {
        display: grid;
        grid-template-columns: 74px minmax(0, 1fr);
        gap: 4px 10px;
        font-size: 11.5px;
        margin-bottom: 12px;
      }
      .meta-grid > span {
        min-width: 0;
        overflow-wrap: anywhere;
      }
      .meta-key { color: var(--text-3, #8a93a0); }
      .file-row {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 5px 8px;
        border-radius: 5px;
        font-size: 11.5px;
      }
      .file-row:hover { background: var(--git-row-hover); }
      .commit-actions {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 10px;
      }
      dialog.commit-dlg {
        width: min(880px, 92vw);
        height: min(620px, 84vh);
        display: none;
        flex-direction: column;
      }
      dialog.commit-dlg[open] {
        display: flex;
      }
    `
  ];

  constructor() {
    super();
    this.commits = [];
    this.selectedSha = '';
    this.compareSha = '';
    this.detail = null;
    this.searchQuery = '';
    this.searchField = 'message';
    this.detailTab = 'commit';
    this.windowOpen = false;
  }

  updated(changed: Map<PropertyKey, unknown>): void {
    if (changed.has('windowOpen')) {
      const dlg = this.renderRoot.querySelector<HTMLDialogElement>('dialog.commit-dlg');
      if (!dlg) return;
      if (this.windowOpen && !dlg.open) {
        if (typeof dlg.showModal === 'function') dlg.showModal();
        else dlg.setAttribute('open', '');
      } else if (!this.windowOpen && dlg.open) {
        if (typeof dlg.close === 'function') dlg.close();
        else dlg.removeAttribute('open');
      }
    }
  }

  private emit(name: string, detail: Record<string, unknown> = {}): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  private filteredCommits(): GitCommit[] {
    const q = this.searchQuery.trim().toLowerCase();
    if (!q) return this.commits;
    return this.commits.filter((c) => {
      if (this.searchField === 'author') return c.author.toLowerCase().includes(q) || c.authorEmail.toLowerCase().includes(q);
      if (this.searchField === 'sha') return c.sha.toLowerCase().includes(q);
      return c.subject.toLowerCase().includes(q) || c.body.toLowerCase().includes(q);
    });
  }

  private renderLaneSvg(lane: GitGraphLaneRow | undefined): TemplateResult {
    if (!lane) return html`<span></span>`;
    const spacing = 14;
    const xOf = (idx: number) => 12 + idx * spacing;
    const nodeColor = LANE_COLORS[lane.colorIndex % LANE_COLORS.length];
    return html`
      <svg class="lane-svg" viewBox="0 0 78 30" aria-hidden="true">
        ${lane.activeLanes.map((lIdx) => {
          const x = xOf(lIdx);
          return svg`<line x1=${x} y1="0" x2=${x} y2="30" stroke=${LANE_COLORS[lIdx % LANE_COLORS.length]} stroke-width="2" opacity="0.65" />`;
        })}
        ${lane.mergeEdges.map((edge) => {
          const x1 = xOf(edge.fromLane);
          const x2 = xOf(edge.toLane);
          return svg`<path d="M ${x1} 15 C ${x1} 24, ${x2} 22, ${x2} 30" fill="none" stroke=${LANE_COLORS[edge.colorIndex % LANE_COLORS.length]} stroke-width="2" opacity="0.85" />`;
        })}
        ${svg`<circle cx=${xOf(lane.lane)} cy="15" r="4.5" fill=${nodeColor} stroke="var(--bg-editor, #ffffff)" stroke-width="1.5" />`}
      </svg>
    `;
  }

  private renderDetailBody(detail: GitCommitDetail): TemplateResult {
    const c = detail.commit;
    return this.detailTab === 'commit'
      ? html`
          <h2 class="detail-subject">${c.subject}</h2>
          ${c.body ? html`<p class="empty-desc" style="white-space:pre-wrap;margin-bottom:10px;">${c.body}</p>` : ''}
          <div class="meta-grid">
            <span class="meta-key">SHA</span>
            <span class="mono">${c.sha}</span>
            <span class="meta-key">Author</span>
            <span>${c.author} &lt;${c.authorEmail}&gt;</span>
            <span class="meta-key">Date</span>
            <span>${c.dateLabel} (${c.relativeTime})</span>
            <span class="meta-key">Parents</span>
            <span class="mono">${c.parents.map((p) => p.slice(0, 7)).join(', ') || '(root)'}</span>
          </div>
          <div class="commit-actions">
            <button type="button" class="btn xs" @click=${() => this.emit('commit-action', { action: 'branch', sha: c.sha })}>${shellIcon('branch', 'ic')} Branch here…</button>
            <button type="button" class="btn xs" @click=${() => this.emit('commit-action', { action: 'tag', sha: c.sha })}>${shellIcon('tag', 'ic')} Tag here…</button>
            <button type="button" class="btn xs" @click=${() => this.emit('commit-action', { action: 'detach', sha: c.sha })}>${shellIcon('commit', 'ic')} Checkout detached</button>
            <button type="button" class="btn xs" @click=${() => this.emit('commit-action', { action: 'cherry-pick', sha: c.sha })}>Cherry-pick</button>
            <button type="button" class="btn xs" @click=${() => this.emit('commit-action', { action: 'revert', sha: c.sha })}>Revert</button>
            <button type="button" class="btn xs ghost-danger" @click=${() => this.emit('commit-action', { action: 'reset', sha: c.sha })}>Reset here…</button>
            <button
              type="button"
              class="btn xs"
              @click=${() => void copyPlainText(c.sha).then((ok) => showToast(ok ? `Copied ${c.shortSha}` : 'Copy failed', ok ? 'success' : 'error'))}
            >${shellIcon('copy', 'ic')} Copy SHA</button>
          </div>
        `
      : html`
          ${detail.files.length === 0
            ? html`<p class="empty-desc">No changed files.</p>`
            : detail.files.map(
                (f) => html`
                  <div class="file-row">
                    <span class="file-status st-${f.status}">${f.status}</span>
                    <span class="mono" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${f.path}</span>
                    <span class="mono" style="color:var(--git-add-fg);">+${f.additions}</span>
                    <span class="mono" style="color:var(--git-del-fg);">−${f.deletions}</span>
                    <button type="button" class="icon-btn" aria-label="File history" @click=${() => this.emit('open-history', { path: f.path })}>
                      ${shellIcon('history', 'ic')}
                    </button>
                  </div>
                `
              )}
        `;
  }

  render(): TemplateResult {
    const visible = this.filteredCommits();
    const lanes = computeGraphLanes(visible);

    return html`
      <div class="strip">
        <span style="font-size:12px;font-weight:600;">All Commits (${visible.length})</span>
        <span style="flex:1;"></span>
        <input
          type="search"
          class="form-input"
          style="max-width:220px;height:22px;font-size:11px;"
          placeholder="Search commits…"
          aria-label="Search commits"
          .value=${this.searchQuery}
          @input=${(e: Event) => {
            this.searchQuery = (e.target as HTMLInputElement).value;
          }}
        />
        ${this.compareSha
          ? html`<button type="button" class="btn xs" @click=${() => this.emit('commit-clear-compare')}>Clear compare</button>`
          : ''}
      </div>

      <div class="split">
        <div class="list" role="listbox" aria-label="Commit history">
          ${visible.length === 0
            ? html`<div class="empty-card"><p class="empty-desc">No commits match your filter.</p></div>`
            : visible.map((c, idx) => {
                const isSelected = c.sha === this.selectedSha;
                const isCompare = c.sha === this.compareSha;
                return html`
                  <div
                    class="row ${isSelected ? 'selected' : ''} ${isCompare ? 'compare' : ''}"
                    role="option"
                    aria-selected=${isSelected ? 'true' : 'false'}
                    @click=${(e: MouseEvent) => {
                      if ((e.ctrlKey || e.metaKey) && this.selectedSha && c.sha !== this.selectedSha) {
                        this.emit('commit-compare', { baseSha: this.selectedSha, targetSha: c.sha });
                      } else {
                        this.emit('commit-select', { sha: c.sha });
                      }
                    }}
                    @dblclick=${() => {
                      this.emit('commit-select', { sha: c.sha });
                      this.windowOpen = true;
                    }}
                  >
                    ${this.renderLaneSvg(lanes[idx])}
                    <div class="msg-cell">
                      ${c.refs.slice(0, 3).map(
                        (r) => html`<span class="pill ${r.kind === 'main' ? 'accent' : r.kind === 'tag' ? 'warn' : ''}">${r.label}</span>`
                      )}
                      <span class="msg-text" title=${c.subject}>${c.subject}</span>
                    </div>
                    <span class="author">${c.author}</span>
                    <span class="time">${c.relativeTime}</span>
                    <span class="sha mono">${c.shortSha}</span>
                  </div>
                `;
              })}
        </div>

        <div class="detail">
          <div class="strip">
            <div class="git-tabs" role="tablist" aria-label="Commit details tabs">
              <button
                type="button"
                role="tab"
                class="git-tab"
                aria-selected=${this.detailTab === 'commit' ? 'true' : 'false'}
                @click=${() => (this.detailTab = 'commit')}
              >Commit</button>
              <button
                type="button"
                role="tab"
                class="git-tab"
                aria-selected=${this.detailTab === 'changes' ? 'true' : 'false'}
                @click=${() => (this.detailTab = 'changes')}
              >
                Changes ${this.detail ? html`<span class="pill mono">${this.detail.files.length}</span>` : ''}
              </button>
            </div>
            <span style="flex:1;"></span>
            ${this.detail
              ? html`
                  <button type="button" class="icon-btn" aria-label="Open in commit window" title="Pop out commit window" @click=${() => (this.windowOpen = true)}>
                    ${shellIcon('popout', 'ic')}
                  </button>
                `
              : ''}
          </div>
          <div class="detail-body">
            ${this.detail
              ? this.renderDetailBody(this.detail)
              : html`<p class="empty-desc">Select a commit above to inspect metadata and changed files. Ctrl/Cmd+Click another commit to compare.</p>`}
          </div>
        </div>
      </div>

      <dialog
        class="commit-dlg"
        aria-label="Commit details window"
        @cancel=${(e: Event) => {
          e.preventDefault();
          this.windowOpen = false;
        }}
        @click=${(e: MouseEvent) => {
          if (e.target === e.currentTarget) this.windowOpen = false;
        }}
      >
        <div class="strip">
          <span class="mono" style="font-size:11.5px;font-weight:600;">${this.detail?.commit.shortSha || ''}</span>
          <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;">
            ${this.detail?.commit.subject || ''}
          </span>
          <button type="button" class="icon-btn" aria-label="Close commit window" @click=${() => (this.windowOpen = false)}>
            ${shellIcon('close', 'ic')}
          </button>
        </div>
        <div class="detail-body">
          ${this.detail ? this.renderDetailBody(this.detail) : ''}
        </div>
      </dialog>
    `;
  }
}

customElements.define('spectre-git-graph', SpectreGitGraph);
