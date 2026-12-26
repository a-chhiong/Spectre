import { LitElement, html, css, type TemplateResult } from 'lit';
import type { Subscription } from 'rxjs';
import { gitService } from '../../state/git/git-service';
import type {
  GitBlameLine,
  GitBranch,
  GitCapabilities,
  GitCommit,
  GitCommitDetail,
  GitConflictData,
  GitDiffFile,
  GitDiffHunk,
  GitFileEntry,
  GitignorePreset,
  GitLogEntry,
  GitMode,
  GitRebaseTodoItem,
  GitReflogEntry,
  GitRemoteInfo,
  GitResetMode,
  GitStash,
  GitStatus,
  GitTag
} from '../../core/git/types';
import { shellIcon, formatColorForPath, formatIconForPath } from '../../ui/shell-icons';
import { showToast } from '../../ui/toast';
import { gitSharedStyles } from '../../ui/git/git-styles';
import '../../ui/git/git-console-window';
import '../../ui/git/git-dialogs';
import '../../ui/git/git-diff-view';
import '../../ui/git/git-graph-view';
import '../../ui/git/git-history-view';
import type { SpectreGitConsole } from '../../ui/git/git-console-window';
import type { GitDialogKind, GitDialogState } from '../../ui/git/git-dialogs';

type GitView = 'changes' | 'graph' | 'stashes' | 'history';
type PreviewCompareMode = 'diff' | 'preview';
type PreviewSnapshotMode = 'before' | 'side' | 'after';

export class SpectreGitWorkspace extends LitElement {
  static properties = {
    mode: { type: String, state: true },
    capabilities: { type: Object, state: true },
    repoInitialized: { type: Boolean, state: true },
    hasProvider: { type: Boolean, state: true },
    status: { type: Object, state: true },
    commits: { type: Array, state: true },
    branches: { type: Array, state: true },
    tags: { type: Array, state: true },
    stashes: { type: Array, state: true },
    reflog: { type: Array, state: true },
    remotes: { type: Array, state: true },
    logs: { type: Array, state: true },
    hasUnreadLogError: { type: Boolean, state: true },
    gitView: { type: String, state: true },
    selectedFile: { type: String, state: true },
    selectedStaged: { type: Boolean, state: true },
    activeDiff: { type: Object, state: true },
    activeConflict: { type: Object, state: true },
    previewCompareMode: { type: String, state: true },
    previewSnapshotMode: { type: String, state: true },
    headBlob: { type: String, state: true },
    workingBlob: { type: String, state: true },
    sideBySide: { type: Boolean, state: true },
    ignoreWhitespace: { type: Boolean, state: true },
    fileFilter: { type: String, state: true },
    commitSubject: { type: String, state: true },
    commitBody: { type: String, state: true },
    amendMode: { type: Boolean, state: true },
    selectedCommitSha: { type: String, state: true },
    compareCommitSha: { type: String, state: true },
    commitDetail: { type: Object, state: true },
    historyPath: { type: String, state: true },
    fileHistory: { type: Array, state: true },
    fileBlame: { type: Array, state: true },
    consoleOpen: { type: Boolean, state: true },
    consoleMinimized: { type: Boolean, state: true },
    consoleMaximized: { type: Boolean, state: true },
    consoleTab: { type: String, state: true },
    consoleFilter: { type: String, state: true },
    dialogKind: { type: String, state: true },
    dialogTargetSha: { type: String, state: true },
    dialogBranchName: { type: String, state: true },
    dialogError: { type: String, state: true },
    undoMenuOpen: { type: Boolean, state: true },
    repoMenuOpen: { type: Boolean, state: true },
    gitignorePreset: { type: String, state: true }
  };

  declare mode: GitMode;
  declare capabilities: GitCapabilities;
  declare repoInitialized: boolean;
  declare hasProvider: boolean;
  declare status: GitStatus;
  declare commits: GitCommit[];
  declare branches: GitBranch[];
  declare tags: GitTag[];
  declare stashes: GitStash[];
  declare reflog: GitReflogEntry[];
  declare remotes: GitRemoteInfo[];
  declare logs: GitLogEntry[];
  declare hasUnreadLogError: boolean;
  declare gitView: GitView;
  declare selectedFile: string;
  declare selectedStaged: boolean;
  declare activeDiff: GitDiffFile | null;
  declare activeConflict: GitConflictData | null;
  declare previewCompareMode: PreviewCompareMode;
  declare previewSnapshotMode: PreviewSnapshotMode;
  declare headBlob: string | null;
  declare workingBlob: string | null;
  declare sideBySide: boolean;
  declare ignoreWhitespace: boolean;
  declare fileFilter: string;
  declare commitSubject: string;
  declare commitBody: string;
  declare amendMode: boolean;
  declare selectedCommitSha: string;
  declare compareCommitSha: string;
  declare commitDetail: GitCommitDetail | null;
  declare historyPath: string;
  declare fileHistory: GitCommit[];
  declare fileBlame: GitBlameLine[];
  declare consoleOpen: boolean;
  declare consoleMinimized: boolean;
  declare consoleMaximized: boolean;
  declare consoleTab: 'activity' | 'console';
  declare consoleFilter: 'all' | 'errors';
  declare dialogKind: GitDialogKind;
  declare dialogTargetSha: string;
  declare dialogBranchName: string;
  declare dialogError: string | null;
  declare undoMenuOpen: boolean;
  declare repoMenuOpen: boolean;
  declare gitignorePreset: GitignorePreset;

  private subs: Subscription[] = [];

