import { LitElement, html, css, type TemplateResult } from 'lit';
import type { GitCapabilities, GitExecResult, GitLogEntry, GitMode } from '../../core/git/types';
import { shellIcon } from '../shell-icons';
import { gitSharedStyles } from './git-styles';

const CONSOLE_PRESETS = [
  'status',
  'log --oneline -8',
  'branch -vv',
  'reflog -n 6',
  'diff --stat',
  'stash list',
  'tag -l',
  'help'
];

interface ConsoleTranscriptItem {
  id: number;
  cmd: string;
  out: string;
  exitCode: number;
  durationMs: number;
}

export class SpectreGitConsole extends LitElement {
  static properties = {
    open: { type: Boolean },
    minimized: { type: Boolean },
    maximized: { type: Boolean },
    activeTab: { type: String },
    filter: { type: String },
    mode: { type: String },
    branch: { type: String },
    logs: { type: Array },
    capabilities: { type: Object },
    inputValue: { type: String, state: true },
    transcript: { type: Array, state: true }
  };

  declare open: boolean;
  declare minimized: boolean;
  declare maximized: boolean;
  declare activeTab: 'activity' | 'console';
  declare filter: 'all' | 'errors';
  declare mode: GitMode;
  declare branch: string;
  declare logs: GitLogEntry[];
  declare capabilities: GitCapabilities;
  declare inputValue: string;
  declare transcript: ConsoleTranscriptItem[];

  private history: string[] = ['git status', 'git branch -vv', 'git log --oneline -5'];
  private historyIdx = -1;
  private seq = 0;

  static styles = [
    gitSharedStyles,
    css`
      dialog.console-dlg {
        width: min(920px, 92vw);
        height: min(560px, 82vh);
        display: none;
        flex-direction: column;
      }
      dialog.console-dlg[open] {
        display: flex;
      }
      dialog.console-dlg.maximized {
        width: calc(100vw - 24px);
        height: calc(100vh - 24px);
      }
      .titlebar {
        flex: 0 0 34px;
        height: 34px;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 0 6px 0 10px;
        border-bottom: 1px solid var(--border, #e3e6ea);
        background: var(--bg-chrome, #f7f8fa);
      }
      .title {
        flex: 1;
        margin: 0;
        font-size: 12px;
        font-weight: 600;
      }
      .substrip {
        flex: 0 0 auto;
        min-height: 36px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px;
        padding: 4px 10px;
        border-bottom: 1px solid var(--border, #e3e6ea);
        background: var(--bg-chrome, #f7f8fa);
      }
      .sub-actions {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .body {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        background: var(--bg-editor, #ffffff);
      }
      .log-list {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 8px 10px;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .log-row {
        flex-shrink: 0;
        border: 1px solid var(--border, #e3e6ea);
        border-radius: 7px;
        overflow: hidden;
      }
      .log-row.is-error {
        border-color: var(--git-danger-border);
      }
      .log-head {
        display: flex;
        align-items: center;
        gap: 7px;
        width: 100%;
        padding: 6px 8px;
        border: 0;
        background: transparent;
        color: inherit;
        text-align: left;
        cursor: pointer;
        font-family: inherit;
      }
      .log-head:hover {
        background: var(--git-row-hover);
      }
      .log-cmd {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 11.5px;
        color: var(--accent-fg, #087f8c);
      }
      .log-meta {
        font-size: 10.5px;
        color: var(--text-3, #8a93a0);
        flex-shrink: 0;
      }
      .exit-badge {
        min-width: 18px;
        height: 16px;
        padding: 0 5px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 4px;
        font-family: var(--font-mono);
        font-size: 10px;
        font-weight: 700;
      }
      .exit-badge.ok {
        background: var(--git-success-soft);
        color: var(--git-add-fg);
        border: 1px solid var(--git-success-border);
      }
      .exit-badge.err {
        background: var(--git-danger-soft);
        color: var(--git-danger);
        border: 1px solid var(--git-danger-border);
      }
      pre.log-pre {
        margin: 0;
        padding: 8px 12px 9px 28px;
        border-top: 1px solid var(--border, #e3e6ea);
        background: var(--bg-canvas-muted, #f5f6f8);
        font-size: 11px;
        line-height: 1.5;
        white-space: pre-wrap;
        word-break: break-word;
      }
      .log-row.is-error pre.log-pre {
        color: var(--git-danger);
      }
      .presets {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 5px;
        padding: 7px 10px;
        border-bottom: 1px solid var(--border, #e3e6ea);
        background: var(--bg-canvas-muted, #f5f6f8);
      }
      .chip {
        height: 22px;
        padding: 0 7px;
        border: 1px solid var(--border, #e3e6ea);
        border-radius: 5px;
        background: var(--bg-editor, #ffffff);
        color: var(--text-2, #5b6471);
        font-size: 10.5px;
        cursor: pointer;
      }
      .chip:hover {
        border-color: var(--git-accent-border);
        background: var(--accent-soft);
        color: var(--accent-fg);
      }
      .transcript {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 10px 12px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .welcome {
        flex-shrink: 0;
        font-size: 11px;
        color: var(--text-3, #8a93a0);
        padding-bottom: 6px;
        border-bottom: 1px dashed var(--border, #e3e6ea);
      }
      .entry {
        flex-shrink: 0;
      }
      .entry-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 11.5px;
        margin-bottom: 4px;
      }
      .entry-cmd {
        color: var(--accent-fg, #087f8c);
        font-weight: 600;
      }
      .entry-out {
        margin: 0;
        padding: 7px 10px;
        border: 1px solid var(--border, #e3e6ea);
        border-radius: 6px;
        background: var(--bg-canvas-muted, #f5f6f8);
        font-size: 11px;
        line-height: 1.5;
        white-space: pre-wrap;
        word-break: break-word;
      }
      .entry.is-error .entry-out {
        border-color: var(--git-danger-border);
        color: var(--git-danger);
      }
      .prompt-bar {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 10px;
        border-top: 1px solid var(--border, #e3e6ea);
        background: var(--bg-chrome, #f7f8fa);
      }
      .minimized-pill {
        position: fixed;
        left: 50%;
        bottom: 14px;
        transform: translateX(-50%);
        z-index: 90;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 4px 6px 4px 10px;
        border: 1px solid var(--git-border-strong);
        border-radius: 999px;
        background: var(--bg-raised, #ffffff);
        box-shadow: var(--shadow-pop, 0 10px 26px rgba(0, 0, 0, 0.2));
        cursor: pointer;
        font-size: 11.5px;
        font-weight: 600;
      }
      .empty-hint {
        padding: 36px 20px;
        text-align: center;
        color: var(--text-3, #8a93a0);
        font-size: 12px;
      }
    `
  ];

