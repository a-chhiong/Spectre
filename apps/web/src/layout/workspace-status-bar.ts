import { LitElement, html, css, type TemplateResult } from 'lit';
import { quietScrollbarStyles } from '../../../../packages/ui/styles/scrollbars';
import type { Subscription } from 'rxjs';
import { projectManager } from '../../../../packages/state/project-manager';
import { gitService } from '../../../../packages/state/git/git-service';
import { updateService, type UpdateInfo } from '../../../../packages/state/update-service';
import { showToast } from '../../../../packages/ui/toast';
import { shellIcon } from '../../../../packages/ui/shell-icons';
import type {
  FsStatus,
  ProjectRecord,
  StorageMode,
  WorkspaceFile
} from '../../../../packages/core/types/workspace';

interface CursorLineDetail {
  line?: number;
  column?: number;
  path?: string;
}

export class WorkspaceStatusBar extends LitElement {
  static properties = {
    activeView: { type: String },
    projects: { type: Array },
    currentKey: { type: String },
    mode: { type: String },
    fsStatus: { type: String },
    dirtyPaths: { type: Array },
    activeFile: { type: Object },
    gitInitialized: { type: Boolean },
    gitBranch: { type: String },
    gitDetachedSha: { type: String },
    gitAhead: { type: Number },
    gitBehind: { type: Number },
    gitBusy: { type: Boolean },
    updateInfo: { type: Object },
    dismissedVersion: { type: String },
    cursorLine: { type: Number },
    cursorColumn: { type: Number },
    statsOpen: { type: Boolean, state: true }
  };

  declare activeView: string;
  declare projects: ProjectRecord[];
  declare currentKey: string;
  declare mode: StorageMode;
  declare fsStatus: FsStatus;
  declare dirtyPaths: string[];
  declare activeFile: WorkspaceFile | null;
  declare gitInitialized: boolean;
  declare gitBranch: string;
  declare gitDetachedSha: string;
  declare gitAhead: number;
  declare gitBehind: number;
  declare gitBusy: boolean;
  declare updateInfo: UpdateInfo | null;
  declare dismissedVersion: string;
  declare cursorLine: number;
  declare cursorColumn: number;
  declare statsOpen: boolean;

  private subs: Subscription[] = [];
  private _cursorPath = '';
  private _onWindowClick?: (e: MouseEvent) => void;
  private _onWindowKeydown?: (e: KeyboardEvent) => void;
  private _onCursorLine?: (e: Event) => void;