  static styles = [
    gitSharedStyles,
    css`
      :host {
        display: flex;
        flex: 1 1 auto;
        width: 100%;
        height: 100%;
        min-width: 0;
        min-height: 0;
        background: var(--bg-chrome, #f7f8fa);
        overflow: hidden;
      }
      .shell {
        display: grid;
        grid-template-columns: 260px minmax(0, 1fr);
        flex: 1;
        min-width: 0;
        min-height: 0;
      }
      .sidebar {
        position: relative;
        display: flex;
        flex-direction: column;
        min-width: 0;
        min-height: 0;
        border-right: 1px solid var(--border, #e3e6ea);
        background: var(--bg-chrome, #f7f8fa);
      }
      .repo-toolbar {
        display: flex;
        align-items: center;
        gap: 2px;
        flex: 1;
        min-width: 0;
      }
      .sep {
        width: 1px;
        height: 14px;
        margin: 0 3px;
        background: var(--border, #e3e6ea);
      }
      .badge-dot {
        position: absolute;
        top: 2px;
        right: 2px;
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: var(--git-danger);
        border: 1.5px solid var(--bg-chrome, #f7f8fa);
      }
      .badge-num {
        position: absolute;
        top: -2px;
        right: -2px;
        min-width: 13px;
        height: 13px;
        padding: 0 2px;
        border-radius: 999px;
        background: var(--accent, #0ea5b4);
        color: #fff;
        font-size: 8.5px;
        font-weight: 700;
        display: grid;
        place-items: center;
      }
      .nav-list {
        padding: 6px;
        display: flex;
        flex-direction: column;
        gap: 2px;
        border-bottom: 1px solid var(--border, #e3e6ea);
      }
      .nav-btn {
        display: flex;
        align-items: center;
        gap: 7px;
        width: 100%;
        height: 28px;
        padding: 0 8px;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--text-2, #5b6471);
        font-family: inherit;
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
        text-align: left;
      }
      .nav-btn:hover { background: var(--git-row-hover); color: var(--text); }
      .nav-btn.active { background: var(--accent-soft); color: var(--accent-fg); font-weight: 600; }
      .side-scroll {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 6px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .section-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 2px 6px;
        font-size: 10.5px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--text-3, #8a93a0);
      }
      .file-row {
        display: flex;
        align-items: center;
        gap: 6px;
        height: 26px;
        padding: 0 6px;
        border-radius: 5px;
        cursor: pointer;
        font-size: 11.5px;
      }
      .file-row:hover { background: var(--git-row-hover); }
      .file-row.selected { background: var(--accent-soft); }
      .file-name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .file-row .row-act { opacity: 0; }
      .file-row:hover .row-act, .file-row:focus-within .row-act { opacity: 1; }
      .side-foot {
        flex: 0 0 30px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        padding: 0 10px;
        border-top: 1px solid var(--border, #e3e6ea);
        font-size: 11px;
        color: var(--text-2, #5b6471);
      }
      .dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: var(--git-success);
      }
      .dot.sandbox {
        background: transparent;
        border: 1.5px solid var(--text-2, #5b6471);
      }
      .dot.dirty { background: var(--git-warn); }
      .main {
        display: flex;
        flex-direction: column;
        min-width: 0;
        min-height: 0;
        background: var(--bg-editor, #ffffff);
      }
      .composer {
        flex: 0 0 auto;
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 8px 10px;
        border-top: 1px solid var(--border, #e3e6ea);
        background: var(--bg-chrome, #f7f8fa);
      }
      .composer-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      textarea.form-input {
        height: auto;
        min-height: 46px;
        padding: 6px 8px;
        resize: vertical;
      }
      .banner {
        flex: 0 0 auto;
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px;
        padding: 7px 12px;
        border-top: 1px solid var(--git-warn-border);
        background: var(--git-warn-bg);
        font-size: 12px;
      }
      .banner.conflict {
        border-top-color: var(--git-danger-border);
        background: var(--git-danger-soft);
      }
      .popover {
        position: absolute;
        top: 34px;
        right: 6px;
        width: 240px;
        padding: 6px;
        border: 1px solid var(--git-border-strong);
        border-radius: 9px;
        background: var(--bg-raised, #ffffff);
        box-shadow: var(--shadow-pop, 0 12px 30px rgba(0, 0, 0, 0.2));
        z-index: 40;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .menu-item {
        display: flex;
        align-items: center;
        gap: 8px;
        width: 100%;
        padding: 6px 8px;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--text, #1c2026);
        font-family: inherit;
        font-size: 11.5px;
        text-align: left;
        cursor: pointer;
      }
      .menu-item:hover:not(:disabled) { background: var(--git-row-hover); }
      .menu-item:disabled { opacity: 0.45; cursor: not-allowed; }
      .preview-split {
        flex: 1;
        min-height: 0;
        display: grid;
        grid-template-columns: 1fr 1fr;
      }
      .preview-split.single {
        grid-template-columns: 1fr;
      }
      .preview-col {
        display: flex;
        flex-direction: column;
        min-width: 0;
        min-height: 0;
        overflow: auto;
        padding: 12px;
      }
      .preview-col + .preview-col {
        border-left: 1px solid var(--border, #e3e6ea);
      }
      @media (max-width: 820px) {
        .shell { grid-template-columns: 1fr; grid-template-rows: 240px minmax(0, 1fr); }
        .sidebar { border-right: 0; border-bottom: 1px solid var(--border, #e3e6ea); }
        .preview-split { grid-template-columns: 1fr; }
      }
    `
  ];

  constructor() {
    super();
    this.mode = 'sandbox';
    this.capabilities = gitService.capabilities$.value;
    this.repoInitialized = false;
    this.hasProvider = false;
    this.status = gitService.status$.value;
    this.commits = [];
    this.branches = [];
    this.tags = [];
    this.stashes = [];
    this.reflog = [];
    this.remotes = [];
    this.logs = [];
    this.hasUnreadLogError = false;
    this.gitView = 'changes';
    this.selectedFile = '';
    this.selectedStaged = false;
    this.activeDiff = null;
    this.activeConflict = null;
    this.previewCompareMode = 'diff';
    this.previewSnapshotMode = 'side';
    this.headBlob = null;
    this.workingBlob = null;
    this.sideBySide = false;
    this.ignoreWhitespace = false;
    this.fileFilter = '';
    this.commitSubject = '';
    this.commitBody = '';
    this.amendMode = false;
    this.selectedCommitSha = '';
    this.compareCommitSha = '';
    this.commitDetail = null;
    this.historyPath = '';
    this.fileHistory = [];
    this.fileBlame = [];
    this.consoleOpen = false;
    this.consoleMinimized = false;
    this.consoleMaximized = false;
    this.consoleTab = 'activity';
    this.consoleFilter = 'all';
    this.dialogKind = null;
    this.dialogTargetSha = '';
    this.dialogBranchName = '';
    this.dialogError = null;
    this.undoMenuOpen = false;
    this.repoMenuOpen = false;
    this.gitignorePreset = 'spectre';
  }