  constructor() {
    super();
    this.open = false;
    this.minimized = false;
    this.maximized = false;
    this.activeTab = 'activity';
    this.filter = 'all';
    this.mode = 'sandbox';
    this.branch = 'main';
    this.logs = [];
    this.capabilities = {
      remotes: false,
      hooks: false,
      nativeTerminal: false,
      interactiveRebase: false,
      lineStage: true,
      blame: false,
      realReflog: false,
      exportZipWithGit: false
    };
    this.inputValue = '';
    this.transcript = [];
  }

  updated(changed: Map<PropertyKey, unknown>): void {
    if (changed.has('open') || changed.has('minimized')) {
      const dlg = this.renderRoot.querySelector<HTMLDialogElement>('dialog.console-dlg');
      if (!dlg) return;
      const shouldShow = this.open && !this.minimized;
      if (shouldShow && !dlg.open) {
        if (typeof dlg.showModal === 'function') dlg.showModal();
        else dlg.setAttribute('open', '');
        if (this.activeTab === 'console') {
          requestAnimationFrame(() => this.focusInput());
        }
      } else if (!shouldShow && dlg.open) {
        if (typeof dlg.close === 'function') dlg.close();
        else dlg.removeAttribute('open');
      }
    }
  }

  focusInput(): void {
    const inp = this.renderRoot.querySelector<HTMLInputElement>('#git-console-input');
    if (inp) inp.focus();
  }

  appendResult(cmd: string, result: GitExecResult): void {
    const out = [result.stdout, result.stderr].filter(Boolean).join('\n').trim() || '(no output)';
    this.transcript = [
      ...this.transcript,
      {
        id: ++this.seq,
        cmd,
        out,
        exitCode: result.exitCode,
        durationMs: result.durationMs
      }
    ].slice(-60);
    void this.updateComplete.then(() => {
      const sc = this.renderRoot.querySelector('.transcript');
      if (sc) sc.scrollTop = sc.scrollHeight;
    });
  }

  private emit(name: string, detail: Record<string, unknown> = {}): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  private submitCommand(raw: string): void {
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (this.history[0] !== trimmed) {
      this.history = [trimmed, ...this.history].slice(0, 40);
    }
    this.historyIdx = -1;
    this.inputValue = '';
    if (trimmed.toLowerCase() === 'clear') {
      this.transcript = [];
      return;
    }
    this.emit('console-run', { command: trimmed });
  }