  static styles = css`
    ${quietScrollbarStyles}
    :host {
      display: block;
      flex: 0 0 auto;
      position: relative;
      z-index: 65;
      font-family: var(--font-sans);
    }
    .bar {
      position: relative;
      width: 100%;
      height: 20px;
      display: flex;
      align-items: center;
      padding: 0 8px;
      background: #0e7f8c;
      color: #ffffff;
      font-family: var(--font-sans);
      font-size: 10px;
      line-height: 1;
      white-space: nowrap;
      border-top: 1px solid var(--border, #e3e6ea);
      box-sizing: border-box;
      overflow: visible;
      user-select: none;
    }
    :host-context(html[data-theme='dark']) .bar {
      background: #0b4f57;
      color: #e6f4f6;
    }
    /* Material-style indeterminate linear progress while fetch/pull/push runs. */
    .status-progress {
      position: absolute;
      left: 0;
      right: 0;
      top: 0;
      height: 3px;
      overflow: hidden;
      background: rgba(255, 255, 255, 0.18);
      pointer-events: none;
      z-index: 2;
    }
    .status-progress::before,
    .status-progress::after {
      content: '';
      position: absolute;
      top: 0;
      bottom: 0;
      background: #ffffff;
      border-radius: 999px;
    }
    .status-progress::before {
      animation: status-progress-primary 1.6s cubic-bezier(0.65, 0.815, 0.735, 0.395) infinite;
    }
    .status-progress::after {
      animation: status-progress-secondary 1.6s cubic-bezier(0.165, 0.84, 0.44, 1) infinite;
      animation-delay: 1.1s;
    }
    @keyframes status-progress-primary {
      0% { left: -35%; right: 100%; }
      60%, 100% { left: 100%; right: -90%; }
    }
    @keyframes status-progress-secondary {
      0% { left: -200%; right: 100%; }
      60%, 100% { left: 107%; right: -8%; }
    }
    @media (prefers-reduced-motion: reduce) {
      .status-progress::before,
      .status-progress::after {
        animation-duration: 3.2s;
      }
    }
    .slot {
      height: 100%;
      display: flex;
      align-items: center;
      border: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      padding: 0;
      min-width: 0;
    }
    .status-slot {
      flex: 0 0 196px;
      gap: 4px;
      margin-left: -4px;
      padding: 0 4px;
      border-radius: 3px;
      cursor: pointer;
      text-align: left;
      overflow: hidden;
    }
    .status-slot:hover {
      background: rgba(255, 255, 255, 0.14);
    }
    .status-slot:active {
      background: rgba(255, 255, 255, 0.22);
    }
    .status-slot:focus-visible,
    .branch-chip:focus-visible,
    .update-chip:focus-visible,
    .words-btn:focus-visible {
      outline: 2px solid #ffffff;
      outline-offset: -2px;
    }
    .status-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      flex: 0 0 auto;
      background: #86efac;
      transition: background 0.15s ease;
    }
    .status-dot.virtual {
      background: transparent;
      border: 1.5px solid rgba(255, 255, 255, 0.7);
      box-sizing: border-box;
    }
    .status-dot.dirty,
    .status-dot.saving {
      background: #fde68a;
    }
    .status-dot.conflict,
    .status-dot.missing-folder {
      background: #fecaca;
    }
    .mode-ic {
      width: 11px;
      height: 11px;
      flex: 0 0 auto;
      display: block;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .status-text {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .status-text.is-dirty,
    .status-text.is-saving {
      color: #fde68a;
      font-weight: 600;
    }
    .status-text.is-error {
      color: #fecaca;
      font-weight: 600;
    }
    :host-context(html[data-theme='dark']) .status-text.is-dirty,
    :host-context(html[data-theme='dark']) .status-text.is-saving {
      color: #fde68a;
    }
    .status-sep {
      opacity: 0.72;
      flex: 0 0 auto;
    }
    .status-action {
      flex: 0 0 auto;
      text-decoration: underline;
      text-underline-offset: 1.5px;
    }
    .sep {
      flex: 0 0 1px;
      width: 1px;
      height: 10px;
      margin: 0 4px;
      background: rgba(255, 255, 255, 0.28);
    }
    .sep.is-hidden {
      visibility: hidden;
    }
    .branch-slot {
      flex: 0 0 84px;
      overflow: hidden;
    }
    .branch-chip {
      height: 100%;
      max-width: 100%;
      min-width: 0;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 0 4px;
      border: 0;
      border-radius: 3px;
      background: transparent;
      color: inherit;
      font: inherit;
      cursor: pointer;
      overflow: hidden;
    }
    .branch-chip:hover,
    .update-chip:hover,
    .words-btn:hover {
      background: rgba(255, 255, 255, 0.14);
    }
    .branch-chip.is-detached {
      color: #fde68a;
      font-weight: 600;
    }
    .branch-chip .ic {
      width: 11px;
      height: 11px;
      flex: 0 0 auto;
      display: block;
    }
    .branch-name {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .branch-stat {
      flex: 0 0 auto;
      opacity: 0.72;
    }
    .update-slot {
      flex: 0 0 116px;
      padding-left: 2px;
      overflow: hidden;
    }
    .update-chip {
      height: 14px;
      max-width: 108px;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 0 6px;
      border: 0;
      border-radius: 3px;
      background: rgba(255, 255, 255, 0.2);
      color: inherit;
      font: inherit;
      font-size: 9.5px;
      font-weight: 600;
      cursor: pointer;
      overflow: hidden;
      white-space: nowrap;
    }
    .update-chip:hover {
      background: rgba(255, 255, 255, 0.32);
    }
    .update-chip .ic {
      width: 10px;
      height: 10px;
      flex: 0 0 auto;
      display: block;
    }
    .update-chip span {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    :host-context(html[data-theme='dark']) .update-chip {
      background: rgba(255, 255, 255, 0.16);
    }
    .spacer {
      flex: 1 1 auto;
      min-width: 8px;
    }
    .meta {
      flex: 0 0 auto;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .meta-lncol {
      flex: 0 0 76px;
      width: 76px;
      overflow: hidden;
      text-overflow: ellipsis;
      opacity: 0.86;
    }
    .stats-wrap {
      position: relative;
      flex: 0 0 74px;
      width: 74px;
    }
    .words-btn {
      width: 74px;
      height: 100%;
      display: inline-flex;
      align-items: center;
      justify-content: flex-end;
      gap: 2px;
      padding: 0 2px;
      border: 0;
      border-radius: 3px;
      background: transparent;
      color: inherit;
      font: inherit;
      cursor: pointer;
      white-space: nowrap;
      overflow: hidden;
    }
    .words-btn .caret {
      font-size: 8px;
      opacity: 0.8;
      flex: 0 0 auto;
    }
    .words-long {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .words-short {
      display: none;
    }
    .stats-pop {
      position: absolute;
      right: 0;
      bottom: calc(100% + 6px);
      min-width: 196px;
      padding: 10px 12px;
      border: 1px solid var(--border-strong, #cfd4db);
      border-radius: 8px;
      background: var(--bg-raised, #ffffff);
      color: var(--text, #1c2026);
      box-shadow: var(--shadow-pop, 0 12px 28px rgba(15, 23, 42, 0.16));
      box-sizing: border-box;
      white-space: normal;
      z-index: 70;
    }
    .stats-title {
      margin-bottom: 8px;
      font-size: 9.5px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      color: var(--text-3, #8a93a0);
    }
    .stats-grid {
      display: flex;
      gap: 16px;
    }
    .stats-grid > div {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .stats-grid strong {
      font-size: 13px;
      font-weight: 700;
      color: var(--text, #1c2026);
    }
    .stats-grid span {
      font-size: 9.5px;
      color: var(--text-2, #5b6471);
    }
    @media (max-width: 720px) {
      .bar {
        height: 24px;
      }
      .status-slot {
        flex: 1 1 64px;
        min-width: 0;
      }
      .branch-slot {
        flex: 0 0 84px;
      }
      .update-slot {
        flex: 0 0 116px;
      }
      .meta {
        gap: 0;
      }
      .meta-lncol {
        display: none;
      }
      .stats-wrap {
        flex: 0 0 54px;
        width: 54px;
      }
      .words-btn {
        width: 54px;
      }
      .words-long {
        display: none;
      }
      .words-short {
        display: inline;
      }
    }
  `;