  connectedCallback(): void {
    super.connectedCallback();
    gitService.bindToProjectManager();
    this.subs.push(
      gitService.provider$.subscribe((p) => (this.hasProvider = Boolean(p))),
      gitService.activeMode$.subscribe((m) => (this.mode = m)),
      gitService.capabilities$.subscribe((c) => (this.capabilities = c)),
      gitService.repoInitialized$.subscribe((v) => (this.repoInitialized = v)),
      gitService.status$.subscribe((s) => {
        this.status = s;
        if (s.paused?.kind === 'merge' && s.conflictedCount === 0 && !this.commitSubject && s.mergeMsg) {
          this.commitSubject = s.mergeMsg;
        }
        if (s.isRepo && s.files.length > 0 && !s.files.some((f) => f.path === this.selectedFile)) {
          const first = s.files.find((f) => f.conflicted) || s.files[0];
          void this.selectFile(first.path, first.staged && !first.unstaged);
        } else if (s.isRepo && s.files.length === 0) {
          this.activeDiff = null;
          this.activeConflict = null;
        }
      }),
      gitService.commits$.subscribe((c) => {
        this.commits = c;
        if (c.length > 0 && !this.selectedCommitSha) {
          void this.selectCommit(c[0].sha);
        }
      }),
      gitService.branches$.subscribe((b) => (this.branches = b)),
      gitService.tags$.subscribe((t) => (this.tags = t)),
      gitService.stashes$.subscribe((s) => (this.stashes = s)),
      gitService.reflog$.subscribe((r) => (this.reflog = r)),
      gitService.remotes$.subscribe((r) => (this.remotes = r)),
      gitService.logs$.subscribe((l) => (this.logs = l)),
      gitService.hasUnreadLogError$.subscribe((v) => (this.hasUnreadLogError = v))
    );
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.subs.forEach((s) => s.unsubscribe());
    this.subs = [];
  }

  private async runAction(label: string, fn: () => Promise<void>): Promise<void> {
    try {
      await fn();
      await gitService.refreshAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      showToast(`${label}: ${msg}`, 'error');
    }
  }

  async selectFile(path: string, staged: boolean, revealLarge = false): Promise<void> {
    const provider = gitService.provider$.value;
    if (!provider) return;
    this.selectedFile = path;
    this.selectedStaged = staged;
    this.gitView = 'changes';

    const entry = this.status.files.find((f) => f.path === path);
    if (entry?.conflicted) {
      this.activeDiff = null;
      this.activeConflict = await provider.getConflictData(path);
      return;
    }

    this.activeConflict = null;
    this.activeDiff = await provider.getDiff(path, {
      staged,
      ignoreWhitespace: this.ignoreWhitespace,
      revealLarge
    });
    if (this.previewCompareMode === 'preview') {
      await this.loadPreviewBlobs(path);
    }
  }

  private async loadPreviewBlobs(path: string): Promise<void> {
    const provider = gitService.provider$.value;
    if (!provider) return;
    const [head, working] = await Promise.all([
      provider.getFileBlob('HEAD', path),
      provider.getFileBlob('WORKING', path)
    ]);
    this.headBlob = head;
    this.workingBlob = working;
  }

  async selectCommit(sha: string): Promise<void> {
    const provider = gitService.provider$.value;
    if (!provider) return;
    this.selectedCommitSha = sha;
    this.compareCommitSha = '';
    this.commitDetail = await provider.getCommitDetail(sha);
  }

  async compareCommits(baseSha: string, targetSha: string): Promise<void> {
    const provider = gitService.provider$.value;
    if (!provider) return;
    this.compareCommitSha = targetSha;
    this.commitDetail = await provider.compareCommits(baseSha, targetSha);
  }

  async openHistory(path: string): Promise<void> {
    const provider = gitService.provider$.value;
    if (!provider) return;
    this.historyPath = path;
    this.gitView = 'history';
    const [history, blame] = await Promise.all([
      provider.getFileHistory(path, 50),
      provider.getFileBlame(path)
    ]);
    this.fileHistory = history;
    this.fileBlame = blame;
  }

  private openDialog(kind: GitDialogKind, opts: { targetSha?: string; branchName?: string } = {}): void {
    this.dialogKind = kind;
    this.dialogTargetSha = opts.targetSha || '';
    this.dialogBranchName = opts.branchName || '';
    this.dialogError = null;
    this.repoMenuOpen = false;
    this.undoMenuOpen = false;
  }

  private async handleDialogSubmit(e: CustomEvent): Promise<void> {
    const provider = gitService.provider$.value;
    if (!provider) return;
    const d = e.detail;
    try {
      this.dialogError = null;
      switch (d.kind) {
        case 'branch':
          await provider.createBranch(d.name, d.startRef, d.checkout);
          showToast(`Created branch ${d.name}`, 'success');
          break;
        case 'rename':
          await provider.renameBranch(d.oldName, d.newName);
          showToast(`Renamed to ${d.newName}`, 'success');
          break;
        case 'tag':
          await provider.createTag(d.name, d.targetSha, d.message);
          showToast(`Created tag ${d.name}`, 'success');
          break;
        case 'stash':
          await provider.saveStash(d.message, d.includeUntracked);
          showToast('Saved stash', 'success');
          break;
        case 'reset':
          await provider.resetBranch(d.targetSha, d.mode as GitResetMode);
          showToast(`Reset (${d.mode}) complete`, d.mode === 'hard' ? 'info' : 'success');
          break;
        case 'fetch': {
          const msg = await provider.fetchRemote(d.remote, d.all, d.prune);
          showToast(msg, 'success');
          break;
        }
        case 'pull': {
          const msg = await provider.pullRemote({
            remote: d.remote,
            branch: d.branch,
            rebase: d.rebase,
            autostash: d.autostash
          });
          showToast(msg, 'success');
          break;
        }
        case 'push': {
          const msg = await provider.pushRemote({
            remote: d.remote,
            branch: d.branch,
            forceWithLease: d.forceWithLease,
            pushTags: d.pushTags
          });
          showToast(msg, 'success');
          break;
        }
        case 'clone':
          await provider.cloneRepo({
            url: d.url,
            dir: d.dir,
            branch: d.branch,
            shallow: d.shallow,
            submodules: d.submodules
          });
          showToast('Repository cloned', 'success');
          break;
        case 'rebase': {
          const res = await provider.startInteractiveRebase(d.baseRef, d.items as GitRebaseTodoItem[]);
          showToast(res.message, res.conflicted ? 'info' : 'success');
          break;
        }
      }
      this.dialogKind = null;
      await gitService.refreshAll();
    } catch (err) {
      this.dialogError = err instanceof Error ? err.message : String(err);
    }
  }

