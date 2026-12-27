import { LitElement, html, css, type TemplateResult } from 'lit';
import type { GitBlameLine, GitCommit } from '../../core/git/types';
import { shellIcon } from '../shell-icons';
import { gitSharedStyles } from './git-styles';

export class SpectreGitHistory extends LitElement {
  static properties = {
    path: { type: String },
    history: { type: Array },
    blame: { type: Array },
    mode: { type: String }
  };

  declare path: string;
  declare history: GitCommit[];
  declare blame: GitBlameLine[];
  declare mode: 'history' | 'blame';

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
      .scroll {
        flex: 1;
        min-height: 0;
        overflow: auto;
        padding: 10px 12px;
      }
      .hist-row {
        display: grid;
        grid-template-columns: 74px minmax(0, 1fr) 120px 80px;
        align-items: center;
        gap: 10px;
        padding: 7px 10px;
        border: 1px solid var(--border, #e3e6ea);
        border-radius: 6px;
        margin-bottom: 6px;
        font-size: 12px;
        cursor: pointer;
      }
      .hist-row:hover {
        background: var(--git-row-hover);
      }
      .blame-row {
        display: grid;
        grid-template-columns: 180px 44px minmax(0, 1fr);
        align-items: stretch;
        font-family: var(--font-mono);
        font-size: 12px;
        line-height: 1.5;
        white-space: pre;
      }
      .blame-gutter {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 0 8px;
        border-right: 1px solid var(--border, #e3e6ea);
        color: var(--text-3, #8a93a0);
        font-size: 10.5px;
        overflow: hidden;
        background: var(--bg-chrome, #f7f8fa);
        cursor: pointer;
        border-top: 0;
        border-left: 0;
        border-bottom: 0;
        text-align: left;
      }
      .blame-gutter.group-start {
        border-top: 1px solid var(--border, #e3e6ea);
      }
      .blame-gutter:hover {
        color: var(--accent-fg);
      }
      .blame-ln {
        padding: 0 8px 0 4px;
        text-align: right;
        color: var(--text-3, #8a93a0);
        user-select: none;
        border-right: 1px solid var(--border, #e3e6ea);
      }
      .blame-code {
        padding: 0 10px;
      }
    `
  ];

  constructor() {
    super();
    this.path = '';
    this.history = [];
    this.blame = [];
    this.mode = 'history';
  }

  private emit(name: string, detail: Record<string, unknown> = {}): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  render(): TemplateResult {
    return html`
      <div class="strip">
        <button type="button" class="icon-btn" aria-label="Back to Local Changes" @click=${() => this.emit('history-back')}>
          ${shellIcon('chev-right', 'ic')}
        </button>
        <span class="mono" style="font-size:11.5px;font-weight:600;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
          ${this.path || 'File History'}
        </span>
        <div class="git-tabs" role="tablist" aria-label="File history mode">
          <button
            type="button"
            role="tab"
            class="git-tab"
            aria-selected=${this.mode === 'history' ? 'true' : 'false'}
            @click=${() => (this.mode = 'history')}
          >History (${this.history.length})</button>
          <button
            type="button"
            role="tab"
            class="git-tab"
            aria-selected=${this.mode === 'blame' ? 'true' : 'false'}
            @click=${() => (this.mode = 'blame')}
          >Blame</button>
        </div>
      </div>

      <div class="scroll">
        ${this.mode === 'history'
          ? this.history.length === 0
            ? html`<p class="empty-desc">No commit history found for this file.</p>`
            : this.history.map(
                (c) => html`
                  <div class="hist-row" @click=${() => this.emit('history-open-commit', { sha: c.sha })}>
                    <span class="mono" style="color:var(--accent-fg);">${c.shortSha}</span>
                    <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${c.subject}</span>
                    <span style="color:var(--text-2);font-size:11px;">${c.author}</span>
                    <span style="color:var(--text-3);font-size:11px;text-align:right;">${c.relativeTime}</span>
                  </div>
                `
              )
          : this.blame.length === 0
            ? html`<p class="empty-desc">Blame data unavailable for this file.</p>`
            : this.blame.map(
                (line) => html`
                  <div class="blame-row">
                    <button
                      type="button"
                      class="blame-gutter ${line.groupStart ? 'group-start' : ''}"
                      @click=${() => this.emit('history-open-commit', { sha: line.sha })}
                    >
                      ${line.groupStart
                        ? html`<span class="mono">${line.shortSha}</span><span>${line.author}</span>`
                        : ''}
                    </button>
                    <span class="blame-ln">${line.lineNumber}</span>
                    <span class="blame-code">${line.content}</span>
                  </div>
                `
              )}
      </div>
    `;
  }
}

customElements.define('spectre-git-history', SpectreGitHistory);