  constructor() {
    super();
    this.activeView = 'files';
    this.projects = [];
    this.currentKey = '';
    this.mode = 'virtual';
    this.fsStatus = 'ready';
    this.dirtyPaths = [];
    this.activeFile = null;
    this.gitInitialized = false;
    this.gitBranch = '';
    this.gitDetachedSha = '';
    this.gitAhead = 0;
    this.gitBehind = 0;
    this.gitBusy = false;
    this.updateInfo = null;
    this.dismissedVersion = '';
    this.cursorLine = 1;
    this.cursorColumn = 1;
    this.statsOpen = false;
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.subs.push(
      projectManager.projects$.subscribe((p) => (this.projects = p)),
      projectManager.currentProjectKey$.subscribe((k) => (this.currentKey = k)),
      projectManager.projectMode$.subscribe((m) => (this.mode = m)),
      projectManager.fsStatus$.subscribe((s) => (this.fsStatus = s)),
      projectManager.dirtyPaths$.subscribe((p) => (this.dirtyPaths = p)),
      projectManager.activeFile$.subscribe((file) => {
        this.activeFile = file;
        const path = file?.path || '';
        if (path !== this._cursorPath) {
          this._cursorPath = path;
          this.cursorLine = 1;
          this.cursorColumn = 1;
        }
        if (!file) this.statsOpen = false;
      }),
      gitService.repoInitialized$.subscribe((v) => (this.gitInitialized = v)),
      gitService.status$.subscribe((st) => {
        this.gitBranch = st.branch;
        this.gitDetachedSha = st.detachedHead?.shortSha || '';
        this.gitAhead = st.ahead;
        this.gitBehind = st.behind;
      }),
      gitService.remoteBusy$.subscribe((v) => (this.gitBusy = v)),
      updateService.updateInfo$.subscribe((info) => (this.updateInfo = info)),
      updateService.dismissedVersion$.subscribe((v) => (this.dismissedVersion = v))
    );

    this._onCursorLine = (e: Event) => {
      const detail = (e as CustomEvent<CursorLineDetail>).detail;
      if (!detail || typeof detail.line !== 'number') return;
      const activePath = this.activeFile?.path || '';
      if (detail.path && activePath && detail.path !== activePath) return;
      this.cursorLine = Math.max(1, Math.round(detail.line));
      this.cursorColumn =
        typeof detail.column === 'number' ? Math.max(1, Math.round(detail.column)) : 1;
    };
    window.addEventListener('spectre-editor-cursor-line', this._onCursorLine);

    this._onWindowClick = (e: MouseEvent) => {
      if (!this.statsOpen) return;
      const path = e.composedPath ? e.composedPath() : [];
      const inside = path.some(
        (node) =>
          node instanceof Element &&
          (node.classList.contains('stats-wrap') || node.classList.contains('stats-pop'))
      );
      if (!inside) this.statsOpen = false;
    };
    this._onWindowKeydown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && this.statsOpen) {
        e.preventDefault();
        this.statsOpen = false;
      }
    };
    window.addEventListener('click', this._onWindowClick);
    window.addEventListener('keydown', this._onWindowKeydown);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.subs.forEach((s) => s.unsubscribe());
    this.subs = [];
    if (this._onCursorLine) window.removeEventListener('spectre-editor-cursor-line', this._onCursorLine);
    if (this._onWindowClick) window.removeEventListener('click', this._onWindowClick);
    if (this._onWindowKeydown) window.removeEventListener('keydown', this._onWindowKeydown);
  }

  private isPhysical(): boolean {
    return this.mode === 'physical' || projectManager.isTauri;
  }

  private modeIcon(physical: boolean): TemplateResult {
    if (physical) {
      return html`
        <svg class="mode-ic" viewBox="0 0 12 12" aria-hidden="true">
          <rect x="1" y="1.6" width="10" height="8.8" rx="1.6"></rect>
          <path d="M3 8.2h4.4M3 4.6h2.2"></path>
        </svg>
      `;
    }
    return html`
      <svg class="mode-ic" viewBox="0 0 12 12" aria-hidden="true">
        <path d="M1 3.2L6 .6l5 2.6v5.6L6 11.4l-5-2.6z"></path>
        <path d="M1 3.2L6 5.8l5-2.6M6 5.8v5.6"></path>
      </svg>
    `;
  }

  private handleStatusClick(): void {
    const physical = this.isPhysical();
    const project = this.projects.find((p) => p.key === this.currentKey);

    if (physical && !project) {
      void projectManager.openLocalFolder();
      return;
    }
    if (physical && this.fsStatus === 'missing-folder') {
      void projectManager.relocateCurrentFolder();
      return;
    }
    if (physical && this.fsStatus === 'conflict') {
      this.dispatchEvent(
        new CustomEvent('resolve-fs-conflict', { bubbles: true, composed: true })
      );
      return;
    }
    const active = projectManager.activeFile$.value;
    if (!active) {
      showToast(project ? 'Nothing to save' : 'No project open', 'info');
      return;
    }
    void projectManager.saveActiveFileNow();
  }

  private handleStatusKeydown(e: KeyboardEvent): void {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      this.handleStatusClick();
    }
  }

  private handleBranchClick(): void {
    if (this.activeView === 'git') {
      this.dispatchEvent(
        new CustomEvent('git-branch-switcher-request', { bubbles: true, composed: true })
      );
      return;
    }
    this.dispatchEvent(
      new CustomEvent('explorer-view-request', {
        detail: { view: 'git' },
        bubbles: true,
        composed: true
      })
    );
  }

  private handleUpdateClick(): void {
    void updateService.openReleasePage();
  }

  private handleWordsClick(e: Event): void {
    e.stopPropagation();
    this.statsOpen = !this.statsOpen;
  }

  private workspaceStats(): { words: number; chars: number; lines: number } {
    const content =
      this.activeFile && typeof this.activeFile.content === 'string'
        ? this.activeFile.content
        : '';
    const trimmed = content.trim();
    return {
      words: trimmed ? trimmed.split(/\s+/).length : 0,
      chars: content.length,
      lines: content.length === 0 ? 0 : content.split('\n').length
    };
  }

  private formatCount(value: number): string {
    return value.toLocaleString('en-US');
  }

  render(): TemplateResult {
    const physical = this.isPhysical();
    const project = this.projects.find((p) => p.key === this.currentKey);
    const hasDirty = this.dirtyPaths.length > 0;
    const dirty = this.fsStatus === 'dirty' || hasDirty;
    const saving = this.fsStatus === 'saving';

    const modeLabel = physical ? 'Disk' : 'Sandbox';
    let stateText = '';
    let stateClass = '';
    let actionText = '';
    let dotClass = '';

    if (!physical) {
      if (!project) {
        dotClass = 'virtual';
        stateText = 'No project open';
      } else if (saving) {
        dotClass = 'saving';
        stateText = 'Saving…';
        stateClass = 'is-saving';
      } else if (dirty) {
        dotClass = 'dirty';
        stateText = 'Unsaved · ⌘S';
        stateClass = 'is-dirty';
      } else {
        dotClass = '';
        stateText = 'Saved in browser';
      }
    } else if (!project) {
      dotClass = 'virtual';
      stateText = 'Open folder…';
      actionText = 'Open folder';
    } else if (this.fsStatus === 'missing-folder') {
      dotClass = 'missing-folder';
      stateText = 'Folder missing';
      stateClass = 'is-error';
      actionText = 'Relocate';
    } else if (this.fsStatus === 'conflict') {
      dotClass = 'conflict';
      stateText = 'Changed on disk';
      stateClass = 'is-error';
      actionText = 'Resolve';
    } else if (saving) {
      dotClass = 'saving';
      stateText = 'Saving…';
      stateClass = 'is-saving';
    } else if (dirty) {
      dotClass = 'dirty';
      stateText = 'Unsaved · ⌘S';
      stateClass = 'is-dirty';
    } else {
      stateText = 'Saved to disk';
    }

    const actionLabel = actionText
      ? `${modeLabel} · ${stateText} · ${actionText}`
      : `${modeLabel} · ${stateText} — click to save`;

    const branchVisible = this.gitInitialized && Boolean(this.gitBranch || this.gitDetachedSha);
    const branchLabel = this.gitDetachedSha ? `HEAD · ${this.gitDetachedSha}` : this.gitBranch;
    const branchAria = this.gitDetachedSha
      ? `HEAD detached at ${this.gitDetachedSha} — open branch switcher`
      : `Branch ${this.gitBranch} — open Source Control`;
    const branchTitle = this.gitDetachedSha
      ? `HEAD detached at ${this.gitDetachedSha} — open branch switcher`
      : this.activeView === 'git'
        ? `Branch ${this.gitBranch} — switch or create branch`
        : `Branch ${this.gitBranch} — open Source Control`;

    const updateVisible = Boolean(
      projectManager.isTauri &&
        this.updateInfo?.hasUpdate &&
        this.updateInfo.latestVersion &&
        this.updateInfo.latestVersion !== this.dismissedVersion
    );
    const updateLabel = updateVisible
      ? `Spectre v${this.updateInfo!.latestVersion}`
      : '';
    const updateAria = updateVisible
      ? `${updateLabel} available — open release page`
      : '';

    const hasFile = Boolean(this.activeFile);
    const stats = this.workspaceStats();
    const wordsLabel = this.formatCount(stats.words);
    const charsLabel = this.formatCount(stats.chars);
    const linesLabel = this.formatCount(stats.lines);

    return html`
      <div class="bar" role="contentinfo" aria-label="Workspace status bar" aria-busy=${this.gitBusy ? 'true' : 'false'}>
        ${this.gitBusy
          ? html`<div
              class="status-progress"
              role="progressbar"
              aria-label="Git remote operation in progress"
            ></div>`
          : ''}
        <button
          type="button"
          class="slot status-slot"
          title=${actionLabel}
          aria-label=${actionLabel}
          @click=${this.handleStatusClick}
          @keydown=${this.handleStatusKeydown}
        >
          <span class="status-dot ${dotClass}"></span>
          ${this.modeIcon(physical)}
          <span class="status-text ${stateClass}">${stateText}</span>
          ${actionText
            ? html`<span class="status-sep">·</span><span class="status-action">${actionText}</span>`
            : ''}
        </button>

        <span class="sep ${branchVisible ? '' : 'is-hidden'}" aria-hidden="true"></span>
        <div class="slot branch-slot">
          ${branchVisible
            ? html`
                <button
                  type="button"
                  class="branch-chip ${this.gitDetachedSha ? 'is-detached' : ''}"
                  title=${branchTitle}
                  aria-label=${branchAria}
                  @click=${this.handleBranchClick}
                >
                  ${shellIcon(this.gitDetachedSha ? 'commit' : 'branch', 'ic')}
                  <span class="branch-name">${branchLabel}</span>
                  ${!this.gitDetachedSha && this.gitAhead > 0
                    ? html`<span class="branch-stat">↑${this.gitAhead}</span>`
                    : ''}
                  ${!this.gitDetachedSha && this.gitBehind > 0
                    ? html`<span class="branch-stat">↓${this.gitBehind}</span>`
                    : ''}
                </button>
              `
            : ''}
        </div>

        <span class="sep ${branchVisible && updateVisible ? '' : 'is-hidden'}" aria-hidden="true"></span>
        <div class="slot update-slot">
          ${updateVisible
            ? html`
                <button
                  type="button"
                  class="update-chip"
                  title=${`${updateLabel} available — open release page`}
                  aria-label=${updateAria}
                  @click=${this.handleUpdateClick}
                >
                  ${shellIcon('import', 'ic')}
                  <span>${updateLabel}</span>
                </button>
              `
            : ''}
        </div>

        <span class="spacer"></span>

        ${hasFile
          ? html`
              <div class="meta">
                <span class="meta-lncol" title="Cursor position"
                  >Ln ${this.cursorLine}, Col ${this.cursorColumn}</span
                >
                <div class="stats-wrap">
                  <button
                    type="button"
                    class="words-btn"
                    aria-haspopup="dialog"
                    aria-expanded=${this.statsOpen ? 'true' : 'false'}
                    aria-label=${`Document statistics — ${wordsLabel} words`}
                    title="Document statistics"
                    @click=${this.handleWordsClick}
                  >
                    <span class="words-long">${wordsLabel} words</span>
                    <span class="words-short">${wordsLabel}w</span>
                    <span class="caret" aria-hidden="true">▾</span>
                  </button>
                  ${this.statsOpen
                    ? html`
                        <div
                          class="stats-pop"
                          role="dialog"
                          aria-label="Document statistics"
                          @click=${(e: Event) => e.stopPropagation()}
                        >
                          <div class="stats-title">Document statistics</div>
                          <div class="stats-grid">
                            <div><strong>${wordsLabel}</strong><span>words</span></div>
                            <div><strong>${charsLabel}</strong><span>chars</span></div>
                            <div><strong>${linesLabel}</strong><span>lines</span></div>
                          </div>
                        </div>
                      `
                    : ''}
                </div>
              </div>
            `
          : ''}
      </div>
    `;
  }
}

customElements.define('workspace-status-bar', WorkspaceStatusBar);