  private async handleConsoleRun(e: CustomEvent<{ command: string }>): Promise<void> {
    const provider = gitService.provider$.value;
    const consoleEl = this.renderRoot.querySelector<SpectreGitConsole>('spectre-git-console');
    if (!provider) {
      if (consoleEl) {
        consoleEl.appendResult(e.detail.command, {
          stdout: '',
          stderr: 'Open or create a project in Projects before running Git commands.',
          exitCode: 1,
          durationMs: 0
        });
      }
      return;
    }
    const res = await provider.runConsoleCommand(e.detail.command);
    if (consoleEl) consoleEl.appendResult(e.detail.command, res);
    await gitService.refreshAll();
  }

  private async handleExportZip(): Promise<void> {
    const provider = gitService.provider$.value;
    if (!provider?.exportZipWithGit) return;
    try {
      const blob = await provider.exportZipWithGit();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'spectre-repo-with-git.zip';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Exported ZIP including .git/', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  }

  private async handleCommit(): Promise<void> {
    const provider = gitService.provider$.value;
    if (!provider) return;
    try {
      const { sha } = await provider.commit(this.commitSubject, this.commitBody, this.amendMode);
      this.commitSubject = '';
      this.commitBody = '';
      this.amendMode = false;
      showToast(`Committed ${sha.slice(0, 7)}`, 'success');
      await gitService.refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  }

  private renderFileList(title: string, entries: GitFileEntry[], stagedSection: boolean, conflictedSection = false): TemplateResult | string {
    if (entries.length === 0) return '';
    return html`
      <div>
        <div class="section-head">
          <span>${title} (${entries.length})</span>
          ${!conflictedSection
            ? html`
                <button
                  type="button"
                  class="link-btn"
                  @click=${() =>
                    void this.runAction(stagedSection ? 'Unstage all' : 'Stage all', () => {
                      const p = gitService.provider$.value!;
                      return stagedSection ? p.unstageAll() : p.stageAll();
                    })}
                >${stagedSection ? 'Unstage all' : 'Stage all'}</button>
              `
            : ''}
        </div>
        ${entries.map((entry) => {
          const isSelected = this.selectedFile === entry.path && this.selectedStaged === stagedSection;
          return html`
            <div
              class="file-row ${isSelected ? 'selected' : ''}"
              @click=${() => void this.selectFile(entry.path, stagedSection)}
            >
              <span class="file-status st-${entry.status}">${entry.status}</span>
              <span style="color:${formatColorForPath(entry.path)};display:inline-flex;">${formatIconForPath(entry.path, 'ic')}</span>
              <span class="file-name" title=${entry.path}>${entry.path}</span>
              ${!conflictedSection
                ? html`
                    <button
                      type="button"
                      class="icon-btn row-act"
                      aria-label=${stagedSection ? `Unstage ${entry.path}` : `Stage ${entry.path}`}
                      @click=${(e: Event) => {
                        e.stopPropagation();
                        void this.runAction(stagedSection ? 'Unstage' : 'Stage', () => {
                          const p = gitService.provider$.value!;
                          return stagedSection ? p.unstageFile(entry.path) : p.stageFile(entry.path);
                        });
                      }}
                    >
                      ${shellIcon(stagedSection ? 'minus' : 'plus', 'ic')}
                    </button>
                  `
                : ''}
            </div>
          `;
        })}
      </div>
    `;
  }

  private renderZeroState(): TemplateResult {
    if (!this.hasProvider) {
      return html`
        <div class="empty-card" style="margin:auto;">
          ${shellIcon('projects', 'ic')}
          <h2 class="empty-title">Open a Project First</h2>
          <p class="empty-desc">
            Select or create a workspace project in Projects before initializing or inspecting a Git repository.
          </p>
          <button
            type="button"
            class="btn primary"
            @click=${() =>
              this.dispatchEvent(
                new CustomEvent('explorer-view-request', {
                  detail: { view: 'projects' },
                  bubbles: true,
                  composed: true
                })
              )}
          >
            ${shellIcon('projects', 'ic')} Open Projects
          </button>
        </div>
      `;
    }
    const canClone = this.capabilities.remotes;
    return html`
      <div class="empty-card" style="margin:auto;">
        ${shellIcon('git', 'ic')}
        <h2 class="empty-title">Initialize or Clone a Repository</h2>
        <p class="empty-desc">
          ${this.mode === 'sandbox'
            ? 'Browser Sandbox stores Git history locally in IndexedDB. Initialize a local repo here or use Desktop / VS Code for remotes.'
            : 'This folder is not a Git repository yet. Initialize a new repo with a .gitignore template or clone from a remote URL.'}
        </p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;align-items:center;">
          <select
            class="form-input"
            style="width:160px;"
            aria-label=".gitignore template"
            .value=${this.gitignorePreset}
            @change=${(e: Event) => (this.gitignorePreset = (e.target as HTMLSelectElement).value as GitignorePreset)}
          >
            <option value="spectre">Spectre Docs .gitignore</option>
            <option value="node">Node / TS .gitignore</option>
            <option value="none">No .gitignore</option>
          </select>
          <button
            type="button"
            class="btn primary"
            @click=${() => {
              const p = gitService.provider$.value;
              if (!p) {
                showToast('Open or create a project first', 'info');
                return;
              }
              void this.runAction('Init repo', () => p.initRepo(this.gitignorePreset));
            }}
          >
            ${shellIcon('git', 'ic')} Initialize Repository
          </button>
          <button
            type="button"
            class="btn"
            ?disabled=${!canClone}
            title=${canClone ? 'Clone a remote repository' : 'Cloning requires Desktop or VS Code'}
            @click=${() => this.openDialog('clone')}
          >
            ${shellIcon('git-pull', 'ic')} Clone…
          </button>
        </div>
      </div>
    `;
  }

  private renderPreviewCompare(): TemplateResult {
    const showBefore = this.previewSnapshotMode !== 'after';
    const showAfter = this.previewSnapshotMode !== 'before';
    return html`
      <div class="preview-split ${this.previewSnapshotMode === 'side' ? '' : 'single'}">
        ${showBefore
          ? html`<div class="preview-col">
              <div class="section-head"><span>HEAD</span></div>
              <pre class="mono" style="font-size:12px;white-space:pre-wrap;margin:6px 0 0;">${this.headBlob ?? '(not in HEAD)'}</pre>
            </div>`
          : ''}
        ${showAfter
          ? html`<div class="preview-col">
              <div class="section-head"><span>Working</span></div>
              <pre class="mono" style="font-size:12px;white-space:pre-wrap;margin:6px 0 0;">${this.workingBlob ?? '(deleted)'}</pre>
            </div>`
          : ''}
      </div>
    `;
  }

  private renderBanners(): TemplateResult | string {
    const st = this.status;
    if (st.paused?.kind === 'merge' && st.conflictedCount > 0) {
      return html`
        <div class="banner conflict" role="status">
          <span><strong>Merging</strong> · ${st.conflictedCount} conflicted file(s) remaining</span>
          <span style="display:flex;gap:6px;">
            <button
              type="button"
              class="btn xs ghost-danger"
              @click=${() => void this.runAction('Abort merge', () => gitService.provider$.value!.abortMerge())}
            >Abort Merge</button>
          </span>
        </div>
      `;
    }
    if (st.paused?.kind === 'rebase') {
      return html`
        <div class="banner" role="status">
          <span><strong>Rebase paused</strong></span>
          <span style="display:flex;gap:6px;">
            <button type="button" class="btn xs primary" @click=${() => void this.runAction('Continue rebase', () => gitService.provider$.value!.continueRebase())}>Continue Rebase</button>
            <button type="button" class="btn xs ghost-danger" @click=${() => void this.runAction('Skip', () => gitService.provider$.value!.skipRebaseStep())}>Skip</button>
            <button type="button" class="btn xs ghost-danger" @click=${() => void this.runAction('Abort rebase', () => gitService.provider$.value!.abortRebase())}>Abort</button>
          </span>
        </div>
      `;
    }
    if (st.detachedHead) {
      return html`
        <div class="banner" role="status">
          <span><strong>HEAD detached at ${st.detachedHead.shortSha}</strong> · Commits here won't belong to a branch.</span>
          <span style="display:flex;gap:6px;">
            <button type="button" class="btn xs primary" @click=${() => this.openDialog('branch', { targetSha: st.detachedHead!.sha })}>
              ${shellIcon('branch', 'ic')} Create branch here…
            </button>
            ${st.detachedHead.prevBranch
              ? html`<button type="button" class="btn xs" @click=${() => void this.runAction('Switch branch', () => gitService.provider$.value!.switchBranch(st.detachedHead!.prevBranch!))}>
                  Return to ${st.detachedHead.prevBranch}
                </button>`
              : ''}
          </span>
        </div>
      `;
    }
    return '';
  }

  private renderMain(): TemplateResult {
    if (!this.repoInitialized) {
      return this.renderZeroState();
    }

    if (this.gitView === 'graph') {
      return html`
        <spectre-git-graph
          .commits=${this.commits}
          .selectedSha=${this.selectedCommitSha}
          .compareSha=${this.compareCommitSha}
          .detail=${this.commitDetail}
          @commit-select=${(e: CustomEvent<{ sha: string }>) => void this.selectCommit(e.detail.sha)}
          @commit-compare=${(e: CustomEvent<{ baseSha: string; targetSha: string }>) =>
            void this.compareCommits(e.detail.baseSha, e.detail.targetSha)}
          @commit-clear-compare=${() => void this.selectCommit(this.selectedCommitSha)}
          @open-history=${(e: CustomEvent<{ path: string }>) => void this.openHistory(e.detail.path)}
          @commit-action=${(e: CustomEvent<{ action: string; sha: string }>) => {
            const { action, sha } = e.detail;
            if (action === 'branch') this.openDialog('branch', { targetSha: sha });
            else if (action === 'tag') this.openDialog('tag', { targetSha: sha });
            else if (action === 'reset') this.openDialog('reset', { targetSha: sha });
            else if (action === 'detach') void this.runAction('Checkout detached', () => gitService.provider$.value!.checkoutDetached(sha));
            else if (action === 'cherry-pick') void this.runAction('Cherry-pick', () => gitService.provider$.value!.cherryPick(sha).then(() => {}));
            else if (action === 'revert') void this.runAction('Revert', () => gitService.provider$.value!.revertCommit(sha).then(() => {}));
          }}
        ></spectre-git-graph>
      `;
    }

    if (this.gitView === 'history') {
      return html`
        <spectre-git-history
          .path=${this.historyPath}
          .history=${this.fileHistory}
          .blame=${this.fileBlame}
          @history-back=${() => (this.gitView = 'changes')}
          @history-open-commit=${(e: CustomEvent<{ sha: string }>) => {
            this.gitView = 'graph';
            void this.selectCommit(e.detail.sha);
          }}
        ></spectre-git-history>
      `;
    }

    if (this.gitView === 'stashes') {
      return html`
        <div class="strip"><span style="font-size:12px;font-weight:600;">Stashes (${this.stashes.length})</span></div>
        <div class="side-scroll" style="padding:14px;">
          ${this.stashes.length === 0
            ? html`<div class="empty-card"><p class="empty-desc">No stashes saved.</p></div>`
            : this.stashes.map(
                (st) => html`
                  <div class="empty-card" style="max-width:none;margin:0 0 8px;flex-direction:row;justify-content:space-between;text-align:left;">
                    <div>
                      <strong>${st.message}</strong>
                      <div class="empty-desc mono">${st.id} · ${st.branch} · ${st.relativeTime}</div>
                    </div>
                    <div style="display:flex;gap:6px;">
                      <button type="button" class="btn xs primary" @click=${() => void this.runAction('Pop stash', () => gitService.provider$.value!.popStash(st.index))}>Pop</button>
                      <button type="button" class="btn xs" @click=${() => void this.runAction('Apply stash', () => gitService.provider$.value!.applyStash(st.index))}>Apply</button>
                      <button type="button" class="btn xs ghost-danger" @click=${() => void this.runAction('Drop stash', () => gitService.provider$.value!.dropStash(st.index))}>Drop</button>
                    </div>
                  </div>
                `
              )}
        </div>
      `;
    }

    const isMergeCommit = this.status.paused?.kind === 'merge' && this.status.conflictedCount === 0;
    const hideComposer =
      (this.status.paused?.kind === 'merge' && this.status.conflictedCount > 0) ||
      this.status.paused?.kind === 'rebase';
    const canCommit = isMergeCommit || this.status.stagedCount > 0 || this.amendMode;

    return html`
      ${this.selectedFile && !this.activeConflict
        ? html`
            <div class="strip" style="justify-content:space-between;">
              <div class="git-tabs" role="tablist" aria-label="Change view mode">
                <button type="button" role="tab" class="git-tab" aria-selected=${this.previewCompareMode === 'diff' ? 'true' : 'false'} @click=${() => (this.previewCompareMode = 'diff')}>Diff</button>
                <button
                  type="button"
                  role="tab"
                  class="git-tab"
                  aria-selected=${this.previewCompareMode === 'preview' ? 'true' : 'false'}
                  @click=${() => {
                    this.previewCompareMode = 'preview';
                    void this.loadPreviewBlobs(this.selectedFile);
                  }}
                >Rendered Preview</button>
              </div>
              ${this.previewCompareMode === 'preview'
                ? html`
                    <div style="display:inline-flex;gap:4px;">
                      <button type="button" class="btn xs ${this.previewSnapshotMode === 'before' ? 'primary' : ''}" @click=${() => (this.previewSnapshotMode = 'before')}>HEAD</button>
                      <button type="button" class="btn xs ${this.previewSnapshotMode === 'side' ? 'primary' : ''}" @click=${() => (this.previewSnapshotMode = 'side')}>Side-by-Side</button>
                      <button type="button" class="btn xs ${this.previewSnapshotMode === 'after' ? 'primary' : ''}" @click=${() => (this.previewSnapshotMode = 'after')}>Working</button>
                    </div>
                  `
                : ''}
            </div>
          `
        : ''}

      ${this.previewCompareMode === 'preview' && !this.activeConflict
        ? this.renderPreviewCompare()
        : html`
            <spectre-git-diff
              .diff=${this.activeDiff}
              .conflict=${this.activeConflict}
              .sideBySide=${this.sideBySide}
              .ignoreWhitespace=${this.ignoreWhitespace}
              .stagedMode=${this.selectedStaged}
              .isClean=${this.status.dirtyCount === 0}
              @diff-option=${(e: CustomEvent<{ key: string }>) => {
                if (e.detail.key === 'sideBySide') this.sideBySide = !this.sideBySide;
                if (e.detail.key === 'ignoreWhitespace') {
                  this.ignoreWhitespace = !this.ignoreWhitespace;
                  if (this.selectedFile) void this.selectFile(this.selectedFile, this.selectedStaged);
                }
              }}
              @diff-reveal-large=${(e: CustomEvent<{ path: string }>) =>
                void this.selectFile(e.detail.path, this.selectedStaged, true)}
              @stage-file=${(e: CustomEvent<{ path: string }>) =>
                void this.runAction('Stage', () => gitService.provider$.value!.stageFile(e.detail.path))}
              @unstage-file=${(e: CustomEvent<{ path: string }>) =>
                void this.runAction('Unstage', () => gitService.provider$.value!.unstageFile(e.detail.path))}
              @stage-lines=${(e: CustomEvent<{ path: string; hunk: GitDiffHunk; lineIndices: number[] }>) =>
                void this.runAction('Stage lines', async () => {
                  await gitService.provider$.value!.stageLines(e.detail.path, e.detail.hunk, e.detail.lineIndices);
                  await this.selectFile(e.detail.path, false);
                })}
              @unstage-lines=${(e: CustomEvent<{ path: string; hunk: GitDiffHunk; lineIndices: number[] }>) =>
                void this.runAction('Unstage lines', async () => {
                  await gitService.provider$.value!.unstageLines(e.detail.path, e.detail.hunk, e.detail.lineIndices);
                  await this.selectFile(e.detail.path, true);
                })}
              @discard-lines=${(e: CustomEvent<{ path: string; hunk: GitDiffHunk; lineIndices: number[] }>) =>
                void this.runAction('Discard lines', async () => {
                  await gitService.provider$.value!.discardLines(e.detail.path, e.detail.hunk, e.detail.lineIndices);
                  await this.selectFile(e.detail.path, false);
                })}
              @conflict-save=${(e: CustomEvent<{ path: string; content: string }>) =>
                void this.runAction('Resolve conflict', async () => {
                  await gitService.provider$.value!.resolveConflictFile(e.detail.path, e.detail.content);
                  this.activeConflict = null;
                })}
              @open-history=${(e: CustomEvent<{ path: string }>) => void this.openHistory(e.detail.path)}
              @open-file=${(e: CustomEvent<{ path: string }>) =>
                this.dispatchEvent(new CustomEvent('git-open-file', { detail: { path: e.detail.path }, bubbles: true, composed: true }))}
            ></spectre-git-diff>
          `}

      ${this.renderBanners()}

      ${hideComposer
        ? ''
        : html`
            <div class="composer">
              <input
                type="text"
                class="form-input"
                placeholder=${isMergeCommit ? "Merge branch message (.git/MERGE_MSG)" : 'Commit subject'}
                aria-label="Commit subject"
                .value=${this.commitSubject}
                @input=${(e: Event) => (this.commitSubject = (e.target as HTMLInputElement).value)}
                @keydown=${(e: KeyboardEvent) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && canCommit) {
                    e.preventDefault();
                    void this.handleCommit();
                  }
                }}
              />
              <textarea
                class="form-input"
                rows="2"
                placeholder="Description (optional)"
                aria-label="Commit description"
                .value=${this.commitBody}
                @input=${(e: Event) => (this.commitBody = (e.target as HTMLTextAreaElement).value)}
              ></textarea>
              <div class="composer-foot">
                <label style="display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:var(--text-2);">
                  <input
                    type="checkbox"
                    .checked=${this.amendMode}
                    ?disabled=${isMergeCommit}
                    @change=${(e: Event) => (this.amendMode = (e.target as HTMLInputElement).checked)}
                  />
                  Amend
                </label>
                <div style="display:inline-flex;gap:6px;">
                  ${isMergeCommit
                    ? html`<button type="button" class="btn xs ghost-danger" @click=${() => void this.runAction('Abort merge', () => gitService.provider$.value!.abortMerge())}>Abort Merge</button>`
                    : ''}
                  <button
                    type="button"
                    class="btn primary"
                    ?disabled=${!canCommit}
                    @click=${() => void this.handleCommit()}
                  >
                    ${shellIcon('check', 'ic')}
                    ${isMergeCommit ? `Commit Merge (${this.status.stagedCount})` : this.amendMode ? 'Amend Commit' : `Commit (${this.status.stagedCount})`}
                  </button>
                </div>
              </div>
            </div>
          `}
    `;
  }

  render(): TemplateResult {
    const q = this.fileFilter.trim().toLowerCase();
    const filterFn = (f: GitFileEntry) => !q || f.path.toLowerCase().includes(q);
    const conflicted = this.status.files.filter((f) => f.conflicted && filterFn(f));
    const unstaged = this.status.files.filter((f) => f.unstaged && !f.conflicted && filterFn(f));
    const staged = this.status.files.filter((f) => f.staged && !f.conflicted && filterFn(f));
    const remoteEnabled = this.capabilities.remotes && this.repoInitialized;
    const dialogState: GitDialogState = {
      kind: this.dialogKind,
      targetSha: this.dialogTargetSha,
      branchName: this.dialogBranchName,
      currentBranch: this.status.branch || 'main',
      branches: this.branches,
      commits: this.commits,
      remotes: this.remotes,
      error: this.dialogError
    };

    return html`
      <div class="shell" @click=${() => { this.undoMenuOpen = false; this.repoMenuOpen = false; }}>
        <aside class="sidebar">
          <div class="strip">
            <div class="repo-toolbar" role="toolbar" aria-label="Repository actions">
              <button
                type="button"
                class="icon-btn"
                aria-label="Fetch"
                title=${remoteEnabled ? 'Fetch remotes' : 'Remote fetch requires Desktop or VS Code'}
                ?disabled=${!remoteEnabled}
                @click=${() => this.openDialog('fetch')}
              >${shellIcon('git-fetch', 'ic')}</button>
              <button
                type="button"
                class="icon-btn"
                aria-label="Pull"
                title=${remoteEnabled ? 'Pull changes' : 'Remote pull requires Desktop or VS Code'}
                ?disabled=${!remoteEnabled}
                @click=${() => this.openDialog('pull')}
              >${shellIcon('git-pull', 'ic')}</button>
              <button
                type="button"
                class="icon-btn"
                aria-label="Push"
                title=${remoteEnabled && !this.status.detachedHead ? 'Push changes' : 'Push unavailable'}
                ?disabled=${!remoteEnabled || Boolean(this.status.detachedHead)}
                @click=${() => this.openDialog('push')}
              >
                ${shellIcon('git-push', 'ic')}
                ${this.status.ahead > 0 && remoteEnabled ? html`<span class="badge-num">${this.status.ahead}</span>` : ''}
              </button>
              <button
                type="button"
                class="icon-btn"
                aria-label="Stash"
                title="Save stash"
                ?disabled=${!this.repoInitialized}
                @click=${() => this.openDialog('stash')}
              >${shellIcon('stash', 'ic')}</button>
              <button
                type="button"
                class="icon-btn"
                aria-label="Undo and reflog"
                title="Undo & reflog history"
                ?disabled=${!this.repoInitialized}
                @click=${(e: Event) => { e.stopPropagation(); this.undoMenuOpen = !this.undoMenuOpen; this.repoMenuOpen = false; }}
              >${shellIcon('undo', 'ic')}</button>
              <span class="sep"></span>
              <button
                type="button"
                class="icon-btn ${this.consoleOpen ? 'is-active' : ''}"
                aria-label="Git Console and Activity"
                aria-pressed=${this.consoleOpen ? 'true' : 'false'}
                title="Git Console & Activity"
                @click=${() => {
                  this.consoleOpen = !this.consoleOpen;
                  if (this.consoleOpen) {
                    this.consoleMinimized = false;
                    if (this.consoleTab === 'activity') gitService.clearUnreadErrors();
                  }
                }}
              >
                ${shellIcon('terminal', 'ic')}
                ${this.hasUnreadLogError ? html`<span class="badge-dot" aria-hidden="true"></span>` : ''}
              </button>
            </div>
            <button
              type="button"
              class="icon-btn"
              aria-label="Repository menu"
              @click=${(e: Event) => { e.stopPropagation(); this.repoMenuOpen = !this.repoMenuOpen; this.undoMenuOpen = false; }}
            >${shellIcon('more', 'ic')}</button>
          </div>

          ${this.undoMenuOpen
            ? html`
                <div class="popover" role="menu" @click=${(e: Event) => e.stopPropagation()}>
                  <div class="section-head"><span>Reflog</span></div>
                  ${this.reflog.slice(0, 6).map(
                    (r) => html`
                      <button
                        type="button"
                        class="menu-item"
                        @click=${() => {
                          this.undoMenuOpen = false;
                          this.openDialog('reset', { targetSha: r.sha });
                        }}
                      >
                        <span class="mono" style="color:var(--accent-fg);">${r.shortSha}</span>
                        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${r.action}: ${r.message}</span>
                      </button>
                    `
                  )}
                </div>
              `
            : ''}

          ${this.repoMenuOpen
            ? html`
                <div class="popover" role="menu" @click=${(e: Event) => e.stopPropagation()}>
                  <button type="button" class="menu-item" @click=${() => { this.repoMenuOpen = false; void gitService.refreshAll(); }}>
                    ${shellIcon('git-fetch', 'ic')} Refresh status
                  </button>
                  ${this.capabilities.remotes
                    ? html`<button type="button" class="menu-item" @click=${() => this.openDialog('clone')}>${shellIcon('git-pull', 'ic')} Clone repository…</button>`
                    : ''}
                  ${this.repoInitialized
                    ? html`
                        <button type="button" class="menu-item" @click=${() => this.openDialog('branch')}>${shellIcon('branch', 'ic')} New branch…</button>
                        <button type="button" class="menu-item" @click=${() => this.openDialog('tag')}>${shellIcon('tag', 'ic')} New tag…</button>
                        ${this.capabilities.interactiveRebase
                          ? html`<button type="button" class="menu-item" @click=${() => this.openDialog('rebase')}>${shellIcon('rebase', 'ic')} Interactive rebase…</button>`
                          : ''}
                      `
                    : ''}
                  ${this.capabilities.exportZipWithGit && this.repoInitialized
                    ? html`<button type="button" class="menu-item" @click=${() => { this.repoMenuOpen = false; void this.handleExportZip(); }}>
                        ${shellIcon('export', 'ic')} Export ZIP (.git/)…
                      </button>`
                    : ''}
                  ${this.capabilities.nativeTerminal
                    ? html`<button type="button" class="menu-item" @click=${() => { this.repoMenuOpen = false; void gitService.provider$.value?.openNativeTerminal?.(); }}>
                        ${shellIcon('terminal', 'ic')} Open native terminal
                      </button>`
                    : ''}
                </div>
              `
            : ''}

          ${this.repoInitialized
            ? html`
                <div class="nav-list">
                  <button type="button" class="nav-btn ${this.gitView === 'changes' ? 'active' : ''}" @click=${() => (this.gitView = 'changes')}>
                    ${shellIcon('files', 'ic')}
                    <span style="flex:1;">Local Changes</span>
                    <span class="pill ${this.status.dirtyCount > 0 ? 'warn' : ''}">${this.status.dirtyCount}</span>
                  </button>
                  <button type="button" class="nav-btn ${this.gitView === 'graph' ? 'active' : ''}" @click=${() => (this.gitView = 'graph')}>
                    ${shellIcon('commit', 'ic')}
                    <span style="flex:1;">All Commits</span>
                    <span class="pill">${this.commits.length}</span>
                  </button>
                  <button type="button" class="nav-btn ${this.gitView === 'stashes' ? 'active' : ''}" @click=${() => (this.gitView = 'stashes')}>
                    ${shellIcon('stash', 'ic')}
                    <span style="flex:1;">Stashes</span>
                    <span class="pill">${this.stashes.length}</span>
                  </button>
                </div>
                <div style="padding:6px 6px 0;">
                  <input
                    type="search"
                    class="form-input"
                    style="height:24px;font-size:11px;"
                    placeholder="Filter changed files…"
                    aria-label="Filter changed files"
                    .value=${this.fileFilter}
                    @input=${(e: Event) => (this.fileFilter = (e.target as HTMLInputElement).value)}
                  />
                </div>
                <div class="side-scroll">
                  ${this.gitView === 'changes'
                    ? html`
                        ${this.renderFileList('Conflicted', conflicted, false, true)}
                        ${this.renderFileList('Unstaged', unstaged, false)}
                        ${this.renderFileList('Staged', staged, true)}
                      `
                    : html`
                        <div>
                          <div class="section-head"><span>Branches (${this.branches.filter((b) => !b.isRemote).length})</span></div>
                          ${this.branches
                            .filter((b) => !b.isRemote)
                            .map(
                              (b) => html`
                                <div
                                  class="file-row ${b.isCurrent ? 'selected' : ''}"
                                  @click=${() => {
                                    if (!b.isCurrent) void this.runAction('Checkout branch', () => gitService.provider$.value!.switchBranch(b.name));
                                  }}
                                >
                                  ${shellIcon(b.isCurrent ? 'check' : 'branch', 'ic')}
                                  <span class="file-name">${b.name}</span>
                                </div>
                              `
                            )}
                        </div>
                        ${this.tags.length > 0
                          ? html`
                              <div>
                                <div class="section-head"><span>Tags (${this.tags.length})</span></div>
                                ${this.tags.map(
                                  (t) => html`<div class="file-row">${shellIcon('tag', 'ic')}<span class="file-name">${t.name}</span></div>`
                                )}
                              </div>
                            `
                          : ''}
                      `}
                </div>
              `
            : html`<div class="side-scroll"><p class="empty-desc" style="padding:12px;">Not a Git repository</p></div>`}

          <div class="side-foot">
            <span style="display:inline-flex;align-items:center;gap:6px;">
              <span class="dot ${this.mode === 'sandbox' ? 'sandbox' : ''} ${this.status.dirtyCount > 0 ? 'dirty' : ''}"></span>
              <strong>${this.mode === 'sandbox' ? 'Sandbox' : 'Disk'}</strong>
              <span>·</span>
              <span>${!this.repoInitialized ? 'No repo' : this.status.dirtyCount > 0 ? `${this.status.dirtyCount} dirty` : 'Clean'}</span>
            </span>
            ${this.repoInitialized
              ? html`<span class="pill ${this.status.detachedHead ? 'warn' : ''}">${this.status.detachedHead ? `HEAD · ${this.status.detachedHead.shortSha}` : this.status.branch}</span>`
              : ''}
          </div>
        </aside>

        <main class="main">${this.renderMain()}</main>
      </div>

      <spectre-git-console
        .open=${this.consoleOpen}
        .minimized=${this.consoleMinimized}
        .maximized=${this.consoleMaximized}
        .activeTab=${this.consoleTab}
        .filter=${this.consoleFilter}
        .mode=${this.mode}
        .branch=${this.status.branch}
        .logs=${this.logs}
        .capabilities=${this.capabilities}
        @console-close=${() => { this.consoleOpen = false; this.consoleMinimized = false; }}
        @console-minimize=${() => { this.consoleMinimized = true; }}
        @console-restore=${() => { this.consoleMinimized = false; if (this.consoleTab === 'activity') gitService.clearUnreadErrors(); }}
        @console-toggle-maximize=${() => { this.consoleMaximized = !this.consoleMaximized; }}
        @console-tab=${(e: CustomEvent<{ tab: 'activity' | 'console' }>) => {
          this.consoleTab = e.detail.tab;
          if (this.consoleTab === 'activity') gitService.clearUnreadErrors();
        }}
        @console-filter=${(e: CustomEvent<{ filter: 'all' | 'errors' }>) => { this.consoleFilter = e.detail.filter; }}
        @console-toggle-log=${(e: CustomEvent<{ id: number }>) => gitService.toggleLogExpanded(e.detail.id)}
        @console-clear-logs=${() => gitService.clearLogs()}
        @console-run=${(e: CustomEvent<{ command: string }>) => void this.handleConsoleRun(e)}
        @console-open-terminal=${() => void gitService.provider$.value?.openNativeTerminal?.()}
      ></spectre-git-console>

      <spectre-git-dialogs
        .state=${dialogState}
        @dialog-close=${() => { this.dialogKind = null; this.dialogError = null; }}
        @dialog-submit=${(e: CustomEvent) => void this.handleDialogSubmit(e)}
      ></spectre-git-dialogs>
    `;
  }
}

customElements.define('spectre-git-workspace', SpectreGitWorkspace);