  private handleInputKeydown(e: KeyboardEvent): void {
    if (e.key === 'Enter') {
      e.preventDefault();
      this.submitCommand(this.inputValue);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (this.history.length === 0) return;
      this.historyIdx = Math.min(this.historyIdx + 1, this.history.length - 1);
      this.inputValue = this.history[this.historyIdx];
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (this.historyIdx <= 0) {
        this.historyIdx = -1;
        this.inputValue = '';
      } else {
        this.historyIdx -= 1;
        this.inputValue = this.history[this.historyIdx];
      }
    }
  }

  render(): TemplateResult {
    const errCount = this.logs.filter((l) => l.exitCode !== 0).length;
    const filtered = this.filter === 'errors' ? this.logs.filter((l) => l.exitCode !== 0) : this.logs;

    return html`
      ${this.open && this.minimized
        ? html`
            <div
              class="minimized-pill"
              role="region"
              aria-label="Minimized Git Console and Activity"
              @click=${() => this.emit('console-restore')}
            >
              ${shellIcon('terminal', 'ic')}
              <span>Git Console & Activity</span>
              ${errCount > 0 ? html`<span class="pill danger">${errCount} err</span>` : ''}
              <button
                type="button"
                class="icon-btn"
                aria-label="Close console window"
                title="Close console window"
                @click=${(e: Event) => {
                  e.stopPropagation();
                  this.emit('console-close');
                }}
              >
                ${shellIcon('close', 'ic')}
              </button>
            </div>
          `
        : ''}

      <dialog
        class="console-dlg ${this.maximized ? 'maximized' : ''}"
        aria-labelledby="git-console-title"
        @cancel=${(e: Event) => {
          e.preventDefault();
          this.emit('console-close');
        }}
        @click=${(e: MouseEvent) => {
          if (e.target === e.currentTarget) {
            this.emit('console-close');
          }
        }}
      >
        <div class="titlebar">
          ${shellIcon('terminal', 'ic')}
          <h1 id="git-console-title" class="title">Git Console & Activity</h1>
          <span class="pill mono ${this.mode === 'sandbox' ? 'warn' : ''}">
            ${this.mode === 'sandbox' ? 'Sandbox · Local Git' : `Disk · ${this.branch || 'HEAD'}`}
          </span>
          <button
            type="button"
            class="icon-btn"
            aria-label="Minimize console window"
            title="Minimize"
            @click=${() => this.emit('console-minimize')}
          >
            ${shellIcon('minus', 'ic')}
          </button>
          <button
            type="button"
            class="icon-btn"
            aria-label=${this.maximized ? 'Restore console size' : 'Maximize console window'}
            title=${this.maximized ? 'Restore size' : 'Maximize'}
            @click=${() => this.emit('console-toggle-maximize')}
          >
            ${shellIcon('maximize', 'ic')}
          </button>
          <button
            type="button"
            class="icon-btn"
            aria-label="Close console window"
            title="Close (Esc)"
            @click=${() => this.emit('console-close')}
          >
            ${shellIcon('close', 'ic')}
          </button>
        </div>

        <div class="substrip">
          <div class="git-tabs" role="tablist" aria-label="Console views">
            <button
              type="button"
              role="tab"
              class="git-tab"
              aria-selected=${this.activeTab === 'activity' ? 'true' : 'false'}
              @click=${() => this.emit('console-tab', { tab: 'activity' })}
            >
              Activity & Hook Log
              <span class="pill mono">${this.logs.length}</span>
              ${errCount > 0 ? html`<span class="pill danger mono">${errCount}</span>` : ''}
            </button>
            <button
              type="button"
              role="tab"
              class="git-tab"
              aria-selected=${this.activeTab === 'console' ? 'true' : 'false'}
              @click=${() => {
                this.emit('console-tab', { tab: 'console' });
                requestAnimationFrame(() => this.focusInput());
              }}
            >
              Git Console
              <span class="log-meta">non-interactive</span>
            </button>
          </div>
          <div class="sub-actions">
            ${this.activeTab === 'activity'
              ? html`
                  <button
                    type="button"
                    class="btn xs ${this.filter === 'all' ? 'primary' : ''}"
                    @click=${() => this.emit('console-filter', { filter: 'all' })}
                  >
                    All (${this.logs.length})
                  </button>
                  <button
                    type="button"
                    class="btn xs ${this.filter === 'errors' ? 'danger' : ''}"
                    @click=${() => this.emit('console-filter', { filter: 'errors' })}
                  >
                    Errors (${errCount})
                  </button>
                  <button type="button" class="btn xs" @click=${() => this.emit('console-clear-logs')}>
                    Clear
                  </button>
                `
              : html`
                  <span class="pill mono">
                    ${this.mode === 'sandbox' ? 'local-only' : 'git --no-pager'}
                  </span>
                  ${this.capabilities.nativeTerminal
                    ? html`
                        <button
                          type="button"
                          class="btn xs"
                          @click=${() => this.emit('console-open-terminal')}
                        >
                          ${shellIcon('popout', 'ic')} Open native terminal
                        </button>
                      `
                    : ''}
                  <button
                    type="button"
                    class="btn xs"
                    @click=${() => {
                      this.transcript = [];
                    }}
                  >
                    Clear
                  </button>
                `}
          </div>
        </div>

        <div class="body">
          ${this.activeTab === 'activity'
            ? html`
                <div class="log-list" role="tabpanel" aria-label="Activity and Hook Log">
                  ${filtered.length === 0
                    ? html`<div class="empty-hint">
                        ${this.filter === 'errors'
                          ? 'No errors logged.'
                          : 'Git commands and hook output will appear here.'}
                      </div>`
                    : filtered.map((entry) => {
                        const isErr = entry.exitCode !== 0;
                        return html`
                          <div class="log-row ${isErr ? 'is-error' : ''}">
                            <button
                              type="button"
                              class="log-head"
                              aria-expanded=${entry.expanded ? 'true' : 'false'}
                              @click=${() => this.emit('console-toggle-log', { id: entry.id })}
                            >
                              ${shellIcon(entry.expanded ? 'chev-down' : 'chev-right', 'ic')}
                              <span class="exit-badge ${isErr ? 'err' : 'ok'}">${entry.exitCode}</span>
                              ${entry.kind === 'hook' ? html`<span class="pill warn">hook</span>` : ''}
                              ${entry.kind === 'console' ? html`<span class="pill accent">cli</span>` : ''}
                              <span class="log-meta mono">${entry.ts}</span>
                              <span class="log-meta mono">${entry.durationMs}ms</span>
                              <span class="log-cmd mono" title=${entry.cmd}>$ ${entry.cmd}</span>
                            </button>
                            ${entry.expanded
                              ? html`<pre class="log-pre mono">${entry.out || '(no output)'}</pre>`
                              : ''}
                          </div>
                        `;
                      })}
                </div>
              `
            : html`
                <div class="presets">
                  <span class="log-meta">Quick</span>
                  ${CONSOLE_PRESETS.map(
                    (preset) => html`
                      <button
                        type="button"
                        class="chip mono"
                        @click=${() => this.submitCommand(preset)}
                      >
                        ${preset}
                      </button>
                    `
                  )}
                </div>
                <div class="transcript" role="tabpanel" aria-label="Git Console">
                  <div class="welcome mono">
                    ${this.mode === 'sandbox'
                      ? 'Spectre Browser Sandbox · local-only IndexedDB Git runner. Type "help" for commands.'
                      : 'Spectre Git Runner (git --no-pager, non-interactive). Type "help" for commands.'}
                  </div>
                  ${this.transcript.map(
                    (item) => html`
                      <div class="entry ${item.exitCode !== 0 ? 'is-error' : ''}">
                        <div class="entry-head mono">
                          <span class="entry-cmd">$ ${item.cmd}</span>
                          <span class="log-meta">
                            <span class="exit-badge ${item.exitCode !== 0 ? 'err' : 'ok'}">
                              exit ${item.exitCode}
                            </span>
                            ${item.durationMs}ms
                          </span>
                        </div>
                        <pre class="entry-out mono">${item.out}</pre>
                      </div>
                    `
                  )}
                </div>
                <div class="prompt-bar">
                  <span class="mono" style="color: var(--accent-fg); font-weight: 700;">$</span>
                  <input
                    id="git-console-input"
                    type="text"
                    class="form-input mono"
                    .value=${this.inputValue}
                    placeholder=${this.mode === 'sandbox'
                      ? 'git status, log --oneline -8, branch -vv (local only)'
                      : 'git status, log --oneline -8, branch -vv, diff --stat, help'}
                    aria-label="Git console command input"
                    autocomplete="off"
                    spellcheck="false"
                    @input=${(e: Event) => {
                      this.inputValue = (e.target as HTMLInputElement).value;
                      this.historyIdx = -1;
                    }}
                    @keydown=${this.handleInputKeydown}
                  />
                  <button
                    type="button"
                    class="btn primary"
                    @click=${() => this.submitCommand(this.inputValue)}
                  >
                    Run
                  </button>
                </div>
              `}
        </div>
      </dialog>
    `;
  }
}

customElements.define('spectre-git-console', SpectreGitConsole);
